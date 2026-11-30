# SKILL: Kecil TTS

Use this skill when a user wants Malaysian Malay (Bahasa Melayu) text-to-speech in a browser or Node.js using the `@suarify/kecil-tts` npm package.

## What it is

- Lightweight Malay TTS inspired by Kokoro. Each voice is a single ~8 MB ONNX file (7.9M parameters).
- Runs locally with WebGPU/WASM in browsers, or CPU in Node.js 20+. No API key, no server round-trip.
- Four speakers with multiple versions: `yati` (default), `michael`, `firdaus`, `nicole`.
- Demo: https://suarify.github.io/kecil-tts-js/ · HF Space: https://huggingface.co/spaces/Suarify/kecil-tts-web

## Install

```bash
npm i @suarify/kecil-tts
```

## Quick start

```js
import { speak } from '@suarify/kecil-tts';

const { audio, sampleRate, wav } = await speak(
  'Selamat pagi, boleh saya bantu encik hari ini?',
  { voice: 'yati', speed: 1 }
);
// Browser: new Audio(URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }))).play()
// Node: writeFileSync('out.wav', Buffer.from(wav))
```

## Streaming

```js
import { stream, concatFloat32, encodeWav, SAMPLE_RATE } from '@suarify/kecil-tts';

const chunks = [];
for await (const pcm of stream('Assalamualaikum, ini ujian.', { voice: 'michael' })) chunks.push(pcm);
const wav = encodeWav(concatFloat32(chunks), SAMPLE_RATE);
```

## Pick a version

```js
await speak('Selamat pagi.', { voice: 'yati', version: 'v0.4.1' });
await speak('Selamat pagi.', { model: 'Suarify/kecil-tts-yati-v0.4' });
```

## Key API

- `speak(text, opts)`, `stream(text, opts)`, `speakPCM(text, opts)`, `loadTTS(opts)`
- `encodeWav(audio, sampleRate)`, `concatFloat32(chunks)`, `downloadWav(wav, { filename })`
- `applyEffects(audio, { effects })`, `listFxParameters()`, `listFxPresets()`
- `listVoices()`, `listVersions()`, `resolveModel()`
- `normalize()`, `createG2P()`, `chunk()`
- `KecilTTS` / `Suaradee` class with `from_pretrained()`
- `VOICES`, `VOICE_VERSIONS`, `runtimeInfo()`, `checkOnnxRuntime()`

Common options: `voice`, `version`, `model`, `speed`, `effects`, `device`, `dtype`, `progressCallback`.

## Effects

Use HF Space presets: `Warm + presence`, `Brighter`, `Haas double`, `Chorus thick`, `Drag tail`, `Small room`, `Smooth the robot`.

```js
const { wav } = await speak('Selamat malam.', {
  voice: 'nicole',
  speed: 0.9,
  effects: { preset: 'Warm + presence', bdG: 4 },
});
```

## Guidance

- Prefer `speak()` for short utterances, `stream()` for longer text or low latency.
- Reuse `loadTTS()` instead of reloading models per request.
- On servers, call `checkOnnxRuntime()` at startup; browsers need no native runtime.
- Model credits/licences: see NOTICE. Built by Suarify: https://suarify.my
