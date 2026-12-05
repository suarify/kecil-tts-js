"""Kecil TTS Python example - Malay text to speech on one CPU thread.

Install:
    pip install onnxruntime numpy huggingface_hub soundfile
    pip install https://huggingface.co/Suarify/kecil-tts-yati-v0.5.0/resolve/main/dist/kecil_tts-0.5.0-py3-none-any.whl

Run:
    python sample/python/kecil_tts_example.py

The model (~8.5 MB) downloads once via huggingface_hub, then runs offline.
"""

import soundfile as sf

from kecil_tts import KecilTTS, SAMPLE_RATE

TEXT = "Assalamualaikum, selamat pagi."
OUT = "out.wav"

tts = KecilTTS.from_pretrained("Suarify/kecil-tts-yati-v0.5.0")
y = tts(TEXT)  # float32 @ 24 kHz
sf.write(OUT, y, SAMPLE_RATE)  # 16-bit PCM mono WAV
print(f"{OUT}: {len(y) / SAMPLE_RATE:.2f} s @ {SAMPLE_RATE} Hz")

# Streaming: first audio sooner
# for piece in tts.stream(TEXT):
#     play(piece)

# Optional playback: pip install sounddevice
# import sounddevice as sd
# sd.play(y, SAMPLE_RATE); sd.wait()

# Local ONNX instead of the Hub: KecilTTS("/path/to/model_quantized.onnx")
# Env vars: SUARADEE_MODEL (local path) / SUARADEE_REPO (HF repo id)
