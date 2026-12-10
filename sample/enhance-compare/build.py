#!/usr/bin/env python3
"""Build a local A/B page for the Sean voice: raw TTS vs speech enhancers.

Synthesizes two Malay clips with the Sean ONNX model, then runs each through:
  - FlashSR (ONNX, 16 kHz -> 48 kHz super-resolution)
  - sherpa-onnx DPDFNet 2 HR (48 kHz speech enhancement)
  - DeepFilterNet3
  - DeepFilterNet3 -> FlashSR
  - DeepFilterNet3 -> DPDFNet HR
plus a raw->48 kHz resample control.

All clips are loudness-matched to -20 LUFS (true peak <= -1.5 dBFS), measured,
and rendered as spectrograms for sample/enhance-compare/index.html.

Usage:
    python sample/enhance-compare/build.py

Models are downloaded to sample/enhance-compare/models/ on first run and
cached. Requires: numpy, soundfile, librosa, onnxruntime, sherpa-onnx,
pyloudnorm, matplotlib, torch, deepfilternet.
"""

from __future__ import annotations

import json
import os
import sys
import time
import types
import urllib.request

import librosa
import numpy as np
import pyloudnorm as pyln
import soundfile as sf

ROOT = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.join(ROOT, "models")
AUDIO = os.path.join(ROOT, "audio")
SPECTRO = os.path.join(ROOT, "spectro")
TARGET_LUFS = -20.0
TRUE_PEAK_DB = -1.5

TEXTS = {
    "greeting": {
        "text": "Assalamualaikum, selamat pagi.",
        "tokens": [0, 43, 61, 43, 54, 43, 55, 63, 148, 43, 54, 43, 52, 53, 63, 55,
                   3, 16, 61, 83, 54, 43, 55, 43, 62, 16, 58, 43, 92, 51, 4, 0],
    },
    "sentence": {
        "text": "Hari ini cuaca sangat baik, mari kita minum kopi di kedai sebelah.",
        "tokens": [0, 50, 43, 60, 51, 16, 51, 56, 51, 16, 133, 63, 43, 133, 43, 16,
                   61, 43, 112, 43, 62, 16, 44, 43, 51, 148, 3, 16, 55, 43, 60, 51,
                   16, 53, 51, 62, 43, 16, 55, 51, 56, 63, 55, 16, 53, 57, 58, 51,
                   16, 46, 51, 16, 53, 83, 46, 43, 52, 16, 61, 83, 44, 83, 54, 43,
                   50, 4, 0],
    },
}

VARIANTS = [
    {"id": "raw", "label": "Raw Sean", "note": "Model output, 24 kHz", "kind": "raw"},
    {"id": "raw48", "label": "Raw → 48 kHz", "note": "Resample only (control)", "kind": "control"},
    {"id": "flashsr", "label": "FlashSR", "note": "ONNX super-resolution, 16→48 kHz", "kind": "model"},
    {"id": "dpdfnet_hr", "label": "DPDFNet 2 HR", "note": "sherpa-onnx, 48 kHz", "kind": "model"},
    {"id": "dfn3", "label": "DeepFilterNet3", "note": "48 kHz enhancement", "kind": "model"},
    {"id": "dfn3_flashsr", "label": "DFN3 → FlashSR", "note": "Denoise, then super-resolve", "kind": "chain"},
    {"id": "dfn3_dpdfnet", "label": "DFN3 → DPDFNet HR", "note": "Denoise twice", "kind": "chain"},
]

DOWNLOAD = {
    "sean.onnx": "https://huggingface.co/Suarify/kecil-tts-sean-v0.1/resolve/main/onnx/model_quantized.onnx",
    "flashsr.onnx": "https://huggingface.co/YatharthS/FlashSR/resolve/main/onnx/model.onnx",
    "dpdfnet2_48khz_hr.onnx": "https://github.com/k2-fsa/sherpa-onnx/releases/download/speech-enhancement-models/dpdfnet2_48khz_hr.onnx",
}

# ---------------------------------------------------------------------------
# DeepFilterNet needs torchaudio at import time, but we only use tensor in /
# tensor out. Install a tiny stub so it works without a torchaudio wheel.
# ---------------------------------------------------------------------------
def _install_torchaudio_stub() -> None:
    if "torchaudio" in sys.modules:
        return
    import torch

    ta = types.ModuleType("torchaudio")
    ta.__path__ = []
    backend = types.ModuleType("torchaudio.backend")
    backend.__path__ = []
    common = types.ModuleType("torchaudio.backend.common")

    class AudioMetaData:  # noqa: D401 - compat placeholder
        pass

    common.AudioMetaData = AudioMetaData
    backend.common = common

    functional = types.ModuleType("torchaudio.functional")

    def _resample(waveform, orig_freq, new_freq, **kwargs):
        arr = waveform.detach().cpu().numpy().reshape(-1)
        out = librosa.resample(arr, orig_sr=orig_freq, target_sr=new_freq)
        return torch.from_numpy(out).reshape(waveform.shape[:-1] + (-1,))

    functional.resample = _resample

    compliance = types.ModuleType("torchaudio.compliance")
    compliance.__path__ = []
    kaldi = types.ModuleType("torchaudio.compliance.kaldi")
    kaldi.resample_waveform = _resample
    compliance.kaldi = kaldi

    ta.backend = backend
    ta.functional = functional
    ta.compliance = compliance
    ta.load = ta.save = ta.info = lambda *a, **k: (_ for _ in ()).throw(RuntimeError("torchaudio stub"))
    for name, mod in {
        "torchaudio": ta,
        "torchaudio.backend": backend,
        "torchaudio.backend.common": common,
        "torchaudio.functional": functional,
        "torchaudio.compliance": compliance,
        "torchaudio.compliance.kaldi": kaldi,
    }.items():
        sys.modules[name] = mod


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------
def ensure_models() -> None:
    os.makedirs(MODELS, exist_ok=True)
    for name, url in DOWNLOAD.items():
        path = os.path.join(MODELS, name)
        if os.path.exists(path):
            continue
        print(f"downloading {name} ...", flush=True)
        urllib.request.urlretrieve(url, path + ".part")
        os.replace(path + ".part", path)


def synth_sean(text_id: str, info: dict) -> tuple[np.ndarray, int]:
    import onnxruntime as ort

    path = os.path.join(AUDIO, f"sean-{text_id}-raw.wav")
    if os.path.exists(path):
        y, sr = sf.read(path, dtype="float32")
        return y, sr

    opts = ort.SessionOptions()
    opts.log_severity_level = 3
    sess = ort.InferenceSession(
        os.path.join(MODELS, "sean.onnx"),
        sess_options=opts,
        providers=["CPUExecutionProvider"],
    )
    started = time.time()
    wav = sess.run(
        ["waveform"],
        {
            "input_ids": np.asarray([info["tokens"]], dtype=np.int64),
            "speed": np.asarray([1.0], dtype=np.float32),
        },
    )[0]
    y = np.clip(np.asarray(wav, dtype=np.float32).reshape(-1), -1.0, 1.0)
    sf.write(path, y, 24000, subtype="PCM_16")
    print(f"  synth {text_id}: {len(y) / 24000:.2f}s in {time.time() - started:.1f}s", flush=True)
    return y, 24000


_flashsr = None


def run_flashsr(y: np.ndarray, sr: int) -> tuple[np.ndarray, int]:
    global _flashsr
    import onnxruntime as ort

    if _flashsr is None:
        _flashsr = ort.InferenceSession(
            os.path.join(MODELS, "flashsr.onnx"), providers=["CPUExecutionProvider"]
        )
    y16 = librosa.resample(y, orig_sr=sr, target_sr=16000)
    out = _flashsr.run(
        ["reconstruction"], {"audio_values": y16[np.newaxis].astype(np.float32)}
    )[0]
    return np.asarray(out, dtype=np.float32).reshape(-1), 48000


_dpdfnet = None


def run_dpdfnet(y: np.ndarray, sr: int) -> tuple[np.ndarray, int]:
    global _dpdfnet
    import sherpa_onnx as so

    if _dpdfnet is None:
        cfg = so.OfflineSpeechDenoiserConfig(
            model=so.OfflineSpeechDenoiserModelConfig(
                dpdfnet=so.OfflineSpeechDenoiserDpdfNetModelConfig(
                    model=os.path.join(MODELS, "dpdfnet2_48khz_hr.onnx")
                ),
                num_threads=2,
                debug=False,
                provider="cpu",
            )
        )
        _dpdfnet = so.OfflineSpeechDenoiser(cfg)
    ans = _dpdfnet.run(y.astype(np.float32), sample_rate=sr)
    return np.asarray(ans.samples, dtype=np.float32), int(ans.sample_rate)


_dfn = None


def run_dfn3(y: np.ndarray, sr: int) -> tuple[np.ndarray, int]:
    global _dfn
    _install_torchaudio_stub()
    import torch
    import df

    if _dfn is None:
        print("  loading DeepFilterNet3 ...", flush=True)
        _dfn = df.init_df(model_base_dir="DeepFilterNet3", log_level="error")
    model, state, _ = _dfn
    y48 = librosa.resample(y, orig_sr=sr, target_sr=state.sr())
    x = torch.from_numpy(y48.astype(np.float32)).unsqueeze(0)
    with torch.no_grad():
        out = df.enhance(model, state, x, pad=True)
    return out.squeeze(0).cpu().numpy().astype(np.float32), state.sr()


# ---------------------------------------------------------------------------
# Loudness + analysis
# ---------------------------------------------------------------------------
def _db(x: float) -> float:
    return 20.0 * np.log10(max(float(x), 1e-12))


def normalize(y: np.ndarray, sr: int) -> np.ndarray:
    meter = pyln.Meter(sr)
    try:
        lufs = meter.integrated_loudness(y)
    except Exception:
        lufs = float("-inf")
    if not np.isfinite(lufs):
        rms = np.sqrt(np.mean(y ** 2) + 1e-12)
        y = y * (10 ** ((TARGET_LUFS - _db(rms)) / 20.0))
    else:
        y = y * (10 ** ((TARGET_LUFS - lufs) / 20.0))
    peak = float(np.max(np.abs(y))) if y.size else 0.0
    ceiling = 10 ** (TRUE_PEAK_DB / 20.0)
    if peak > ceiling:
        y = y * (ceiling / peak)
    return np.asarray(y, dtype=np.float32)


ANALYSIS_SR = 48000


def analyze(y: np.ndarray, sr: int) -> dict:
    """Spectral/pitch metrics. All clips are analysed at 48 kHz so the
    numbers are comparable across 24 kHz raw output and 48 kHz enhanced
    output (including the resample-only control)."""
    y = np.asarray(y, dtype=np.float32)
    y48 = y if sr == ANALYSIS_SR else librosa.resample(y, orig_sr=sr, target_sr=ANALYSIS_SR)
    n_fft = 2048
    hop = 512
    S = np.abs(librosa.stft(y48, n_fft=n_fft, hop_length=hop))
    P = S ** 2
    freqs = librosa.fft_frequencies(sr=ANALYSIS_SR, n_fft=n_fft)
    total = float(P.sum()) + 1e-12

    centroid = float(librosa.feature.spectral_centroid(S=S, sr=ANALYSIS_SR).mean())
    rolloff = float(
        librosa.feature.spectral_rolloff(S=S, sr=ANALYSIS_SR, roll_percent=0.95).mean()
    )
    flatness = float(librosa.feature.spectral_flatness(S=S).mean())
    hf6 = 10.0 * np.log10(float(P[freqs >= 6000].sum()) / total + 1e-12)

    harmonic, residual = librosa.effects.hpss(y48)
    hnr = _db(np.sqrt(np.mean(harmonic ** 2) + 1e-12) / (np.sqrt(np.mean(residual ** 2)) + 1e-12))

    f0, voiced, _ = librosa.pyin(
        y48, fmin=70, fmax=350, sr=ANALYSIS_SR, frame_length=2048, hop_length=480
    )
    f0v = f0[~np.isnan(f0)]
    if f0v.size:
        med = float(np.median(f0v))
        st = 12.0 * np.log2(f0v / med)
        f0_med = med
        f0_std_st = float(np.std(st))
        f0_range_st = float(np.percentile(st, 95) - np.percentile(st, 5))
    else:
        f0_med = f0_std_st = f0_range_st = 0.0

    return {
        "duration": round(len(y) / sr, 3),
        "sampleRate": sr,
        "rmsDb": round(_db(np.sqrt(np.mean(y ** 2) + 1e-12)), 2),
        "peakDb": round(_db(np.max(np.abs(y)) if y.size else 0), 2),
        "centroidHz": round(centroid, 1),
        "rolloff95Hz": round(rolloff, 1),
        "hf6Db": round(hf6, 2),
        "flatness": round(flatness, 5),
        "hnrDb": round(hnr, 2),
        "f0MedianHz": round(f0_med, 1),
        "f0StdSemitones": round(f0_std_st, 3),
        "f0RangeSemitones": round(f0_range_st, 3),
        "voicedFraction": round(float(np.mean(voiced)) if voiced.size else 0.0, 3),
    }


def spectrogram_png(y: np.ndarray, sr: int, path: str) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    mel = librosa.feature.melspectrogram(
        y=y, sr=sr, n_fft=2048, hop_length=512, n_mels=128, fmax=min(16000, sr / 2)
    )
    db = librosa.power_to_db(mel, ref=np.max)
    fig = plt.figure(figsize=(4.8, 1.6), dpi=100)
    fig.patch.set_facecolor("#07080a")
    ax = fig.add_axes([0, 0, 1, 1])
    ax.axis("off")
    ax.imshow(db, origin="lower", aspect="auto", cmap="magma", vmin=-78, vmax=0)
    fig.savefig(path, facecolor=fig.get_facecolor())
    plt.close(fig)


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
def main() -> None:
    for d in (AUDIO, SPECTRO, MODELS):
        os.makedirs(d, exist_ok=True)
    ensure_models()

    payload = {
        "generated": time.strftime("%Y-%m-%d %H:%M"),
        "targetLufs": TARGET_LUFS,
        "truePeakDb": TRUE_PEAK_DB,
        "variants": VARIANTS,
        "texts": [],
    }

    for text_id, info in TEXTS.items():
        print(f"[{text_id}] {info['text']}", flush=True)
        raw, sr = synth_sean(text_id, info)

        results: dict[str, tuple[np.ndarray, int]] = {}
        results["raw"] = (raw, sr)
        t0 = time.time()
        results["raw48"] = (librosa.resample(raw, orig_sr=sr, target_sr=48000), 48000)
        results["flashsr"] = run_flashsr(raw, sr)
        results["dpdfnet_hr"] = run_dpdfnet(raw, sr)
        results["dfn3"] = run_dfn3(raw, sr)
        results["dfn3_flashsr"] = run_flashsr(*results["dfn3"])
        results["dfn3_dpdfnet"] = run_dpdfnet(*results["dfn3"])
        print(f"  enhanced all variants in {time.time() - t0:.1f}s", flush=True)

        entry = {"id": text_id, "text": info["text"], "variants": []}
        for variant in VARIANTS:
            vid = variant["id"]
            y, out_sr = results[vid]
            y = normalize(y, out_sr)
            base = f"sean-{text_id}-{vid}"
            wav_path = os.path.join(AUDIO, f"{base}.wav")
            png_path = os.path.join(SPECTRO, f"{base}.png")
            sf.write(wav_path, np.clip(y, -1, 1), out_sr, subtype="PCM_16")
            spectrogram_png(y, out_sr, png_path)
            stats = analyze(y, out_sr)
            entry["variants"].append(
                {
                    **variant,
                    "sr": out_sr,
                    "file": f"audio/{base}.wav",
                    "spectro": f"spectro/{base}.png",
                    **stats,
                }
            )
            print("  wrote", os.path.basename(wav_path), f"{out_sr} Hz", flush=True)
        payload["texts"].append(entry)

    stats_path = os.path.join(ROOT, "stats.json")
    with open(stats_path, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=1)
    print(f"done -> {stats_path}")


if __name__ == "__main__":
    main()
