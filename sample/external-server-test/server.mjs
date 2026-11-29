// Standalone server-side consumer test.
// Every import comes from the installed npm package, not from this repository.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SAMPLE_RATE,
  DEFAULT_MODEL,
  DEFAULT_VOICE,
  VOICES,
  VOICE_VERSIONS,
  listVoices,
  listVersions,
  resolveModel,
  loadTTS,
  speak,
  stream,
  speakPCM,
  KecilTTS,
  Suaradee,
  normalize,
  createG2P,
  G2P,
  chunk,
  encodeWav,
  concatFloat32,
  downloadWav,
  applyEffects,
  FX_DEFAULTS,
  FX_PRESETS,
  listFxParameters,
  listFxPresets,
  runtimeInfo,
  checkOnnxRuntime,
} from '@suarify/kecil-tts';

const here = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT ?? 3200);
const runtime = await checkOnnxRuntime();

const json = (res, status, data) => {
  res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
  res.end(JSON.stringify(data, null, 2));
};

async function body(req) {
  const parts = [];
  for await (const part of req) parts.push(part);
  return JSON.parse(Buffer.concat(parts).toString('utf8') || '{}');
}

function syntheticAudio(seconds = 1) {
  const out = new Float32Array(Math.round(seconds * SAMPLE_RATE));
  for (let i = 0; i < out.length; i++) out[i] = Math.sin(i / 12) * 0.35;
  return out;
}

function stats(audio) {
  let min = Infinity, max = -Infinity, sum = 0;
  for (const x of audio) {
    if (x < min) min = x;
    if (x > max) max = x;
    sum += x * x;
  }
  return { samples: audio.length, min, max, rms: Math.sqrt(sum / audio.length) };
}

async function check(name, fn) {
  try { return `✓ ${name}: ${await fn()}`; }
  catch (e) { return `✗ ${name}: ${e.message}`; }
}

async function runAll() {
  const results = [];
  results.push(await check('DEFAULT_VOICE / DEFAULT_MODEL', () => `${DEFAULT_VOICE}, ${DEFAULT_MODEL}`));
  results.push(await check('VOICES / VOICE_VERSIONS', () => `${Object.keys(VOICES).length} speakers, ${Object.values(VOICE_VERSIONS).reduce((n, v) => n + v.length, 0)} versions`));
  results.push(await check('listVoices / listVersions', () => `${listVoices().length} speakers, ${listVersions('yati').length} Yati versions`));
  results.push(await check('resolveModel', () => resolveModel('michael', { version: 'v0.3.1 (latest)' })));
  results.push(await check('normalize / createG2P / G2P / chunk', () => {
    const text = normalize('Harga RM12.50, 3 hari lepas.');
    const g2p = createG2P();
    if (!(g2p instanceof G2P)) throw new Error('G2P instance check failed');
    const ph = g2p.phonemize(text);
    return `${ph.slice(0, 28)}…, chunks=${chunk(ph, 10).length}`;
  }));
  results.push(await check('encodeWav / concatFloat32', () => {
    const a = concatFloat32([new Float32Array(100), new Float32Array(50)]);
    return `${a.length} samples → ${encodeWav(a, SAMPLE_RATE).byteLength} WAV bytes`;
  }));
  results.push(await check('listFxParameters / listFxPresets / FX_DEFAULTS', () => `${listFxParameters().length} groups, ${Object.keys(listFxPresets()).length} presets, ${Object.keys(FX_DEFAULTS).length} knobs`));
  results.push(await check('applyEffects', () => stats(applyEffects(syntheticAudio(), { effects: 'Warm + presence' })).rms.toFixed(4)));
  results.push(await check('downloadWav guard (Node)', () => {
    try { downloadWav(new ArrayBuffer(8)); return 'unexpectedly succeeded'; }
    catch (e) { return e.message.includes('browser') ? 'correctly rejected with browser-only message' : e.message; }
  }));
  results.push(await check('runtimeInfo / checkOnnxRuntime', () => `nativeOnnx=${runtime.ok}`));

  if (!runtime.ok) {
    results.push(`↷ model checks SKIPPED: ${runtime.error}`);
    return results;
  }
  results.push(await check('loadTTS', async () => (await loadTTS({ voice: 'yati' })).device));
  results.push(await check('KecilTTS / Suaradee alias', async () => {
    if (Suaradee !== KecilTTS) throw new Error('alias mismatch');
    const tts = await KecilTTS.load({ model: DEFAULT_MODEL });
    return stats((await tts.speak('Selamat malam.')).audio).samples;
  }));
  results.push(await check('speak', async () => stats((await speak('Selamat pagi.', { voice: 'yati' })).audio).samples));
  results.push(await check('speakPCM', async () => stats((await speakPCM('Selamat pagi.', { voice: 'yati' })).audio).samples));
  results.push(await check('stream', async () => {
    let chunks = 0;
    for await (const _ of stream('Selamat pagi.', { voice: 'yati' })) chunks++;
    return `${chunks} chunks`;
  }));
  results.push(await check('speak with effects', async () => stats((await speak('Selamat malam.', { voice: 'yati', effects: { preset: 'Small room' } })).audio).samples));
  return results;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/' || url.pathname === '/index.html') {
      const html = await readFile(path.join(here, 'index.html'));
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end(html);
    }
    if (url.pathname === '/health') return json(res, 200, { ok: runtime.ok, runtime });
    if (url.pathname === '/voices') {
      return json(res, 200, {
        speakers: listVoices(),
        versions: listVersions(),
        resolved: {
          default: resolveModel(),
          yati041: resolveModel('yati', { version: 'v0.4.1' }),
          raw: resolveModel(undefined, { model: 'Suarify/kecil-tts-yati-v0.4' }),
        },
      });
    }
    if (url.pathname === '/effects') {
      return json(res, 200, { parameters: listFxParameters(), presets: listFxPresets(), defaults: FX_DEFAULTS });
    }
    if (url.pathname === '/g2p' && req.method === 'POST') {
      const b = await body(req);
      const text = normalize(b.text ?? 'Selamat pagi.');
      const g2p = createG2P();
      const phonemes = g2p.phonemize(text);
      return json(res, 200, { text, phonemes, ids: g2p.tokens(phonemes), chunks: chunk(phonemes, 400) });
    }
    if (url.pathname === '/wav' && req.method === 'POST') {
      const audio = syntheticAudio();
      const shaped = applyEffects(audio, { effects: 'Warm + presence' });
      return json(res, 200, { dry: stats(audio), shaped: stats(shaped), wavBytes: encodeWav(shaped, SAMPLE_RATE).byteLength });
    }
    if (url.pathname === '/test-all' && req.method === 'POST') {
      return json(res, 200, { results: await runAll() });
    }
    if (url.pathname === '/speak' && req.method === 'POST') {
      const b = await body(req);
      if (!runtime.ok) return json(res, 503, { error: runtime.error, suggestion: runtime.suggestion });
      if (typeof b.text !== 'string' || !b.text.trim()) return json(res, 400, { error: 'text is required' });
      const { wav, sampleRate, audio } = await speak(b.text, {
        voice: b.voice ?? DEFAULT_VOICE,
        version: b.version,
        speed: b.speed ?? 1,
        effects: b.effects,
      });
      res.writeHead(200, {
        'content-type': 'audio/wav',
        'content-length': wav.byteLength,
        'x-sample-rate': String(sampleRate),
        'x-duration-ms': String(Math.round(audio.length / sampleRate * 1000)),
        'access-control-allow-origin': '*',
      });
      return res.end(Buffer.from(wav));
    }
    return json(res, 404, { error: 'Not found' });
  } catch (e) {
    console.error(e);
    if (!res.headersSent) json(res, 500, { error: e.message });
    else res.end();
  }
});

server.listen(port, () => {
  console.log(`External server test: http://localhost:${port}`);
  console.log(`ONNX runtime: ${runtime.ok ? 'available' : 'unavailable — model endpoints will return 503'}`);
});
