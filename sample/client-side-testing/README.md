# Client-side testing

A zero-build browser page that imports the package source directly and checks the full feature set.

## UI flow

0. The top bar links to the npm package, offers a one-click copy of `npm i @suarify/kecil-tts`, and shows a short quick-start snippet.
1. The **Try It** and **Available voices & versions** sections are collapsed by default. Opening **Try It** automatically starts loading the model — the floating overlay shows progress and disappears when ready, with no extra click. Changing speaker/version re-loads automatically.
2. After loading, the overlay disappears and the text area unlocks. Changing speaker/version brings the overlay back.
3. Use **Generate audio** at the bottom. The **Stream** checkbox is on by default; uncheck it for buffered `speak()`.
4. Generated audio auto-plays, shows a waveform, duration/sample count and a small ⬇ download button.
5. **Effects** and **Sample code** are collapsed by default — expand them when needed. Each code snippet has a **Try it** button that runs it and prints the result in the log.

The header uses the animated chick GIF (`chick_animation.gif`), and a mid-page brand strip shows the Suarify logo with links to the original Hugging Face Space and suarify.my.

## Run

From the repository root, serve the folder over HTTP (ES modules and import maps do not work from `file://`):

```bash
python -m http.server 8000
```

Then open <http://localhost:8000/sample/client-side-testing/>.

`localhost` is a secure context, so WebGPU is available in browsers that support it. If WebGPU is denied, the page falls back to single-threaded WASM automatically.

The import map in `index.html` maps `@huggingface/transformers` to the jsDelivr ESM build so no `npm install` or bundler is needed for this test. For a real app, install the package normally (`npm i @suarify/kecil-tts`) and import from `@suarify/kecil-tts`.
