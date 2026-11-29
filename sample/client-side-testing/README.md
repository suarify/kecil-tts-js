# Client-side testing

A zero-build browser page that imports the package source directly and checks:

- model loading (WebGPU when available, WASM otherwise),
- buffered synthesis via `speak()`,
- incremental synthesis via `stream()`,
- WAV playback and download.

The page uses the same **Outfit / Sora / JetBrains Mono** font stack and the chick logo
(`kecil-logo.png`) as the original Space. An **Available voices & versions** section above the code
lists every speaker and version returned by `listVoices()`.

The effects controls are the full widget from the HF Space (presets plus a slider for every
parameter). Changing them rewrites the `applyEffects()` snippet at the bottom so the generated code
matches what you heard. Every snippet has a short purpose line and a **Try it** button that runs it
and prints the result in the log; only one Try-it can run at a time to avoid overlapping model loads.

The "Sample code" section is split into:

1. **Basic start — load + play with stream** — the most common use case.
2. Function-by-function snippets: `listVoices` / `listVersions`, `applyEffects`, `downloadWav`,
   `loadTTS`, `speak`, `stream`, `speakPCM`, `encodeWav` / `concatFloat32`, `createG2P` /
   `normalize`, the `KecilTTS` class and a Node.js server-side example.

The **FX preset** selector passes the Space's presets (or custom parameters) into the effect chain.
All snippets are syntax-coloured, use JetBrains Mono, and have a Copy button.

For a full server round-trip, see [`../node-server-testing`](../node-server-testing).

## Run

From the repository root, serve the folder over HTTP (ES modules and import maps do not work from `file://`):

```bash
python -m http.server 8000
```

Then open <http://localhost:8000/sample/client-side-testing/>.

`localhost` is a secure context, so WebGPU is available in browsers that support it. If WebGPU is denied (for example in an embedded iframe), the page falls back to single-threaded WASM automatically.

## What to check

1. Click **1. Load model** — the first download is about 8.5 MB and is cached by the browser.
2. Edit the Malay text, pick a voice, adjust speed, then click **2. Speak (buffered)**.
3. Click **3. Stream (chunk by chunk)** — the log should show several chunks arriving before the last one is synthesized.
4. Click **Download WAV** to save `kecil-tts.wav`.

The import map in `index.html` maps `@huggingface/transformers` to the jsDelivr ESM build so no `npm install` or bundler is needed for this test. For a real app, install the package normally (`npm i @suarify/kecil-tts`) and import from `@suarify/kecil-tts`.
