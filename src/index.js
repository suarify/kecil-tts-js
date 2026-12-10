// @suarify/kecil-tts — Malay text-to-speech for browsers and Node.js.
// Runs the small ONNX models from https://huggingface.co/Suarify locally:
// nothing is sent to a server and no API key is needed.
import {
  Suaradee,
  KecilTTS,
  DEFAULT_MODEL,
  SAMPLE_RATE,
  FIRST_MAX,
  LATER_MAX,
  G2P_OPTIONS,
  splitSentences,
} from './tts.js';
import { encodeWav, concatFloat32 } from './wav.js';
import { applyEffects } from './effects.js';
import { runtimeInfo, checkOnnxRuntime } from './runtime.js';

export {
  Suaradee,
  KecilTTS,
  DEFAULT_MODEL,
  SAMPLE_RATE,
  FIRST_MAX,
  LATER_MAX,
  G2P_OPTIONS,
  splitSentences,
  encodeWav,
  concatFloat32,
};
export { G2P, normalize, chunk, createG2P } from './g2p/index.js';
export { runtimeInfo, checkOnnxRuntime } from './runtime.js';
export {
  FX_PARAMETERS,
  FX_DEFAULTS,
  FX_PRESETS,
  applyEffects,
  listFxParameters,
  listFxPresets,
} from './effects.js';

// All versions offered by the Kecil-TTS web Space.
export const VOICE_VERSIONS = Object.freeze({
  yati: Object.freeze([
    { id: 'Suarify/kecil-tts-yati-v0.5.0', label: 'v0.5 (latest)' },
    { id: 'Suarify/kecil-tts-yati-v0.4.1', label: 'v0.4.1' },
    { id: 'Suarify/kecil-tts-yati-v0.4', label: 'v0.4' },
    { id: 'Suarify/kecil-tts-yati-v0.3', label: 'v0.3' },
    { id: 'Suarify/kecil-tts-yati-v0.2', label: 'v0.2' },
    { id: 'Suarify/kecil-tts-yati-v0.1', label: 'v0.1' },
  ]),
  michael: Object.freeze([
    { id: 'Suarify/kecil-tts-michael-v0.3.1', label: 'v0.3.1 (latest)' },
    { id: 'Suarify/kecil-tts-michael-v0.3.0', label: 'v0.3.0' },
    { id: 'Suarify/kecil-tts-michael-v0.2.2', label: 'v0.2.2' },
    { id: 'Suarify/kecil-tts-michael-v0.2', label: 'v0.2' },
    { id: 'Suarify/kecil-tts-michael-v0.1', label: 'v0.1' },
  ]),
  firdaus: Object.freeze([
    { id: 'Suarify/kecil-tts-firdaus-v0.1', label: 'v0.1' },
  ]),
  nicole: Object.freeze([
    { id: 'Suarify/kecil-tts-nicole-v0.2', label: 'v0.2 (latest)' },
    { id: 'Suarify/kecil-tts-nicole-v0.1', label: 'v0.1' },
  ]),
  sean: Object.freeze([
    { id: 'Suarify/kecil-tts-sean-v0.1', label: 'v0.1' },
  ]),
});

const voiceInfo = (key, name, gender, sub, card, note) => Object.freeze({
  name,
  gender,
  sub,
  card,
  note,
  model: VOICE_VERSIONS[key][0].id,
});

export const VOICES = Object.freeze({
  yati: voiceInfo('yati', 'Yati', 'female', 'female voice · default',
    'https://huggingface.co/Suarify/kecil-tts-yati-v0.5.0',
    'Default speaker. v0.5 is the latest release.'),
  michael: voiceInfo('michael', 'Michael', 'male', 'male voice · new',
    'https://huggingface.co/Suarify/kecil-tts-michael-v0.3.1',
    'v0.3.1 fixes the slow timing of v0.3.0 with training-faithful synthesis.'),
  firdaus: voiceInfo('firdaus', 'Firdaus', 'male', 'male voice · early release',
    'https://huggingface.co/Suarify/kecil-tts-firdaus-v0.1',
    'Built from Yati v0.5. v0.1 sounds robotic — published for feedback.'),
  nicole: voiceInfo('nicole', 'Nicole', 'female', 'female voice',
    'https://huggingface.co/Suarify/kecil-tts-nicole-v0.2',
    'Rebuilt from Yati v0.5 with fixed loudness and +25% volume.'),
  sean: voiceInfo('sean', 'Sean', 'male', 'male voice · new',
    'https://huggingface.co/Suarify/kecil-tts-sean-v0.1',
    'Early release. Candidate int8 weights published at the owner request; see the model card for limits.'),
});

export const DEFAULT_VOICE = 'yati';

const instances = new Map();

// Resolve a model id from voice, version label/id or an explicit repo id.
export function resolveModel(voice, { version, model } = {}) {
  if (model) return model;
  if (!voice) return DEFAULT_MODEL;
  const info = VOICES[voice];
  if (!info) throw new Error(`Unknown voice "${voice}". Choose one of: ${Object.keys(VOICES).join(', ')}`);
  if (version) {
    const found = VOICE_VERSIONS[voice].find((v) => v.id === version || v.label === version);
    if (!found) throw new Error(`Unknown version "${version}" for ${voice}. Choose one of: ${VOICE_VERSIONS[voice].map((v) => v.label).join(', ')}`);
    return found.id;
  }
  return info.model;
}

let runtimeCheck;
async function assertRuntime() {
  if (typeof process === 'undefined' || !process.versions?.node) return;
  if (!runtimeCheck) runtimeCheck = checkOnnxRuntime();
  const result = await runtimeCheck;
  if (!result.ok) {
    throw new Error(`KecilTTS: native ONNX runtime unavailable (${result.error}). ${result.suggestion}`);
  }
}

// Load (and reuse) a synthesized model instance.
export async function loadTTS(options = {}) {
  await assertRuntime();
  const {
    voice = DEFAULT_VOICE,
    model,
    version,
    device = 'auto',
    dtype = 'q8',
    local = false,
    modelRoot,
    sessionOptions,
    progressCallback,
    g2p,
  } = options;

  const id = resolveModel(voice, { model, version });
  const key = JSON.stringify([id, device, dtype, local, modelRoot ?? null]);
  let pending = instances.get(key);
  if (!pending) {
    pending = KecilTTS.load({ model: id, device, dtype, local, modelRoot, sessionOptions, progressCallback, g2p });
    instances.set(key, pending);
    pending.catch(() => instances.delete(key));
  }
  return pending;
}

function splitOptions(options) {
  const {
    voice, model, version, device, dtype, local, modelRoot, sessionOptions, progressCallback, g2p,
    speed = 1.0, pause = 0.12, firstMax = FIRST_MAX, effects,
  } = options;
  return {
    load: { voice, model, version, device, dtype, local, modelRoot, sessionOptions, progressCallback, g2p },
    synth: { speed, pause, firstMax },
    effects,
  };
}

// All speakers and every published version, ready for a dropdown or API response.
export function listVoices() {
  return Object.entries(VOICES).map(([key, info]) => ({
    key,
    name: info.name,
    gender: info.gender,
    sub: info.sub,
    note: info.note,
    card: info.card,
    defaultVersion: VOICE_VERSIONS[key][0].label,
    versions: VOICE_VERSIONS[key].map((v) => ({ ...v })),
  }));
}

// Versions for one speaker (or every speaker when no key is given).
export function listVersions(voice) {
  if (voice) {
    if (!VOICE_VERSIONS[voice]) throw new Error(`Unknown voice "${voice}". Choose one of: ${Object.keys(VOICES).join(', ')}`);
    return VOICE_VERSIONS[voice].map((v) => ({ ...v }));
  }
  return Object.fromEntries(Object.entries(VOICE_VERSIONS).map(([k, v]) => [k, v.map((x) => ({ ...x }))]));
}

// Browser helper: save PCM or a WAV ArrayBuffer as a downloaded .wav file.
export function downloadWav(wavOrAudio, options = {}) {
  if (typeof document === 'undefined') throw new Error('downloadWav() only works in a browser. In Node use writeFileSync(path, Buffer.from(wav)).');
  const { filename = 'kecil-tts.wav', sampleRate = SAMPLE_RATE } = options;
  const buffer = wavOrAudio instanceof ArrayBuffer ? wavOrAudio : encodeWav(wavOrAudio, sampleRate);
  const url = URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

// One-shot synthesis. Returns float32 PCM plus a ready-to-use WAV ArrayBuffer.
export async function speak(text, options = {}) {
  const { load, synth, effects } = splitOptions(options);
  const tts = await loadTTS(load);
  const result = await tts.speak(text, synth);
  const audio = effects ? applyEffects(result.audio, { sampleRate: result.sampleRate, effects }) : result.audio;
  return { audio, sampleRate: result.sampleRate, wav: encodeWav(audio, result.sampleRate) };
}

// Incremental synthesis: yields one Float32Array per piece as soon as it is ready.
// Effects are stateful, so use speak()/speakPCM() when applying them, or collect
// the chunks and call applyEffects() on the result yourself.
export async function* stream(text, options = {}) {
  const { load, synth } = splitOptions(options);
  const tts = await loadTTS(load);
  yield* tts.stream(text, synth);
}

// Collect a stream into a single Float32Array (useful when you want PCM without WAV).
export async function speakPCM(text, options = {}) {
  const chunks = [];
  for await (const chunk of stream(text, options)) chunks.push(chunk);
  const audio = concatFloat32(chunks);
  return {
    audio: options.effects ? applyEffects(audio, { sampleRate: SAMPLE_RATE, effects: options.effects }) : audio,
    sampleRate: SAMPLE_RATE,
  };
}
