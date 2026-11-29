// Lightweight checks that need neither a model download nor a GPU.
import assert from 'assert';
import { createG2P, normalize, G2P } from '../src/g2p/index.js';
import { encodeWav, concatFloat32 } from '../src/wav.js';
import { applyEffects, FX_PRESETS, listFxParameters, listFxPresets } from '../src/effects.js';

const g2p = createG2P();
assert.ok(g2p instanceof G2P);

assert.equal(normalize('RM12.50'), 'dua belas ringgit lima puluh sen');
const phonemes = g2p.phonemize('Selamat pagi');
assert.ok(phonemes.length > 0, 'phonemize should produce phonemes');
const ids = g2p.tokens(phonemes);
assert.equal(ids[0], 0);
assert.equal(ids[ids.length - 1], 0);
assert.ok(ids.every((x) => Number.isInteger(x) && x >= 0 && x < 178));

const wav = encodeWav(new Float32Array(100), 24000);
const view = new DataView(wav);
const tag = (o) => String.fromCharCode(view.getUint8(o), view.getUint8(o + 1), view.getUint8(o + 2), view.getUint8(o + 3));
assert.equal(tag(0), 'RIFF');
assert.equal(tag(8), 'WAVE');
assert.equal(tag(36), 'data');
assert.equal(view.getUint32(24, true), 24000);
assert.equal(wav.byteLength, 44 + 100 * 2);

const joined = concatFloat32([new Float32Array([1, 2]), new Float32Array([3])]);
assert.deepEqual(Array.from(joined), [1, 2, 3]);

const src = new Float32Array(2400);
for (let i = 0; i < src.length; i++) src[i] = Math.sin(i / 8) * 0.5;
const processed = applyEffects(src, { effects: 'Warm + presence' });
assert.equal(processed.length, src.length);
assert.ok(processed.every((x) => Number.isFinite(x) && Math.abs(x) <= 1.001));
assert.ok(listFxParameters().length >= 5);
assert.ok(Object.keys(listFxPresets()).length === Object.keys(FX_PRESETS).length);

console.log('smoke tests passed');
