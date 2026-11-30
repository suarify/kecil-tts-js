# @suarify/kecil-tts

[![npm version](https://img.shields.io/npm/v/@suarify/kecil-tts)](https://www.npmjs.com/package/@suarify/kecil-tts)
[![license](https://img.shields.io/npm/l/@suarify/kecil-tts)](LICENSE)

## Why Kecil TTS

**Malay speech that stays on the device.** Kecil TTS is a compact Bahasa Melayu text-to-speech engine for browsers and Node.js. Each voice is a single ONNX file about 8 MB, so a page loads fast, works without an internet connection after the first download, and never sends what a user types to a server. No API key, no account, no per-request cost.

- **Small and fast** — an 8 MB voice model loads in a browser tab and starts speaking in well under a second on a normal laptop.
- **Private by design** — synthesis runs locally with WebGPU or WASM; typed text and audio do not leave the device.
- **No GPU needed** — one CPU thread is enough, so it works on kiosks, Raspberry Pi, mini PCs and older laptops.
- **Malay, properly localized** — Bahasa Melayu normalization and G2P are built in, including everyday Malaysian English words and local pronunciation.
- **Where it fits** — IVR and call-centre prompts, voice bots, kiosks and vending machines, offline Android/iOS helpers, accessible reading for websites, e-learning, and Node.js services that need speech without a cloud dependency.
- **Voices** — Yati, Michael, Firdaus and Nicole, with several versions each.
- **Streaming** — playback starts before the whole sentence is rendered.

## Try it

[![Kecil TTS live demo](https://raw.githubusercontent.com/suarify/kecil-tts-js/main/docs/screenshot.jpg)](https://suarify.github.io/kecil-tts-js/)

Open the [live demo](https://suarify.github.io/kecil-tts-js/) or the [Hugging Face Space](https://huggingface.co/spaces/Suarify/kecil-tts-web) to type Malay text and listen in the browser.

## Get started

```bash
npm i @suarify/kecil-tts
```

```js
import { speak } from '@suarify/kecil-tts';

const { wav, sampleRate } = await speak(
  'Selamat pagi, boleh saya bantu encik hari ini?',
  { voice: 'yati' }
);

// Browser: play it immediately
new Audio(URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }))).play();
// Node.js: import { writeFileSync } from 'node:fs';
//          writeFileSync('out.wav', Buffer.from(wav));
```

```bash
npm i @suarify/kecil-tts
```

```js
import { speak } from '@suarify/kecil-tts';

const { wav, sampleRate } = await speak(
  'Selamat pagi, boleh saya bantu encik hari ini?',
  { voice: 'yati', speed: 1 }
);

// Browser:
new Audio(URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }))).play();
// Node: writeFileSync('out.wav', Buffer.from(wav));
```

Node.js 20+ is required for server-side use. Browsers need a modern build tool (Vite, Webpack, Next.js, etc.) or an import map.

## Use cases

- **Web frontends** — in-browser Malay speech with WebGPU (WASM fallback); text never leaves the device.
- **Node services** — generate WAV for IVR, call-centre prompts, kiosks and notifications.
- **Edge / offline** — 8 MB models run on one CPU thread with no GPU, API key or per-request cost.
- **Streaming** — start playback before the whole sentence is synthesized.
- **Voice variety** — four speakers (Yati, Michael, Firdaus, Nicole) with multiple versions and an effects lab matching the HF Space.

## Why this package

- Runs the 8 MB ONNX models locally with [transformers.js](https://github.com/huggingface/transformers.js) — no API key, no server required.
- Malay text normalization + G2P are bundled, so consumers ship no extra lexicon files.
- Outputs `Float32Array` PCM or ready-to-play 16-bit WAV, plus streaming and effects presets.
- `checkOnnxRuntime()` / `runtimeInfo()` give a clear preflight on servers.

<img src="https://raw.githubusercontent.com/suarify/kecil-tts-js/main/sample/client-side-testing/suarify-logo.png" width="48" alt="Suarify logo" /> Built by [Suarify](https://suarify.my). Original browser demo: [Kecil-TTS web Space](https://huggingface.co/spaces/Suarify/kecil-tts-web).

## Browser

```js
import { speak } from '@suarify/kecil-tts';

const { audio, sampleRate, wav } = await speak(
  'Selamat pagi, boleh saya bantu encik hari ini?',
  { voice: 'yati', speed: 1 }
);

const player = new Audio(URL.createObjectURL(new Blob([wav], { type: 'audio/wav' })));
await player.play();
```

`wav` is an `ArrayBuffer`; `audio` is a `Float32Array` at 24 kHz if you want to process it yourself.

### Streaming

```js
import { stream, concatFloat32, encodeWav, SAMPLE_RATE } from '@suarify/kecil-tts';

const chunks = [];
for await (const pcm of stream('Assalamualaikum, ini adalah ujian.', { voice: 'michael' })) {
  chunks.push(pcm);               // each chunk arrives as soon as it is synthesized
  playChunk(pcm, SAMPLE_RATE);    // e.g. Web Audio buffer source
}
const wav = encodeWav(concatFloat32(chunks), SAMPLE_RATE);
```

### React / Next.js note

The model download and ONNX runtime are browser-side. In Next.js, import the package in a client component (`'use client'`) or dynamically import it with `ssr: false`.

## Node.js

```js
import { speak } from '@suarify/kecil-tts';
import { writeFileSync } from 'node:fs';

const { wav, sampleRate } = await speak('Harga RM12.50 ya.', { voice: 'yati' });
writeFileSync('out.wav', Buffer.from(wav));
console.log('sample rate', sampleRate);
```

`loadTTS()` caches one model instance; `speak()` and `stream()` reuse it.

A ready-to-run HTTP endpoint is in [`examples/node-server.mjs`](examples/node-server.mjs):

```bash
node examples/node-server.mjs
curl -X POST http://localhost:3000/speak \
  -H 'content-type: application/json' \
  -d '{"text":"Selamat pagi"}' -o out.wav
```

## Voices

Four speakers are available, matching the [web Space](https://huggingface.co/spaces/Suarify/kecil-tts-web). Each has several versions.

| Key | Default model (latest) | Notes |
| --- | --- | --- |
| `yati` (default) | `Suarify/kecil-tts-yati-v0.5.0` | Female, default speaker; versions v0.1 → v0.5 |
| `michael` | `Suarify/kecil-tts-michael-v0.3.1` | Male; versions v0.1 → v0.3.1 |
| `firdaus` | `Suarify/kecil-tts-firdaus-v0.1` | Male, early release built from Yati v0.5 |
| `nicole` | `Suarify/kecil-tts-nicole-v0.2` | Female, rebuilt from Yati v0.5 with fixed loudness |

Pick an older release with `version` (a label or full repo id), or bypass the presets with a raw `model` id:

```js
await speak('Selamat pagi.', { voice: 'yati', version: 'v0.4.1' });
await speak('Selamat pagi.', { model: 'Suarify/kecil-tts-yati-v0.4' });
```

`VOICE_VERSIONS` lists every model id and label; `resolveModel(voice, { version, model })` resolves one.

## API

- `speak(text, options)` → `{ audio: Float32Array, sampleRate: number, wav: ArrayBuffer }`
- `stream(text, options)` → async iterator of `Float32Array` chunks
- `speakPCM(text, options)` → `{ audio, sampleRate }` (collected stream)
- `loadTTS(options)` → cached `KecilTTS` instance
- `encodeWav(samples, sampleRate)` → `ArrayBuffer`
- `concatFloat32(chunks)` → `Float32Array`
- `listVoices()` / `listVersions(voice?)` — every speaker, version label and model id
- `applyEffects(audio, { sampleRate, effects })` — the Space's effect chain, in pure JS
- `downloadWav(wav, { filename })` — browser download helper
- `listFxParameters()` / `listFxPresets()` / `FX_DEFAULTS` — all effect knobs, ranges and presets
- `checkOnnxRuntime()` / `runtimeInfo()` — server-side preflight for the native ONNX binding
- `createG2P()` / `normalize()` / `chunk()` — the Malay front end, if needed
- `VOICES`, `VOICE_VERSIONS`, `resolveModel()`, `DEFAULT_VOICE`, `SAMPLE_RATE`, `FIRST_MAX`, `LATER_MAX`

Common options: `voice`, `version`, `model`, `speed` (default `1`), `pause` (default `0.12` seconds between chunks), `effects` (preset name or parameter object), `device` (`auto`/`webgpu`/`wasm`/`cpu`), `dtype` (`q8`), `progressCallback`, `local` + `modelRoot` for offline/local model folders.

### Speed and effects

`speed` is passed to the model. `effects` applies the same chain as the HF Space (tone EQ, exciter, doubling/chorus, echo, room and output gain/limiter) plus all presets such as `Warm + presence`, `Brighter`, `Haas double`, `Chorus thick`, `Drag tail`, `Small room` and `Smooth the robot`:

```js
const { wav } = await speak('Selamat malam.', {
  voice: 'nicole',
  speed: 0.9,
  effects: { preset: 'Warm + presence', bdG: 4, rvM: 0.2 },
});
// Effects are stateful: they are applied in speak()/speakPCM(). For stream(),
// collect the chunks and call applyEffects() on the combined audio.
```

### Lower-level class

```js
import { KecilTTS } from '@suarify/kecil-tts';

const tts = await KecilTTS.load({ model: 'Suarify/kecil-tts-yati-v0.5.0' });
const { audio, sampleRate } = await tts.speak('Selamat malam.');
// tts.phonemize(text), tts.pieces(text), tts.stream(text), tts.synth(phonemes, speed)
```

`Suaradee` is exported as a backwards-compatible alias of `KecilTTS`; `KecilTTS.from_pretrained(model)` also works.

## Testing samples

- [`sample/client-side-testing`](sample/client-side-testing) — zero-build browser page: voices/versions, buffered speech, streaming, effects presets, playback and WAV download.
- [`sample/node-server-testing`](sample/node-server-testing) — small Node HTTP app using the library: `/voices`, `/effects` and `/speak` with speed + effects, driven by a browser page.
- [`sample/external-consumer-test`](sample/external-consumer-test) — standalone frontend that installs `@suarify/kecil-tts` from npm and runs every feature (15/15 ✓).
- [`sample/external-server-test`](sample/external-server-test) — standalone Node server that installs the package from npm; `node validate.mjs` prints raw JSON and frequency checks.

## Validation logs

### External browser consumer (installed from npm)

```
✓ DEFAULT_VOICE / DEFAULT_MODEL: yati, Suarify/kecil-tts-yati-v0.5.0
✓ VOICES / VOICE_VERSIONS: 4 speakers, 14 versions
✓ listVoices / listVersions: 4 speakers, 2 Nicole versions
✓ resolveModel: Suarify/kecil-tts-yati-v0.4.1
✓ normalize / createG2P / chunk: harɡa dua bəlas riŋɡit lima pu…, chunks=5
✓ encodeWav / concatFloat32: 150 samples → 344 WAV bytes
✓ listFxParameters / listFxPresets: 5 groups, 8 presets
✓ applyEffects: 28200 shaped samples
✓ runtimeInfo / checkOnnxRuntime: node=false, nativeOnnx=true
✓ loadTTS: device=webgpu
✓ KecilTTS / Suaradee alias: 28200 samples
✓ speak: 147480 samples
✓ speakPCM: 147480 samples
✓ stream: 3 chunks
✓ downloadWav: triggered
```

### External server consumer — `POST /test-all`

```
✓ DEFAULT_VOICE / DEFAULT_MODEL: yati, Suarify/kecil-tts-yati-v0.5.0
✓ VOICES / VOICE_VERSIONS: 4 speakers, 14 versions
✓ listVoices / listVersions: 4 speakers, 6 Yati versions
✓ resolveModel: Suarify/kecil-tts-michael-v0.3.1
✓ normalize / createG2P / G2P / chunk: harɡa dua bəlas riŋɡit lima …, chunks=7
✓ encodeWav / concatFloat32: 150 samples → 344 WAV bytes
✓ listFxParameters / listFxPresets / FX_DEFAULTS: 5 groups, 8 presets, 15 knobs
✓ applyEffects: 0.4019
✓ downloadWav guard (Node): correctly rejected with browser-only message
✓ runtimeInfo / checkOnnxRuntime: nativeOnnx=false
↷ model checks SKIPPED: A dynamic link library (DLL) initialization routine failed.
```

`GET /health` on that machine:

```json
{ "ok": false, "runtime": { "ok": false, "nativeLoaded": false,
  "error": "A dynamic link library (DLL) initialization routine failed. ... onnxruntime_binding.node",
  "suggestion": "Use Node 20+ on a supported platform with a current Visual C++ runtime (Windows). If unavailable, run the model in a browser or use the Python package kecil_tts with onnxruntime." } }
```

`POST /speak` returns `503` with the same guidance instead of crashing. Model inference was therefore **not** executed on that Windows host; the browser tests above did run real WebGPU inference.

### Frequency / WAV validation (from `node validate.mjs`)

```
SAMPLE_RATE constant: 24000 Hz
WAV header sample rate: 24000 Hz
WAV header byte rate: 48000 bytes/s
WAV data bytes: 48000 expected: 48000
input tone: 440 Hz
dominant freq (dry, zero-crossing): 440.00 Hz
dominant freq (dry, DFT peak): 440.00 Hz
dominant freq (effects applied): 440.00 Hz
audio duration: 1.000 s
```

## Notes

- No audio or text leaves the device. Model files are fetched from Hugging Face and cached by the browser/Node.
- Server-side inference uses the native `onnxruntime-node` binding (Node 20+; Windows x64/arm64, Linux x64/arm64, macOS x64/arm64). Call `checkOnnxRuntime()` at startup to verify it; browsers use WASM/WebGPU and need no native runtime.
- The first synthesis includes model load and a warm-up; reuse `loadTTS()`/`speak()` to avoid reloading.
- Models v0.4.1/v0.5 (Yati), v0.3.1 (Michael), Nicole and Firdaus are CC BY 4.0; older versions are Apache-2.0. The package code is Apache-2.0. See [`NOTICE`](NOTICE).

## Development

```bash
npm test                  # front-end and WAV checks (no model download)
node scripts/embed-g2p.cjs  # regenerate embedded lexicons from _upstream/g2p
```

## Motivation & inspiration

Inspired by [Kokoro](https://github.com/hexgrad/kokoro), Kecil-TTS fills a real gap: there was no lightweight, easy-to-use **Bahasa Malaysia** text-to-speech model under 8 MB that runs on a plain CPU — and directly in a browser. The models here have 7.9M parameters, download in one small ONNX file, and need no GPU, API key or server round-trip.

Built on `sahilmahendrakar/Paradee-8M-v1.3`, Kokoro-82M and Chatterbox. See [`NOTICE`](NOTICE) for model credits and licenses.
