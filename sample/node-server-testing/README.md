# Node server testing

A small end-to-end app that uses this library **on the server** and talks to it from a browser page.

- `GET /voices` → `listVoices()` — every speaker and version
- `GET /effects` → `listFxParameters()`, `listFxPresets()`, `FX_DEFAULTS`
- `POST /speak` → WAV rendered by `speak()` with speed and the full effects chain

## Run

Node 20+ is required.

```bash
node sample/node-server-testing/server.mjs
```

Open <http://localhost:3100>. Pick a speaker/version, set speed, choose an effects preset (or move any slider), then click **Render via Node**. The page plays the returned WAV and offers a download link.

You can also call it directly:

```bash
curl -X POST http://localhost:3100/speak \
  -H 'content-type: application/json' \
  -d '{"text":"Selamat pagi","voice":"yati","version":"v0.5 (latest)","speed":1,"effects":{"preset":"Warm + presence"}}' \
  -o out.wav
```

## Runtime requirements / ONNX support

Server-side synthesis uses `@huggingface/transformers` with `device: 'cpu'` via **onnxruntime-node**, a native binding. It has prebuilt binaries for:

- Windows x64 / arm64 (CPU; also DirectML), Linux x64 / arm64, macOS x64 / arm64
- Node 20+ is required
- On Windows, an up-to-date Visual C++ runtime is required; otherwise the native DLL fails with `DLL initialization routine failed`

The library exposes `checkOnnxRuntime()` and `runtimeInfo()` so a server can check this at startup. This sample calls `checkOnnxRuntime()` on boot and, if the native binding is unavailable, returns a clear 503 from `/speak` instead of crashing. `GET /health` reports the runtime status.

transformers.js v3 does **not** offer a WASM fallback in Node (WASM/WebGPU are browser backends). If your server lacks the native runtime, run inference in a browser using `sample/client-side-testing`, or use the Python package `kecil_tts` with `onnxruntime`.

The sample needs no API key or network service beyond the initial Hugging Face model download.
