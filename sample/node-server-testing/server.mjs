// Sample Node server using @suarify/kecil-tts (this repo's source).
// Node 20+:  node sample/node-server-testing/server.mjs
// Then open http://localhost:3100
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  speak,
  listVoices,
  listFxParameters,
  listFxPresets,
  FX_DEFAULTS,
  resolveModel,
  checkOnnxRuntime,
} from '../../src/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT ?? 3100);

// Fail early with an actionable message if the native ONNX runtime is missing.
const runtime = await checkOnnxRuntime();
if (!runtime.ok) console.warn(`ONNX runtime unavailable: ${runtime.error}\n${runtime.suggestion}`);

const sendJson = (res, status, data) => {
  res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
  res.end(JSON.stringify(data));
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');

  try {
    if (url.pathname === '/health') return sendJson(res, 200, { ok: runtime.ok, runtime });

    if (url.pathname === '/voices') {
      return sendJson(res, 200, { voices: listVoices() });
    }

    if (url.pathname === '/effects') {
      return sendJson(res, 200, {
        parameters: listFxParameters(),
        presets: listFxPresets(),
        defaults: FX_DEFAULTS,
      });
    }

    if (url.pathname === '/speak' && req.method === 'POST') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      if (typeof body.text !== 'string' || !body.text.trim()) {
        return sendJson(res, 400, { error: 'text is required' });
      }
      if (!runtime.ok) {
        return sendJson(res, 503, { error: runtime.error, suggestion: runtime.suggestion });
      }

      const model = resolveModel(body.voice, { version: body.version, model: body.model });
      const t0 = Date.now();
      const { wav, sampleRate, audio } = await speak(body.text, {
        voice: body.voice || 'yati',
        version: body.version,
        model: body.model,
        speed: body.speed ?? 1,
        effects: body.effects,
      });

      res.writeHead(200, {
        'content-type': 'audio/wav',
        'content-length': wav.byteLength,
        'x-sample-rate': String(sampleRate),
        'x-duration-ms': String(Math.round(audio.length / sampleRate * 1000)),
        'x-render-ms': String(Date.now() - t0),
        'x-model': model,
        'access-control-allow-origin': '*',
      });
      return res.end(Buffer.from(wav));
    }

    // Static assets for the test page.
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.resolve(here, rel);
    if (!file.startsWith(here)) return sendJson(res, 403, { error: 'forbidden' });
    const buf = await readFile(file);
    const type = file.endsWith('.html') ? 'text/html' : file.endsWith('.png') ? 'image/png' : 'application/octet-stream';
    res.writeHead(200, { 'content-type': type });
    res.end(buf);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) sendJson(res, 500, { error: err.message });
    else res.end();
  }
});

server.listen(port, () => {
  console.log(`Kecil-TTS sample server: http://localhost:${port}`);
  console.log('Endpoints: GET /voices, GET /effects, POST /speak');
});
