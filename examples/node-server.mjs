// Minimal Node.js server: POST { "text": "..." } -> audio/wav
// Run with Node 20+:  node examples/node-server.mjs
// Try it: curl -X POST http://localhost:3000/speak \
//   -H 'content-type: application/json' \
//   -d '{"text":"Selamat pagi, boleh saya bantu?"}' -o out.wav
import http from 'node:http';
import { speak, VOICES } from '../src/index.js';

const port = Number(process.env.PORT ?? 3000);

const server = http.createServer(async (req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, voices: Object.keys(VOICES) }));
  }
  if (req.url !== '/speak' || req.method !== 'POST') {
    res.writeHead(404);
    return res.end('Not found');
  }

  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    if (typeof body.text !== 'string' || !body.text.trim()) {
      res.writeHead(400, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ error: 'text is required' }));
    }

    const { wav, sampleRate } = await speak(body.text, {
      voice: body.voice ?? 'yati',
      speed: body.speed ?? 1,
    });
    res.writeHead(200, {
      'content-type': 'audio/wav',
      'content-length': wav.byteLength,
      'x-sample-rate': String(sampleRate),
      'access-control-allow-origin': '*',
    });
    res.end(Buffer.from(wav));
  } catch (err) {
    console.error(err);
    res.writeHead(500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: err.message }));
  }
});

server.listen(port, () => console.log(`Kecil-TTS server on http://localhost:${port}`));
