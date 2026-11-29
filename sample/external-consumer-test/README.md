# External consumer test

A standalone project that pretends to be a new developer installing `@suarify/kecil-tts` from the **public npm registry**. It contains no relative imports from this repository's source — every feature comes from the installed package.

## Install & run

```bash
cd sample/external-consumer-test
npm install
npm start
```

Open <http://localhost:5173>.

This is a zero-build frontend: `index.html` maps `@suarify/kecil-tts` to the installed package in `node_modules` and `@huggingface/transformers` to its browser ESM build on jsDelivr. `server.mjs` just serves the folder over HTTP.

If you switch this to a bundler (Vite/Webpack), alias `onnxruntime-node` and `sharp` to an empty stub: transformers.js v3 eagerly imports its Node backend even though browsers use WASM/WebGPU, otherwise the optimizer tries to bundle native binaries.

## What it tests

- `listVoices()`, `listVersions()`, `resolveModel()`, `VOICES`, `VOICE_VERSIONS`
- `normalize()`, `createG2P()`, `G2P`, `chunk()`
- `encodeWav()`, `concatFloat32()`, `downloadWav()`
- `listFxParameters()`, `listFxPresets()`, `FX_DEFAULTS`, `applyEffects()` with a full visual widget and generated code
- `loadTTS()`, `speak()`, `stream()`, `speakPCM()`
- `KecilTTS` / `Suaradee`, `runtimeInfo()`, `checkOnnxRuntime()`
- **Run all checks** exercises every export in one pass and prints ✓/✗ results in the log
