// Optional noise suppression for Kecil TTS audio (24 kHz mono).
// Bundled locally in ./noise/ so the HF Space works offline with no CDN.
// Off by default: these models target noisy microphone input, so they can
// colour clean synthetic speech. Enable from the Effects lab only if useful.

const RN_MODULE = './noise/rnnoise/index.js';
const RN_WORKLET = './noise/rnnoise/workletProcessor.js';
const RN_WASM = './noise/rnnoise/rnnoise.wasm';
const RN_SIMD = './noise/rnnoise/rnnoise_simd.wasm';
const DF_MODULE = './noise/deepfilternet.js';

let rnLoad, dfLoad;

const simdOk = () => WebAssembly.validate(new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123,
  3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11,
]));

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
  const rendering = ctx.startRendering();
  const out = (await rendering).getChannelData(0);
  if (node.destroy) node.destroy();
  return resample(out, sr, 24000);
}

// ~110 KB WASM, 48 kHz AudioWorklet. Fast, but can sound muffled/metallic.
export async function filterRNNoise(audio) {
  if (!rnLoad) rnLoad = (async () => {
    const [mod, wasm] = await Promise.all([
      import(RN_MODULE),
      fetch(simdOk() ? RN_SIMD : RN_WASM).then((r) => {
        if (!r.ok) throw new Error('rnnoise wasm ' + r.status);
        return r.arrayBuffer();
      }),
    ]);
    return { mod, wasm };
  })().catch((e) => { rnLoad = null; throw e; });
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
  if (!dfLoad) dfLoad = import(DF_MODULE).catch((e) => { dfLoad = null; throw e; });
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
      const renderingStarted = ctx.state === 'running';
      await Promise.race([
        w.ready,
        new Promise((res) => setTimeout(res, renderingStarted ? 3000 : 8000)),
      ]);
      return w.node;
    },
    new URL('./noise/assets/deepfilternet-worklet-processor.js', import.meta.url).href,
  );
}

export async function applyNoiseFilter(audio, method) {
  if (!audio || !audio.length) return audio;
  try {
    if (method === 'deepfilternet') return await filterDeepFilterNet(audio);
    return await filterRNNoise(audio);
  } catch (e) {
    console.warn('KecilTTS noise filter failed; using unfiltered audio', e);
    throw e;
  }
}
