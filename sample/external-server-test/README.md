# External server-side test

A standalone Node project that pretends to be a developer installing `@suarify/kecil-tts` from npm and testing it on a server. It contains no relative imports from this repository — everything comes from the installed package.

## Install & run

```bash
cd sample/external-server-test
npm install
npm start
```

Open <http://localhost:3200> for the test console, or call the JSON endpoints directly.

Node 20+ is required. Server-side inference uses `onnxruntime-node`; call `/health` first to see whether the native ONNX runtime is available on your machine.

## Endpoints

- `GET /health` — `checkOnnxRuntime()` / `runtimeInfo()`
- `GET /voices` — `listVoices()`, `listVersions()`, `resolveModel()`
- `GET /effects` — `listFxParameters()`, `listFxPresets()`, `FX_DEFAULTS`
- `POST /g2p` — `normalize()`, `createG2P()`, `tokens()`, `chunk()`
- `POST /wav` — `encodeWav()`, `concatFloat32()`, `applyEffects()`
- `POST /test-all` — runs the full server-side check list and returns ✓/✗ lines
- `POST /speak` — `{ text, voice, version, speed, effects }` → `audio/wav` (503 if native ONNX is unavailable)

The `/test-all` check also verifies that `downloadWav()` correctly rejects in Node with a browser-only message.

`validate.mjs` fetches the endpoints, prints the raw JSON responses and validates the WAV sample rate / tone frequency:

```bash
node validate.mjs
```
