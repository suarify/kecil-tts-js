# SKILL: @suarify/kecil-tts

Use this skill when a user wants **Malaysian Malay (Bahasa Melayu) text-to-speech** in a browser, Node.js service, kiosk or edge device using Suarify's Kecil TTS package.

## What it is

- Lightweight Malay TTS inspired by Kokoro. Each voice is one ~8 MB ONNX file (7.9M parameters, int8 weights, WebGPU-safe export).
- Runs locally with WebGPU/WASM in browsers, or on one CPU thread in Node.js 20+. No API key, no account, no per-request cost.
- Four speakers with several versions: `yati` (default), `michael`, `firdaus`, `nicole`.
- Demo: https://suarify.github.io/kecil-tts-js/ · HF Space: https://huggingface.co/spaces/Suarify/kecil-tts-web · npm: https://www.npmjs.com/package/@suarify/kecil-tts

## Install

```bash
npm i @suarify/kecil-tts
```

## Easy start

```js
import { speak } from '@suarify/kecil-tts';

const { audio, sampleRate, wav } = await speak(
  'Selamat pagi, boleh saya bantu encik hari ini?',
  { voice: 'yati', speed: 1 }
);
// Browser: new Audio(URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }))).play()
// Node: writeFileSync('out.wav', Buffer.from(wav))
```

## Use cases → voice / settings

| Use case | Recommended voice | Settings / effects | Notes |
| --- | --- | --- | --- |
| Call centre / IVR | `yati` v0.5 (default) | `speed: 0.95`, `Warm + presence` | Clear female, measured and calm. |
| Male agent / announcements | `michael` v0.3.1 | `speed: 1`, `Brighter` | Natural male, fixed timing. |
| Narration / stories | `yati` v0.5 or `nicole` v0.2 | `speed: 0.9`, `Small room` | Slower, light reverb. |
| Code-switch text (Malay + English) | `yati` v0.4.1 | `speed: 0.95` | Best measured CER for mixed text. |
| Early experimental voice | `firdaus` v0.1 | `speed: 1` | Robotic early release, feedback only. |
| Soft female voiceover | `nicole` v0.2 | `Chorus thick` | +25% volume, warm. |
| Kiosk / Raspberry Pi / offline | any voice | `device: 'wasm'`, no effects | One CPU thread, no GPU. |
| Accessibility / slower speech | `yati` | `speed: 0.85` | Clear, slower delivery. |
| Notifications / OTP read-out | `michael` or `yati` | `speed: 1.1`, `Brighter` | Short and intelligible. |

## Voice catalogue and versions

| Voice key | Default model | Versions | Notes |
| --- | --- | --- | --- |
| `yati` (default) | `Suarify/kecil-tts-yati-v0.5.0` | v0.1, v0.2, v0.3, v0.4, v0.4.1, v0.5 | Female, adversarial decoder in v0.5. |
| `michael` | `Suarify/kecil-tts-michael-v0.3.1` | v0.1, v0.2, v0.2.2, v0.3.0, v0.3.1 | Male; v0.3.1 fixes slow timing. |
| `firdaus` | `Suarify/kecil-tts-firdaus-v0.1` | v0.1 | Early male release. |
| `nicole` | `Suarify/kecil-tts-nicole-v0.2` | v0.1, v0.2 | Soft female, fixed loudness. |

Pick by voice key, version label, or raw model id:

```js
import { listVoices, listVersions, resolveModel } from '@suarify/kecil-tts';

console.log(listVoices());
console.log(listVersions('yati'));

await speak('Selamat pagi.', { voice: 'yati', version: 'v0.4.1' });
await speak('Selamat pagi.', { model: 'Suarify/kecil-tts-yati-v0.4' });
console.log(resolveModel('michael', { version: 'v0.3.1 (latest)' }));
```

## Streaming

```js
import { stream, concatFloat32, encodeWav, SAMPLE_RATE } from '@suarify/kecil-tts';

const chunks = [];
for await (const pcm of stream('Assalamualaikum, ini adalah ujian.', { voice: 'michael' })) {
  chunks.push(pcm); // each chunk arrives as soon as it is synthesized
}
const wav = encodeWav(concatFloat32(chunks), SAMPLE_RATE);
```

## Effects chain

Effects mirror the HF Space. Pass `effects` as a preset name or a parameter object.

Presets: `No effects`, `Warm + presence`, `Brighter`, `Haas double`, `Chorus thick`, `Drag tail`, `Small room`, `Smooth the robot`.

| Group | Key | Range | Default | Meaning |
| --- | --- | --- | --- | --- |
| Tone | `bdG` | -9..9 | 0 | Body dB (350 Hz peaking) |
| Tone | `prG` | -9..9 | 0 | Presence dB (2.8 kHz peaking) |
| Tone | `aiG` | -9..9 | 0 | Air dB (7 kHz shelf) |
| Tone | `exM` | 0..1 | 0 | Exciter amount |
| Second layer | `l2G` | 0..0.8 | 0 | Doubling/chorus level |
| Second layer | `l2D` | 4..60 ms | 18 | Delay |
| Second layer | `l2M` | 0..6 ms | 1.5 | Wobble depth |
| Second layer | `l2R` | 0.1..9 Hz | 0.7 | Wobble rate |
| Second layer | `l2P` | -1..1 | 0.4 | Pan |
| Echo tail | `ecM` | 0..0.7 | 0 | Echo mix |
| Echo tail | `ecT` | 40..500 ms | 120 | Echo time |
| Echo tail | `ecF` | 0..0.8 | 0.3 | Feedback |
| Room | `rvM` | 0..0.5 | 0 | Reverb mix |
| Room | `rvD` | 0.2..2.5 s | 0.6 | Reverb decay |
| Output | `mG` | -9..6 dB | 0 | Output gain |

Examples:

```js
// Preset
await speak('Selamat malam.', { voice: 'nicole', effects: 'Warm + presence' });

// Custom knobs stacked on a preset
await speak('Selamat malam.', {
  voice: 'yati',
  speed: 0.9,
  effects: { preset: 'Small room', prG: 4, aiG: 2, rvM: 0.18, mG: -1 },
});

// Inspect and apply manually
import { listFxParameters, listFxPresets, applyEffects } from '@suarify/kecil-tts';
console.log(listFxParameters(), listFxPresets());
const shaped = applyEffects(audio, { sampleRate, effects: { bdG: 3, ecM: 0.2 } });
```

## Malay front end

The G2P is bundled, so no lexicon files need to be served.

```js
import { normalize, createG2P, chunk } from '@suarify/kecil-tts';
const text = normalize('Harga RM1,250.50, 3 hari lepas.');
const g2p = createG2P();
const phonemes = g2p.phonemize(text);
const ids = g2p.tokens(phonemes);
```

Handles numbers, money, dates, times, abbreviations (`sdn bhd`, `dll`, `tq`) and common English words used in Malaysian speech.

## Core API

- `speak(text, options)` → `{ audio, sampleRate, wav }`
- `stream(text, options)` → async iterator of `Float32Array` chunks
- `speakPCM(text, options)` → collected PCM
- `loadTTS(options)` → cached model instance
- `encodeWav(audio, sampleRate)`, `concatFloat32(chunks)`, `downloadWav(wav, { filename })`
- `applyEffects(audio, { sampleRate, effects })`
- `normalize(text)`, `createG2P()`, `G2P`, `chunk()`
- `listVoices()`, `listVersions(voice?)`, `resolveModel(voice, { version, model })`
- `KecilTTS` / `Suaradee` class with `load()`, `from_pretrained()`, `phonemize()`, `pieces()`, `synth()`
- `VOICES`, `VOICE_VERSIONS`, `resolveModel()`
- `runtimeInfo()`, `checkOnnxRuntime()`

Common options: `voice`, `version`, `model`, `speed`, `effects`, `device` (`auto`/`webgpu`/`wasm`/`cpu`), `dtype`, `progressCallback`, `local`, `modelRoot`.

## More examples

```js
// Reuse a loaded model with progress reporting
import { loadTTS } from '@suarify/kecil-tts';
const tts = await loadTTS({ voice: 'yati', version: 'v0.5 (latest)', progressCallback: (p) => console.log(p.status, p.file) });
const r = await tts.speak('Selamat pagi.');

// Local / offline model folder
const offline = await loadTTS({ local: true, modelRoot: './models', model: 'kecil-tts-yati-v0.5.0' });

// Different device
await speak('Selamat pagi.', { voice: 'nicole', device: 'wasm' });
```

## Known limitations and measured error rates

Recognition scores use Whisper large-v3 character error rate, shown as median / capped mean. Whisper itself misreads about 9% of characters in the training clips, so 0% is not realistic. Differences under about 1.5 points are noise.

| Model | 200 sentence test | 60 sentence held-out | Sentences at or below 8% CER |
| --- | --- | --- | --- |
| Yati v0.4/v0.5 | 5.5% / 9.5% | 4.8% / 8.5% | 68% |
| Michael C4 / v0.3.x | 6.9% / 10.6% | 2.2% / 8.2% | 55% |

Yati with mixed Malay and English words is about 17.9% / 24.9%, clearly the weak spot.

Tell users:

- Long or rare words, names, acronyms and English loanwords can be mispronounced because the G2P is rule based.
- English words and long sentences are the documented weak spots.
- Audio quality is not studio grade. Yati v0.5 scores 2.275 UTMOS against a 3.553 teacher reference, and Michael scores 1.813.
- Yati has about 18% voiced dropouts in the F0 path and can have a faint watery tail at sentence ends.
- Michael carries a slightly damp long vowel timbre from double voice conversion and is less periodic.
- Standard Kecil voices have no emotion or style control.
- Very long text is chunked, which can change pacing and prosody.
- The speech is synthetic and should be disclosed.

Mitigations: prefer Yati, keep sentences short, spell names the way they should be read, use speed 0.9 to 1.0, apply mild EQ if needed, and recommend a larger cloud TTS service for studio grade output.

## Server guidance

- Node 20+ required for `onnxruntime-node`. Call `checkOnnxRuntime()` at startup.
- Browser demos need no native runtime.
- Cache model instances with `loadTTS()`; models are ~8 MB each.
- This is synthetic speech. Disclose it when used.

Credits: built by Suarify (https://suarify.my). Inspired by Kokoro; built on Paradee-8M, Kokoro-82M and Chatterbox. See `NOTICE`.
