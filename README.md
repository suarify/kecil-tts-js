# @suarify/kecil-tts

<img src="https://raw.githubusercontent.com/suarify/kecil-tts-js/main/sample/client-side-testing/kecil-logo.png" alt="Kecil TTS chick logo" width="160" />

[![npm version](https://img.shields.io/npm/v/@suarify/kecil-tts)](https://www.npmjs.com/package/@suarify/kecil-tts)
[![license](https://img.shields.io/npm/l/@suarify/kecil-tts)](LICENSE)

**Links:** [npm](https://www.npmjs.com/package/@suarify/kecil-tts) · [Hugging Face Space](https://huggingface.co/spaces/Suarify/kecil-tts-web) · [GitHub Pages demo](https://suarify.github.io/kecil-tts-js/) · [SKILL.md](https://github.com/suarify/kecil-tts-js/blob/main/SKILL.md)

Malay text to speech for browsers and Node.js. Each voice is one small ONNX file, about 8 MB, so pages load fast and synthesis runs on the device. No API key, no account, no per request cost.

## Why Kecil TTS

- Small and fast. An 8 MB voice model loads in a browser tab and starts speaking quickly on a normal laptop.
- Private by design. Synthesis runs locally with WebGPU or WASM, so typed text and audio do not leave the device.
- No GPU needed. One CPU thread is enough for kiosks, edge devices and older laptops.
- Malay, properly localized. Normalization and G2P are built in, including everyday Malaysian English words.
- Four speakers with versions. Yati, Michael, Firdaus and Nicole, each with several releases.

Good fits include IVR and call centre prompts, voice bots, kiosks, offline helpers, accessible reading, e-learning and Node.js services that need speech without a cloud dependency.

## Try it

[![Kecil TTS live demo](https://raw.githubusercontent.com/suarify/kecil-tts-js/main/docs/screenshot.jpg)](https://suarify.github.io/kecil-tts-js/)

Open the [live demo](https://suarify.github.io/kecil-tts-js/) or the [Hugging Face Space](https://huggingface.co/spaces/Suarify/kecil-tts-web) to type Malay text and listen in the browser.

## Get started

```bash
npm i @suarify/kecil-tts
```

```js
import { speak } from '@suarify/kecil-tts';

const { wav, sampleRate } = await speak(
  'Selamat pagi, boleh saya bantu encik hari ini?',
  { voice: 'yati', speed: 1 }
);

// Browser
new Audio(URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }))).play();
// Node.js
// import { writeFileSync } from 'node:fs';
// writeFileSync('out.wav', Buffer.from(wav));
```

### Streaming

```js
import { stream, concatFloat32, encodeWav, SAMPLE_RATE } from '@suarify/kecil-tts';

const chunks = [];
for await (const pcm of stream('Assalamualaikum, ini adalah ujian.', { voice: 'michael' })) {
  chunks.push(pcm);
}
const wav = encodeWav(concatFloat32(chunks), SAMPLE_RATE);
```

### Pick a version

```js
await speak('Selamat pagi.', { voice: 'yati', version: 'v0.4.1' });
await speak('Selamat pagi.', { model: 'Suarify/kecil-tts-yati-v0.4' });
```

For a full agent guide with use cases, voice tables, effect knobs and many examples, read [SKILL.md](https://github.com/suarify/kecil-tts-js/blob/main/SKILL.md).

## Voices

| Voice key | Default model | Versions |
| --- | --- | --- |
| `yati` (default) | `Suarify/kecil-tts-yati-v0.5.0` | v0.1, v0.2, v0.3, v0.4, v0.4.1, v0.5 |
| `michael` | `Suarify/kecil-tts-michael-v0.3.1` | v0.1, v0.2, v0.2.2, v0.3.0, v0.3.1 |
| `firdaus` | `Suarify/kecil-tts-firdaus-v0.1` | v0.1 |
| `nicole` | `Suarify/kecil-tts-nicole-v0.2` | v0.1, v0.2 |

```js
import { listVoices, listVersions, resolveModel } from '@suarify/kecil-tts';
console.log(listVoices());
console.log(listVersions('yati'));
console.log(resolveModel('michael', { version: 'v0.3.1 (latest)' }));
```

## Effects

Effects mirror the Hugging Face Space. Presets: `No effects`, `Warm + presence`, `Brighter`, `Haas double`, `Chorus thick`, `Drag tail`, `Small room`, `Smooth the robot`.

```js
const { wav } = await speak('Selamat malam.', {
  voice: 'nicole',
  speed: 0.9,
  effects: { preset: 'Small room', prG: 4, rvM: 0.18 },
});
```

Knobs include `bdG`, `prG`, `aiG`, `exM`, `l2G`, `l2D`, `l2M`, `l2R`, `l2P`, `ecM`, `ecT`, `ecF`, `rvM`, `rvD`, `mG`. See [SKILL.md](https://github.com/suarify/kecil-tts-js/blob/main/SKILL.md) for ranges and defaults.

## Malay front end

Normalization and G2P are bundled. No lexicon files to serve.

```js
import { normalize, createG2P } from '@suarify/kecil-tts';
const text = normalize('Harga RM1,250.50, 3 hari lepas.');
const g2p = createG2P();
const ids = g2p.tokens(g2p.phonemize(text));
```

## API

- `speak`, `stream`, `speakPCM`, `loadTTS`
- `KecilTTS` / `Suaradee`, `from_pretrained`
- `encodeWav`, `concatFloat32`, `downloadWav`
- `applyEffects`, `listFxParameters`, `listFxPresets`, `FX_DEFAULTS`
- `normalize`, `createG2P`, `G2P`, `chunk`
- `listVoices`, `listVersions`, `resolveModel`
- `VOICES`, `VOICE_VERSIONS`
- `runtimeInfo`, `checkOnnxRuntime`

Common options include `voice`, `version`, `model`, `speed`, `effects`, `device`, `dtype`, `progressCallback`.

## Testing samples

- [`sample/client-side-testing`](sample/client-side-testing) browser demo.
- [`sample/external-consumer-test`](sample/external-consumer-test) standalone npm frontend test.
- [`sample/external-server-test`](sample/external-server-test) standalone npm server test.

## Server-side ONNX

Node inference uses the native `onnxruntime-node` binding, Node 20+. Call `checkOnnxRuntime()` at startup. Browsers use WASM or WebGPU and need no native runtime.

## Known limitations and measured error rates

Recognition scores use Whisper large-v3 character error rate, shown as median / capped mean. Whisper itself misreads about 9% of characters in the training clips, so 0% is not realistic. Differences under about 1.5 points are noise.

| Model | 200 sentence test | 60 sentence held-out | Sentences at or below 8% CER |
| --- | --- | --- | --- |
| Yati v0.4/v0.5 | 5.5% / 9.5% | 4.8% / 8.5% | 68% |
| Michael C4 / v0.3.x | 6.9% / 10.6% | 2.2% / 8.2% | 55% |

Yati with mixed Malay and English words is about 17.9% / 24.9%, clearly the weak spot.

Caveats users should know:

- Long or rare words, names, acronyms and English loanwords can be mispronounced because the G2P is rule based.
- English words and long sentences are the documented weak spots.
- Audio quality is not studio grade. Yati v0.5 scores 2.275 UTMOS against a 3.553 teacher reference, and Michael scores 1.813.
- Yati has about 18% voiced dropouts in the F0 path and can have a faint watery tail at sentence ends.
- Michael carries a slightly damp long vowel timbre from double voice conversion and is less periodic.
- Standard Kecil voices have no emotion or style control.
- Very long text is chunked, which can change pacing and prosody.
- Synthetic speech should be disclosed to listeners.

Mitigations: prefer Yati, keep sentences short, spell names the way they should be read, use speed 0.9 to 1.0, apply mild EQ if needed, and use a larger cloud TTS service for studio grade output.

## Motivation and inspiration

I could not find a lightweight Malay TTS that was small enough, easy to use from JavaScript, and able to run on a plain CPU without a GPU or paid API. Kecil TTS fills that gap with compact voices that work in a browser tab or on one CPU thread.

Built by [Suarify](https://suarify.my). See [NOTICE](NOTICE) for credits.
