// Malay normalization + grapheme-to-phoneme front end.
// Ported from the Kecil-TTS web Space; lexicons are embedded so the package
// works in bundlers and on servers without serving any extra static files.
import { G2P } from './ms_g2p.js';
import { vocab, lexiconE, lexiconX, lexiconEn } from './data.js';

// Must match how the training rows were made (see model config.json).
export const G2P_OPTIONS = Object.freeze({ stress: false, r: 'r', diph: 'glide' });

export function createG2P(options = G2P_OPTIONS) {
  return new G2P({ vocab, lexE: lexiconE, lexX: lexiconX, lexEn: lexiconEn }, options);
}

export { G2P } from './ms_g2p.js';
export { normalize } from './ms_norm.js';
export { chunk, loadG2P } from './ms_g2p.js';
