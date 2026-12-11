// Optional noise suppression for Kecil TTS audio (24 kHz mono).
// Bundled locally in ./noise/ so the HF Space works offline with no CDN.
// Off by default: these models target noisy microphone input, so they can
// colour clean synthetic speech. Enable from the Effects lab only if useful.

const RN_MODULE = './noise/rnnoise/index.js';
const RN_WORKLET = './noise/rnnoise/workletProcessor.js';
const RN_WASM = './noise/rnnoise/rnnoise.wasm';
const RN_SIMD = './noise/rnnoise/rnnoise_simd.wasm';
const DF_MODULE = './noise/deepfilternet.js';
const DF_WASM = new URL('./noise/assets/deepfilternet/df_bg.wasm', import.meta.url).href;
const DF_MODEL = new URL('./noise/assets/deepfilternet/DeepFilterNet3_onnx.tar.gz', import.meta.url).href;
const DF_WORKLET = new URL('./noise/assets/deepfilternet-worklet-processor.js', import.meta.url).href;

let rnLoad, dfLoad, progressCb = null;

export function setFilterProgress(cb) { progressCb = cb; }
function report(p) { if (progressCb) { try { progressCb(p); } catch (e) { /* ignore UI errors */ } } }

const simdOk = () => WebAssembly.validate(new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123,
  3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11,
]));

// fetch with real byte progress when the server sends Content-Length
async function fetchWithProgress(url, method) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${method} asset ${r.status} at ${url.split('/').pop()}`);
  const total = Number(r.headers.get('content-length')) || 0;
  if (!r.body || !total) return await r.arrayBuffer();
  const reader = r.body.getReader(), chunks = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); received += value.length;
    report({ phase: 'loading', method, pct: Math.min(100, Math.round(received / total * 100)) });
  }
  const out = new Uint8Array(received);
  let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
  return out.buffer;
}

async function resample(audio, from, to, tail = 0) {
  const frames = Math.ceil(audio.length * to / from) + tail;
  const ctx = new OfflineAudioContext(1, Math.max(1, frames), to);
  const buf = ctx.createBuffer(1, audio.length, from);
  buf.copyToChannel(audio, 0);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(ctx.destination);
  src.start();
  return (await ctx.startRendering()).getChannelData(0);
}

async function runWorklet(audio, makeNode, moduleUrl, sr = 48000) {
  const ctx = new OfflineAudioContext(1, Math.ceil(audio.length * sr / 24000) + sr, sr);
  await ctx.audioWorklet.addModule(moduleUrl);
  const node = await makeNode(ctx);
  const buf = ctx.createBuffer(1, audio.length, 24000);
  buf.copyToChannel(audio, 0);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(node).connect(ctx.destination);
  src.start();
  const out = (await ctx.startRendering()).getChannelData(0);
  if (node.destroy) node.destroy();
  return resample(out, sr, 24000);
}

// Fetch + compile ahead of time so the settings panel can show real progress.
export async function preloadNoiseFilter(method) {
  report({ phase: 'loading', method, pct: 0 });
  try {
    if (method === 'deepfilternet') {
      if (!dfLoad) {
        const [, mod] = await Promise.all([
          Promise.all([fetchWithProgress(DF_WASM, method), fetchWithProgress(DF_MODEL, method)]),
          import(DF_MODULE),
        ]);
        dfLoad = Promise.resolve(mod);
      }
      await dfLoad;
    } else {
      if (!rnLoad) {
        const wasm = await fetchWithProgress(simdOk() ? RN_SIMD : RN_WASM, method);
        rnLoad = import(RN_MODULE).then((mod) => ({ mod, wasm }));
      }
      await rnLoad;
    }
    report({ phase: 'ready', method, pct: 100 });
  } catch (e) {
    report({ phase: 'error', method, error: e?.message || String(e) });
    if (method === 'deepfilternet') dfLoad = null; else rnLoad = null;
    throw e;
  }
}

// ~110 KB WASM, 48 kHz AudioWorklet. Fast, but can sound muffled/metallic.
export async function filterRNNoise(audio) {
  if (!rnLoad) await preloadNoiseFilter('rnnoise');
  const { mod, wasm } = await rnLoad;
  return runWorklet(
    audio,
    (ctx) => new mod.RnnoiseWorkletNode(ctx, { wasmBinary: wasm, maxChannels: 1 }),
    RN_WORKLET,
  );
}

// DeepFilterNet3, ~8 MB model + ~14 MB WASM, 48 kHz AudioWorklet.
// pauseAttenuationDb == speechAttenuationDb disables the pause gate (no dropouts).
export async function filterDeepFilterNet(audio) {
  if (!dfLoad) await preloadNoiseFilter('deepfilternet');
  const mod = await dfLoad;
  return runWorklet(
    audio,
    async (ctx) => {
      const w = await mod.createDeepFilterNetAudioWorklet(ctx, {
        speechAttenuationDb: 25,
        pauseAttenuationDb: 25,
        bypassUntilReady: false,
        readyTimeoutMs: 20000,
      });
      const elapsed = ctx.state === 'running';
      await Promise.race([
        w.ready,
        new Promise((res) => setTimeout(res, elapsed ? 3000 : 8000)),
      ]);
      return w.node;
    },
    DF_WORKLET,
  );
}

export async function applyNoiseFilter(audio, method) {
  if (!audio || !audio.length) return audio;
  report({ phase: 'filtering', method });
  try {
    const out = method === 'deepfilternet'
      ? await filterDeepFilterNet(audio)
      : await filterRNNoise(audio);
    report({ phase: 'ready', method });
    return out;
  } catch (e) {
    report({ phase: 'error', method, error: e?.message || String(e) });
    console.warn('KecilTTS noise filter failed; using unfiltered audio', e);
    throw e;
  }
}
