# @suarify/kecil-tts

<a href="https://suarify.github.io/kecil-tts-js/">
  <img src="https://raw.githubusercontent.com/suarify/kecil-tts-js/main/sample/client-side-testing/kecil-logo.png" alt="Kecil TTS mascot — the Suarify chick" width="160" />
</a>

[![npm version](https://img.shields.io/npm/v/@suarify/kecil-tts)](https://www.npmjs.com/package/@suarify/kecil-tts)
[![license](https://img.shields.io/npm/l/@suarify/kecil-tts)](LICENSE)

**Links:** [npm](https://www.npmjs.com/package/@suarify/kecil-tts) · [Hugging Face Space](https://huggingface.co/spaces/Suarify/kecil-tts-web) · [GitHub Pages demo](https://suarify.github.io/kecil-tts-js/) · [SKILL.md](https://github.com/suarify/kecil-tts-js/blob/main/SKILL.md)

Malay text to speech for browsers and Node.js. Each voice is one small ONNX file, about 8 MB, so pages load fast and synthesis runs on the device. No API key, no account, no per request cost.

## Why Kecil TTS

- Small and fast. An 8 MB voice model loads in a browser tab and starts speaking quickly on a normal laptop.
- Private by design. Synthesis runs locally with WebGPU or WASM, so typed text and audio do not leave the device.
- No GPU needed. One CPU thread is enough for kiosks, edge devices and older laptops.
- Malay, properly localized. Normalization and G2P are built in, including everyday Malaysian English words.
- Five speakers with versions. Yati, Michael, Firdaus, Nicole and Sean, each with several releases.

Good fits include IVR and call centre prompts, voice bots, kiosks, offline helpers, accessible reading, e-learning and Node.js services that need speech without a cloud dependency.

## Try it

[![Kecil TTS live demo](https://raw.githubusercontent.com/suarify/kecil-tts-js/main/docs/screenshot.jpg)](https://suarify.github.io/kecil-tts-js/)

Open the [live demo](https://suarify.github.io/kecil-tts-js/) or the [Hugging Face Space](https://huggingface.co/spaces/Suarify/kecil-tts-web) to type Malay text and listen in the browser.

### Sample audio

All five speakers saying the same greeting, **"Assalamualaikum, selamat pagi."** Each clip is the raw output of that voice's default model at 24 kHz mono, with no effects applied. Click a voice to listen or download the WAV.

| Voice | Sample |
| --- | --- |
| **Yati** (default, female) | [▶ Listen — 2.4 s](https://raw.githubusercontent.com/suarify/kecil-tts-js/main/docs/audio/assalamualaikum-selamat-pagi-yati.wav) |
| **Michael** (male) | [▶ Listen — 2.2 s](https://raw.githubusercontent.com/suarify/kecil-tts-js/main/docs/audio/assalamualaikum-selamat-pagi-michael.wav) |
| **Firdaus** (male) | [▶ Listen — 2.1 s](https://raw.githubusercontent.com/suarify/kecil-tts-js/main/docs/audio/assalamualaikum-selamat-pagi-firdaus.wav) |
| **Nicole** (female) | [▶ Listen — 2.5 s](https://raw.githubusercontent.com/suarify/kecil-tts-js/main/docs/audio/assalamualaikum-selamat-pagi-nicole.wav) |
| **Sean** (male) | [▶ Listen — 2.3 s](https://raw.githubusercontent.com/suarify/kecil-tts-js/main/docs/audio/assalamualaikum-selamat-pagi-sean.wav) |

To try different text, speeds and effects, use the [voice picker in the live demo](https://suarify.github.io/kecil-tts-js/). The clips can be regenerated with [`scripts/make-audio-samples.py`](scripts/make-audio-samples.py).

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
| `sean` | `Suarify/kecil-tts-sean-v0.1` | v0.1 |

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
- [`docs/audio`](docs/audio) four WAV samples of all voices saying "Assalamualaikum, selamat pagi."

## Server-side ONNX

Node inference uses the native `onnxruntime-node` binding, Node 20+. Call `checkOnnxRuntime()` at startup. Browsers use WASM or WebGPU and need no native runtime.

## Technical specifications

Numbers below come from the published model cards. They are measured on the released ONNX weights, not on a different training checkpoint.

| Spec | Value |
| --- | --- |
| Inference parameters | 7.9 M per voice |
| ONNX file | 8.47 MB, int8 weights, 0 float64 ops, WebGPU patched |
| Output | 24 kHz mono |
| CPU speed | about 19x to 21x real time on one ONNX Runtime thread, measured on Michael v0.3.x |
| Runtime | WebGPU or WASM in the browser, ONNX Runtime in Node.js |
| Voices | 5 speakers across 15 released versions |
| Cost | one file, fully offline, no server or API cost |

### Naturalness by voice

UTMOS22-strong at 16 kHz on a fixed 80 sentence set, 40 general, 20 code switch and 20 numbers. Shown as mean / 10th percentile. Higher is better.

| Model | UTMOS mean | UTMOS p10 |
| --- | ---: | ---: |
| Chatterbox teacher clips (ceiling) | 3.553 | 3.162 |
| Yati v0.5 | 2.275 | 1.793 |
| Yati v0.4.1 | 2.158 | 1.738 |
| Nicole v0.2 | 1.939 | 1.514 |
| Firdaus v0.1 | 1.843 | 1.465 |
| Michael v0.3.1 | 1.813 | 1.445 |

```mermaid
xychart-beta
    title "UTMOS22-strong mean (higher is better, 80-sentence set)"
    x-axis ["Teacher", "Yati v0.5", "Yati v0.4.1", "Nicole v0.2", "Firdaus v0.1", "Michael v0.3.1"]
    y-axis "UTMOS mean" 0 --> 4
    bar [3.553, 2.275, 2.158, 1.939, 1.843, 1.813]
```

```mermaid
xychart-beta
    title "Share of test sentences at or below 8% CER (higher is better)"
    x-axis ["Yati v0.4", "Michael C4", "Michael v0.2"]
    y-axis "Share (%)" 0 --> 100
    bar [68, 55, 49]
```

Read the two families of numbers separately. UTMOS predicts how a voice sounds, while CER tells whether the words arrive. Yati v0.5 is the clearest and most natural of the set, but its gain over v0.4.1 is only +0.12 UTMOS and was not clearly perceptible in a blind loudness matched test. The teacher ceiling is about 1.28 UTMOS above it. Nicole v0.2 fixes loudness rather than naturalness, and Firdaus v0.1 is published at the owner request despite a robotic sound. No published CER exists for Nicole or Firdaus. Recognition CER is in the limitations section below.

### Signal path

Malay text is normalized and converted to phonemes by the bundled G2P. The ONNX model predicts timing and acoustics, then a neural decoder renders a 24 kHz waveform. Michael uses 128 harmonics, breath noise between partials, a 22 ms consonant hangover and a mild air shelf. The same weights run in a browser tab or on one CPU thread.

## How it compares to other small TTS models

Small open TTS models are plentiful, but published Malay voices are rare. Most tiny systems are English only. The multilingual ones usually cover Bahasa Indonesia, which is related to Bahasa Melayu but not interchangeable, and their G2P and training data target different vowels and rhythm.

| System | Inference parameters | Download size | Languages | Bahasa Melayu | License |
| --- | ---: | --- | --- | --- | --- |
| sanoTTS heart-nano | 0.294 M | 337 KB int8 | 16 | No | GPL-3.0 project, MIT runtime |
| sanoTTS amy | 1.46 M | 2.8 MB fp16 | 16 | No | GPL-3.0 project, MIT runtime |
| TinyTTS | 1.62 M | 3.4 MB fp16 | English only | No | Apache-2.0 |
| Kucing TTS | 3.65 M | 8.06 MB int8 | Bahasa Melayu | Yes | Apache-2.0 |
| Inflect Nano v1 | 4.63 M | about 18 MB ONNX | English only | No | Apache-2.0 |
| Kitten TTS 2 pico | 7.2 M | 8 MB int8 | 8 | No | Apache-2.0 |
| Kecil TTS | 7.9 M | 8.47 MB int8 | Bahasa Melayu | Yes | CC BY 4.0 |
| Kitten TTS nano 0.8 | 15 M | 25 MB int8 | English only | No | Apache-2.0 |
| Piper | about 63 M | about 60 MB per voice | many locales | No | engine GPL-3.0, voices vary |
| Kokoro 82M | 82 M | about 330 MB fp32 | 8 | No | Apache-2.0 |

Figures come from each project's own README or model card. We did not rerun their benchmarks. Parameter counts are inference-time totals where published.

```mermaid
xychart-beta
    title "Inference parameters under 10 M (millions)"
    x-axis ["sano nano", "sano amy", "TinyTTS", "Kucing", "Inflect", "Kitten pico", "Kecil"]
    y-axis "Parameters (M)" 0 --> 10
    bar [0.294, 1.46, 1.62, 3.65, 4.632, 7.2, 7.9]
```

Piper and Kokoro are off this chart at about 63 M and 82 M. They are far larger and still have no Malay voice.

What this means in practice:

- None of the systems above ships a Bahasa Melayu voice. sanoTTS lists Indonesian (Bahasa) among its 16 languages, not Malay. Kitten TTS 2 pico and nano cover eight languages, none of them Malay. Kokoro v1.0 has eight languages, also no Malay. Piper has Indonesian voices but no Malay in its official voice list. A [sherpa-onnx feature request from January 2026](https://github.com/k2-fsa/sherpa-onnx/issues/3028) explicitly lists Malay as missing.
- An Indonesian model is not a drop-in replacement. Malay vowels, word stress and daily English loanwords differ, and the G2P is trained for the other language.
- Do not rank quality numbers across projects. sanoTTS reports SCOREQ 4.13 and UTMOS 4.10 on its own 24 English sentences, while Kecil Yati reports 2.275 UTMOS on 80 Malay sentences. Different languages, sets and harnesses.
- If Malay on a plain CPU or in a browser is the requirement, Kecil TTS is among very few options that ship it as a finished npm API.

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
