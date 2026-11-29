// Offline version of the Kecil-TTS web Space's effects chain.
// Pure JS (no Web Audio API), so the same settings work in browsers and Node.
// Parameters, ranges, defaults and presets mirror index.html in the Space.

const DEFAULT_SAMPLE_RATE = 24000;

export const FX_PARAMETERS = Object.freeze([
  { group: 'Tone', params: [
    { key: 'bdG', label: 'Body dB', min: -9, max: 9, step: 0.1, default: 0 },
    { key: 'prG', label: 'Presence dB', min: -9, max: 9, step: 0.1, default: 0 },
    { key: 'aiG', label: 'Air dB', min: -9, max: 9, step: 0.1, default: 0 },
    { key: 'exM', label: 'Exciter', min: 0, max: 1, step: 0.01, default: 0 },
  ] },
  { group: 'Second layer (doubling / chorus)', params: [
    { key: 'l2G', label: 'Level', min: 0, max: 0.8, step: 0.01, default: 0 },
    { key: 'l2D', label: 'Delay ms', min: 4, max: 60, step: 0.5, default: 18 },
    { key: 'l2M', label: 'Wobble ms', min: 0, max: 6, step: 0.05, default: 1.5 },
    { key: 'l2R', label: 'Wobble Hz', min: 0.1, max: 9, step: 0.05, default: 0.7 },
    { key: 'l2P', label: 'Pan', min: -1, max: 1, step: 0.01, default: 0.4 },
  ] },
  { group: 'Echo tail', params: [
    { key: 'ecM', label: 'Mix', min: 0, max: 0.7, step: 0.01, default: 0 },
    { key: 'ecT', label: 'Time ms', min: 40, max: 500, step: 1, default: 120 },
    { key: 'ecF', label: 'Feedback', min: 0, max: 0.8, step: 0.01, default: 0.3 },
  ] },
  { group: 'Room', params: [
    { key: 'rvM', label: 'Mix', min: 0, max: 0.5, step: 0.01, default: 0 },
    { key: 'rvD', label: 'Decay s', min: 0.2, max: 2.5, step: 0.05, default: 0.6 },
  ] },
  { group: 'Output', params: [
    { key: 'mG', label: 'Gain dB', min: -9, max: 6, step: 0.1, default: 0 },
  ] },
]);

export const FX_DEFAULTS = Object.freeze(Object.fromEntries(
  FX_PARAMETERS.flatMap((g) => g.params.map((p) => [p.key, p.default])),
));

export const FX_PRESETS = Object.freeze({
  'No effects': {},
  'Warm + presence': { bdG: 3, prG: 3, aiG: 2, mG: -1 },
  Brighter: { prG: 4, aiG: 5, exM: 0.35 },
  'Haas double': { l2G: 0.45, l2D: 18, l2M: 0.8, l2R: 0.6, l2P: 0.7 },
  'Chorus thick': { l2G: 0.5, l2D: 24, l2M: 3.5, l2R: 0.9, l2P: -0.5 },
  'Drag tail': { ecM: 0.35, ecT: 140, ecF: 0.45, l2G: 0.25, l2D: 35, l2M: 2, l2R: 0.4 },
  'Small room': { rvM: 0.22, rvD: 0.45 },
  'Smooth the robot (try)': {
    bdG: 2, prG: 2.5, aiG: 2, exM: 0.25,
    l2G: 0.35, l2D: 12, l2M: 2.2, l2R: 1.4, l2P: 0.5,
    rvM: 0.12, rvD: 0.35,
  },
});

export function listFxParameters() {
  return FX_PARAMETERS.map((g) => ({ group: g.group, params: g.params.map((p) => ({ ...p })) }));
}

export function listFxPresets() {
  return Object.fromEntries(Object.entries(FX_PRESETS).map(([k, v]) => [k, { ...v }]));
}

function resolveSettings(settings) {
  const out = { ...FX_DEFAULTS };
  if (typeof settings === 'string') {
    if (!(settings in FX_PRESETS)) throw new Error(`Unknown effects preset "${settings}". Choose one of: ${Object.keys(FX_PRESETS).join(', ')}`);
    Object.assign(out, FX_PRESETS[settings]);
  } else if (settings && typeof settings === 'object') {
    if (settings.preset) {
      if (!(settings.preset in FX_PRESETS)) throw new Error(`Unknown effects preset "${settings.preset}"`);
      Object.assign(out, FX_PRESETS[settings.preset]);
    }
    for (const [key, value] of Object.entries(settings)) {
      if (key === 'preset') continue;
      if (!(key in out)) throw new Error(`Unknown effects parameter "${key}"`);
      out[key] = Number(value);
    }
  }
  return out;
}

// RBJ biquad coefficients, normalized by a0.
function biquad(type, sr, freq, Q = 0.707, gainDb = 0) {
  const w0 = 2 * Math.PI * freq / sr;
  const c = Math.cos(w0);
  const s = Math.sin(w0);
  const alpha = s / (2 * Q);
  const A = Math.pow(10, gainDb / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'peaking') {
    b0 = 1 + alpha * A; b1 = -2 * c; b2 = 1 - alpha * A;
    a0 = 1 + alpha / A; a1 = -2 * c; a2 = 1 - alpha / A;
  } else if (type === 'highshelf') {
    const beta = 2 * Math.sqrt(A) * alpha;
    b0 = A * ((A + 1) + (A - 1) * c + beta);
    b1 = -2 * A * ((A - 1) + (A + 1) * c);
    b2 = A * ((A + 1) + (A - 1) * c - beta);
    a0 = (A + 1) - (A - 1) * c + beta;
    a1 = 2 * ((A - 1) - (A + 1) * c);
    a2 = (A + 1) - (A - 1) * c - beta;
  } else if (type === 'highpass') {
    b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2;
    a0 = 1 + alpha; a1 = -2 * c; a2 = 1 - alpha;
  } else { // lowpass
    b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2;
    a0 = 1 + alpha; a1 = -2 * c; a2 = 1 - alpha;
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

function filter(input, coeffs) {
  const [b0, b1, b2, a1, a2] = coeffs;
  const out = new Float32Array(input.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x = input[i];
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    out[i] = y;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
  }
  return out;
}

function modulatedDelay(input, sr, baseMs, wobbleMs, rateHz) {
  const n = input.length;
  const maxSec = 0.2;
  const len = Math.ceil(maxSec * sr) + 4;
  const buf = new Float32Array(len);
  const out = new Float32Array(n);
  let write = 0;
  let phase = 0;
  const step = 2 * Math.PI * Math.max(0.1, rateHz) / sr;
  for (let i = 0; i < n; i++) {
    const delaySec = Math.min(maxSec, Math.max(0.0005, baseMs / 1000 + (wobbleMs / 2000) * Math.sin(phase) + 0.0005));
    const d = delaySec * sr;
    const i0 = Math.floor(d);
    const frac = d - i0;
    const a = buf[(write - i0 + len) % len];
    const b = buf[(write - i0 - 1 + len) % len];
    out[i] = a + (b - a) * frac;
    buf[write] = input[i];
    write = (write + 1) % len;
    phase += step;
  }
  return out;
}

function echo(input, sr, mix, timeMs, feedback) {
  if (mix <= 0) return new Float32Array(input.length);
  const d = Math.max(1, Math.round(Math.min(0.5, timeMs / 1000) * sr));
  const buf = new Float32Array(d);
  const out = new Float32Array(input.length);
  const lp = 1 - Math.exp(-2 * Math.PI * 3500 / sr);
  let idx = 0, low = 0;
  const fb = Math.min(0.8, Math.max(0, feedback));
  for (let i = 0; i < input.length; i++) {
    const delayed = buf[idx];
    low += (delayed - low) * lp;
    buf[idx] = input[i] + low * fb;
    out[i] = delayed * mix;
    idx = (idx + 1) % d;
  }
  return out;
}

function reverb(input, sr, mix, decaySec) {
  if (mix <= 0) return new Float32Array(input.length);
  const combTimes = [0.0297, 0.0331, 0.0405, 0.0437];
  const allTimes = [0.005, 0.0017];
  const wet = new Float32Array(input.length);
  let scale = 0;
  for (const t of combTimes) {
    const len = Math.max(4, Math.round(t * sr));
    const buf = new Float32Array(len);
    const fb = Math.min(0.92, Math.pow(0.001, (len / sr) / Math.max(0.1, decaySec)));
    let idx = 0;
    for (let i = 0; i < input.length; i++) {
      const v = buf[idx];
      buf[idx] = input[i] + v * fb;
      wet[i] += v;
      idx = (idx + 1) % len;
    }
    scale += 1;
  }
  for (let i = 0; i < wet.length; i++) wet[i] /= scale;
  for (const t of allTimes) {
    const len = Math.max(2, Math.round(t * sr));
    const buf = new Float32Array(len);
    let idx = 0;
    for (let i = 0; i < wet.length; i++) {
      const v = buf[idx];
      buf[idx] = wet[i] + v * 0.5;
      wet[i] = -v + wet[i] * 0.5;
      idx = (idx + 1) % len;
    }
  }
  for (let i = 0; i < wet.length; i++) wet[i] *= mix;
  return wet;
}

// Apply the Space's effect settings to PCM audio. Returns a new Float32Array.
export function applyEffects(audio, options = {}) {
  const raw = options.effects ?? options.settings ?? options;
  if (raw === 'No effects' || (raw && typeof raw === 'object' && raw.preset === 'No effects')) {
    return Float32Array.from(audio);
  }
  const sampleRate = Number(options.sampleRate ?? DEFAULT_SAMPLE_RATE);
  const q = resolveSettings(raw);
  const n = audio.length;

  let tone = filter(audio, biquad('peaking', sampleRate, 350, 1, q.bdG));
  tone = filter(tone, biquad('peaking', sampleRate, 2800, 1, q.prG));
  tone = filter(tone, biquad('highshelf', sampleRate, 7000, 0.707, q.aiG));

  const mix = new Float32Array(tone);

  if (q.exM > 0) {
    const hp = filter(tone, biquad('highpass', sampleRate, 3500));
    const k = 1 + 0.4 * 40;
    const sh = new Float32Array(n);
    for (let i = 0; i < n; i++) sh[i] = Math.tanh(k * hp[i]) / Math.tanh(k);
    const sh2 = filter(sh, biquad('highpass', sampleRate, 3500));
    const amount = q.exM * 1.5;
    for (let i = 0; i < n; i++) mix[i] += sh2[i] * amount;
  }

  if (q.l2G > 0) {
    let layer = filter(tone, biquad('highpass', sampleRate, 300));
    layer = filter(layer, biquad('lowpass', sampleRate, 9000));
    layer = modulatedDelay(layer, sampleRate, q.l2D, q.l2M, q.l2R);
    for (let i = 0; i < n; i++) mix[i] += layer[i] * q.l2G;
  }

  if (q.ecM > 0) {
    const tail = echo(tone, sampleRate, q.ecM, q.ecT, q.ecF);
    for (let i = 0; i < n; i++) mix[i] += tail[i];
  }

  if (q.rvM > 0) {
    const room = reverb(mix, sampleRate, q.rvM, q.rvD);
    for (let i = 0; i < n; i++) mix[i] += room[i];
  }

  const gain = Math.pow(10, q.mG / 20);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = mix[i] * gain;
    out[i] = Math.tanh(x * 1.1) / Math.tanh(1.1); // simple limiter
  }
  return out;
}
