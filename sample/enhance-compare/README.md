# Sean — enhancement comparison

Local listening test: is the Sean voice less robotic before or after speech
enhancement? Two Malay clips are synthesised with the Sean model, then run
through three enhancers plus chains, loudness-matched and rendered into a
single A/B page.

| Variant | What it is |
| --- | --- |
| `raw` | Sean ONNX output, 24 kHz mono |
| `raw48` | Raw resampled to 48 kHz (control — isolates the sample-rate change) |
| `flashsr` | [FlashSR](https://huggingface.co/YatharthS/FlashSR) ONNX super-resolution, 16 → 48 kHz |
| `dpdfnet_hr` | [sherpa-onnx DPDFNet 2 HR](https://github.com/k2-fsa/sherpa-onnx/releases/tag/speech-enhancement-models) (`dpdfnet2_48khz_hr.onnx`) |
| `dfn3` | [DeepFilterNet3](https://github.com/Rikorose/DeepFilterNet) at 48 kHz |
| `dfn3_flashsr` | DeepFilterNet3 → FlashSR |
| `dfn3_dpdfnet` | DeepFilterNet3 → DPDFNet HR |

Every clip is normalised to −20 LUFS with a −1.5 dBFS true-peak ceiling, so
level differences do not bias the comparison.

## Build

```bash
pip install numpy soundfile librosa onnxruntime sherpa-onnx pyloudnorm matplotlib torch deepfilternet
python sample/enhance-compare/build.py
```

First run downloads the three models into `models/` (about 19 MB) and
DeepFilterNet3 weights into its own cache. Later runs reuse them.

Outputs: `audio/*.wav`, `spectro/*.png`, `stats.json`.

## Listen

Serve the repo root so the browser can fetch `stats.json`:

```bash
python -m http.server 8123
# http://127.0.0.1:8123/sample/enhance-compare/
```

The page has a synced A/B player (raw in A, pick any variant for B), cards with
spectrograms and measured stats, and a blind pick + rating mode. Ratings stay in
`localStorage`.

## Metrics

Computed at 48 kHz for every clip: spectral centroid, share of energy above
6 kHz, spectral flatness, harmonic-to-residual ratio from HPSS, and pYIN F0
median / standard deviation in semitones. The 48 kHz resample control is there
to prove the analysis itself does not move.

## What the numbers said

On the two clips (see `stats.json` for the exact run):

- **FlashSR** adds about **+4 to +6 dB above 6 kHz** and raises flatness
  (breath/air noise). Pitch and F0 spread do not move — it is a bandwidth
  change, not a prosody change.
- **DPDFNet 2 HR** and **DeepFilterNet3** leave F0 untouched and barely change
  the 6 kHz band; both raise flatness slightly, which is residual gating noise.
- **DFN3 → DPDFNet HR** stacks the most flatness (≈0.04 vs 0.0004 raw) — two
  denoisers in series on clean speech tend to add musical noise.
- All measured F0 medians and spreads stay within ~0.02 semitones, so nothing
  here flattens the delivery; any "robotic" difference is timbre, not intonation.

Enhancers are trained on noisy real speech, so a clean TTS voice is out of
distribution. Whether any of this sounds *less* robotic is a listening call —
that is what the page is for.
