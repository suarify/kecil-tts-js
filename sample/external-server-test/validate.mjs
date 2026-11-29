import { SAMPLE_RATE, encodeWav, applyEffects } from '@suarify/kecil-tts';

const base = 'http://localhost:3200';
const get = async (p) => (await fetch(base + p)).text();
const post = async (p, body) => {
  const r = await fetch(base + p, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  return { status: r.status, text: await r.text() };
};

console.log('=== GET /health ===');
console.log(await get('/health'));

console.log('\n=== POST /test-all ===');
console.log((await post('/test-all')).text);

console.log('\n=== POST /g2p ===');
console.log((await post('/g2p', { text: 'Harga RM12.50, 3 hari lepas.' })).text);

console.log('\n=== POST /wav ===');
console.log((await post('/wav')).text);

console.log('\n=== POST /speak ===');
const speakResult = await post('/speak', { text: 'Selamat pagi', voice: 'yati' });
console.log('status:', speakResult.status);
console.log(speakResult.text);

// ---- Frequency validation ----
// Known 440 Hz sine at the package sample rate, before/after effects.
const freq = 440;
const seconds = 1;
const sine = new Float32Array(SAMPLE_RATE * seconds);
for (let i = 0; i < sine.length; i++) sine[i] = Math.sin(2 * Math.PI * freq * i / SAMPLE_RATE) * 0.4;
const shaped = applyEffects(sine, { effects: 'Warm + presence' });

// Dominant frequency by zero crossings (robust enough for a pure tone).
function dominantFrequency(x) {
  let crossings = 0;
  for (let i = 1; i < x.length; i++) {
    if ((x[i - 1] <= 0 && x[i] > 0) || (x[i - 1] > 0 && x[i] <= 0)) crossings++;
  }
  return crossings / 2 / (x.length / SAMPLE_RATE);
}
function peakBin(x) {
  let best = 0, bestMag = -1;
  for (let k = 1; k < 1000; k++) {
    let re = 0, im = 0;
    const w = 2 * Math.PI * k / x.length;
    for (let n = 0; n < x.length; n++) { re += x[n] * Math.cos(w * n); im += x[n] * Math.sin(w * n); }
    const mag = re * re + im * im;
    if (mag > bestMag) { bestMag = mag; best = k; }
  }
  return best * SAMPLE_RATE / x.length;
}

const wav = encodeWav(sine, SAMPLE_RATE);
const view = new DataView(wav);
console.log('\n=== Frequency validation ===');
console.log('SAMPLE_RATE constant:', SAMPLE_RATE, 'Hz');
console.log('WAV header sample rate:', view.getUint32(24, true), 'Hz');
console.log('WAV header byte rate:', view.getUint32(28, true), 'bytes/s');
console.log('WAV data bytes:', view.getUint32(40, true), 'expected:', sine.length * 2);
console.log('input tone:', freq, 'Hz');
console.log('dominant freq (dry, zero-crossing):', dominantFrequency(sine).toFixed(2), 'Hz');
console.log('dominant freq (dry, DFT peak):', peakBin(sine).toFixed(2), 'Hz');
console.log('dominant freq (effects applied):', dominantFrequency(shaped).toFixed(2), 'Hz');
console.log('audio duration:', (sine.length / SAMPLE_RATE).toFixed(3), 's');
