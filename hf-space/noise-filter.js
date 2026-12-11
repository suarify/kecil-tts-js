// Optional noise suppression for Kecil TTS audio (24 kHz mono).
// Bundled locally in ./noise/ so the HF Space works offline with no CDN.
// Off by default: these models target noisy microphone input, so they can
// colour clean synthetic speech. Enable from the Effects lab only if useful.

const RN_SYNC = './noise/rnnoise-sync.js';
const GT_MODULE = './noise/rnnoise/index.js';        // @sapphi-red/web-noise-suppressor index (exports GtcrnWorkletNode)
const GT_WASM = './noise/gtcrn/gtcrn.wasm';
const GT_WORKLET = './noise/gtcrn/workletProcessor.js';
const DF_MODULE = './noise/deepfilternet.js';
const DF_WASM = new URL('./noise/assets/deepfilternet/df_bg.wasm', import.meta.url).href;
const DF_MODEL = new URL('./noise/assets/deepfilternet/DeepFilterNet3_onnx.tar.gz', import.meta.url).href;
const DF_WORKLET = new URL('./noise/assets/deepfilternet-worklet-processor.js', import.meta.url).href;

let rnLoad, dfLoad, gtLoad, progressCb = null;

export function setFilterProgress(cb) { progressCb = cb; }
function report(p) { if (progressCb) { try { progressCb(p); } catch (e) { /* ignore UI errors */ } } }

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

export function levelInfo(before, after) {
  const rms = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / Math.max(1, a.length)); };
  const a = rms(before), b = rms(after);
  const delta = 20 * Math.log10(Math.max(1e-9, b) / Math.max(1e-9, a));
  return { beforeDb: 20 * Math.log10(Math.max(1e-9, a)), afterDb: 20 * Math.log10(Math.max(1e-9, b)), deltaDb: delta };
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
    } else if (method === 'gtcrn') {
      if (!gtLoad) gtLoad = Promise.all([fetchWithProgress(GT_WASM, method), import(GT_MODULE)]);
      await gtLoad;
    } else {
      if (!rnLoad) {
        await fetchWithProgress(RN_SYNC, method);   // warms the browser cache
        rnLoad = import(RN_SYNC).then((m) => m.Rnnoise.load());
      }
      await rnLoad;
    }
    report({ phase: 'ready', method, pct: 100 });
  } catch (e) {
    report({ phase: 'error', method, error: e?.message || String(e) });
    if (method === 'deepfilternet') dfLoad = null;
    else if (method === 'gtcrn') gtLoad = null;
    else rnLoad = null;
    throw e;
  }
}

// Synchronous RNNoise frames (WASM) — no AudioWorklet timing races.
export async function filterRNNoise(audio) {
  if (!rnLoad) await preloadNoiseFilter('rnnoise');
  const rn = await rnLoad;
  const state = rn.createDenoiseState();
  const x = await resample(audio, 24000, 48000);
  const frame = rn.frameSize || 480;
  const out = new Float32Array(x.length);
  for (let i = 0; i + frame <= x.length; i += frame) {
    const piece = x.subarray(i, i + frame);
    state.processFrame(piece);   // mutates in place
    out.set(piece, i);
  }
  state.destroy();
  return resample(out, 48000, 24000);
}

// DeepFilterNet3, ~8 MB model + ~14 MB WASM, 48 kHz AudioWorklet.
// pauseAttenuationDb == speechAttenuationDb disables the pause gate (no dropouts).
export async function filterDeepFilterNet(audio) {
  if (!dfLoad) await preloadNoiseFilter('deepfilternet');
  const mod = await dfLoad;
  const ctx = new OfflineAudioContext(1, Math.ceil(audio.length * 2) + 48000, 48000);
  await ctx.audioWorklet.addModule(DF_WORKLET);
  const w = await mod.createDeepFilterNetAudioWorklet(ctx, {
    speechAttenuationDb: 25,
    pauseAttenuationDb: 25,
    bypassUntilReady: false,
    readyTimeoutMs: 20000,
  });
  const buf = ctx.createBuffer(1, audio.length, 24000);
  buf.copyToChannel(audio, 0);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(w.node).connect(ctx.destination);
  src.start();
  const rendering = ctx.startRendering();       // start first: worklet messages flow while rendering
  await Promise.race([w.ready, new Promise((r) => setTimeout(r, 15000))]);
  const out = (await rendering).getChannelData(0);
  w.dispose();
  return resample(out, 48000, 24000);
}

// GTCRN: modern light speech restoration WASM (~197 KB), 48 kHz AudioWorklet.
// Used only as a post-generation "voice fix" pass, never per streaming chunk.
export async function filterGTCRN(audio) {
  if (!gtLoad) await preloadNoiseFilter('gtcrn');
  const [wasm, mod] = await gtLoad;
  const up = await resample(audio, 24000, 48000);
  const head = 48000;                               // 1 s lead-in for worklet init
  const padded = new Float32Array(head + up.length);
  padded.set(up, head);
  const ctx = new OfflineAudioContext(1, padded.length + 4800, 48000);
  await ctx.audioWorklet.addModule(GT_WORKLET);
  const node = new mod.GtcrnWorkletNode(ctx, { wasmBinary: wasm, maxChannels: 1 });
  const buf = ctx.createBuffer(1, padded.length, 48000);
  buf.copyToChannel(padded, 0);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(node).connect(ctx.destination);
  src.start();
  const rendered = (await ctx.startRendering()).getChannelData(0);
  node.destroy();
  const tail = rendered.subarray(head, head + up.length);
  const out = await resample(tail, 48000, 24000);
  let e = 0; for (let i = 0; i < out.length; i++) e += out[i] * out[i];
  if (Math.sqrt(e / Math.max(1, out.length)) < 1e-4) throw new Error('GTCRN produced silence');
  return out;
}

export async function applyNoiseFilter(audio, method) {
  if (!audio || !audio.length) return audio;
  report({ phase: 'filtering', method });
  try {
    const out = method === 'deepfilternet'
      ? await filterDeepFilterNet(audio)
      : method === 'gtcrn'
        ? await filterGTCRN(audio)
        : await filterRNNoise(audio);
    report({ phase: 'ready', method, ...levelInfo(audio, out) });
    return out;
  } catch (e) {
    report({ phase: 'error', method, error: e?.message || String(e) });
    console.warn('KecilTTS noise filter failed; using unfiltered audio', e);
    throw e;
  }
}
