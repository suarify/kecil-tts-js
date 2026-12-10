#!/usr/bin/env python3
"""Regenerate the four README voice samples.

Each clip is the same Malay greeting, "Assalamualaikum, selamat pagi.", spoken
by the default model of each of the four Kecil TTS voices. The clips are pure
model output at 24 kHz mono, with no effects applied.

The token ids below come from the package's own Malay front end:

    node --input-type=module -e "
      import { createG2P, normalize } from './src/g2p/index.js';
      const g = createG2P();
      console.log(g.tokens(g.phonemize(normalize('Assalamualaikum, selamat pagi.'))));
    "

Requires Python 3, onnxruntime and internet access to huggingface.co on first
run. Downloaded weights are cached in a temporary folder for this run only.

    python scripts/make-audio-samples.py
"""

import os
import sys
import tempfile
import urllib.request
import wave

import numpy as np
import onnxruntime as ort

SAMPLE_RATE = 24000
TEXT = "Assalamualaikum, selamat pagi."
TOKENS = [
    0, 43, 61, 43, 54, 43, 55, 63, 148, 43, 54, 43, 52, 53, 63, 55,
    3, 16, 61, 83, 54, 43, 55, 43, 62, 16, 58, 43, 92, 51, 4, 0,
]
MODELS = {
    "yati": "Suarify/kecil-tts-yati-v0.5.0",
    "michael": "Suarify/kecil-tts-michael-v0.3.1",
    "firdaus": "Suarify/kecil-tts-firdaus-v0.1",
    "nicole": "Suarify/kecil-tts-nicole-v0.2",
    "sean": "Suarify/kecil-tts-sean-v0.1",
}
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "docs", "audio")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    options = ort.SessionOptions()
    options.log_severity_level = 3  # silence the unused-initializer warnings
    with tempfile.TemporaryDirectory(prefix="kecil-audio-samples-") as cache:
        for voice, repo in MODELS.items():
            url = f"https://huggingface.co/{repo}/resolve/main/onnx/model_quantized.onnx"
            path = os.path.join(cache, f"{voice}.onnx")
            print(f"downloading {repo} ...", flush=True)
            urllib.request.urlretrieve(url, path)
            session = ort.InferenceSession(
                path, sess_options=options, providers=["CPUExecutionProvider"]
            )
            waveform = session.run(
                ["waveform"],
                {
                    "input_ids": np.asarray([TOKENS], dtype=np.int64),
                    "speed": np.asarray([1.0], dtype=np.float32),
                },
            )[0]
            pcm = np.clip(np.asarray(waveform).reshape(-1), -1.0, 1.0)
            out = os.path.join(OUT_DIR, f"assalamualaikum-selamat-pagi-{voice}.wav")
            with wave.open(out, "wb") as wav:
                wav.setnchannels(1)
                wav.setsampwidth(2)
                wav.setframerate(SAMPLE_RATE)
                wav.writeframes((pcm * 32767).astype("<i2").tobytes())
            print(f"{voice}: {len(pcm) / SAMPLE_RATE:.2f}s -> {out}", flush=True)
    print(f'Done. Text was "{TEXT}".')


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # noqa: BLE001 - maintainer script, show a clear error
        print(f"failed: {exc}", file=sys.stderr)
        raise
