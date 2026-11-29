// Standalone consumer: every import below comes from the installed npm package,
// never from this repository's source.
import {
  SAMPLE_RATE,
  DEFAULT_MODEL,
  VOICES,
  VOICE_VERSIONS,
  DEFAULT_VOICE,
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
  FX_PARAMETERS,
  FX_DEFAULTS,
  FX_PRESETS,
  listFxParameters,
  listFxPresets,
  runtimeInfo,
  checkOnnxRuntime,
} from '@suarify/kecil-tts';

const $ = (id) => document.getElementById(id);
const log = (msg) => {
  $('log').textContent += `\n${msg}`;
  $('log').scrollTop = $('log').scrollHeight;
};

document.getElementById('app').innerHTML = `
  <div class="wrap">
    <header class="hero">
      <img src="/kecil-logo.png" alt="Kecil logo" />
      <div>
        <p class="eyebrow">installed from npm · no local source</p>
        <h1>External consumer test</h1>
        <p class="sub">A fresh frontend using <code>@suarify/kecil-tts</code> and testing every exported feature.</p>
      </div>
    </header>

    <section class="card">
      <h2>1 · Catalogue — voices &amp; versions</h2>
      <p class="note">From <code>listVoices()</code>. There are <b id="voiceCount"></b> speakers.</p>
      <div id="catalogue"></div>
      <div class="actions">
        <button id="btnVersions">listVersions('yati')</button>
        <button id="btnResolve">resolveModel('michael', 'v0.3.1')</button>
      </div>
    </section>

    <section class="card">
      <h2>2 · Render</h2>
      <label>Text<textarea id="text">Selamat pagi, boleh saya bantu encik hari ini? Harganya RM12.50 ya.</textarea></label>
      <div class="row">
        <label>Speaker<select id="voice"></select></label>
        <label>Version<select id="version"></select></label>
        <label>Speed: <span id="speedValue">1.0</span><input id="speed" type="range" min="0.5" max="2" step="0.1" value="1" /></label>
      </div>
      <div class="actions">
        <button id="btnSpeak" class="primary">speak()</button>
        <button id="btnStream">stream()</button>
        <button id="btnPcm">speakPCM()</button>
        <button id="btnDownload">downloadWav()</button>
        <button id="btnAll">Run all checks</button>
      </div>
      <audio id="player" controls></audio>
    </section>

    <section class="card">
      <h2>3 · Effects widget</h2>
      <p class="note">Every parameter from <code>listFxParameters()</code>, with presets from <code>listFxPresets()</code>. The generated code below follows your choices.</p>
      <label>Preset<select id="preset"><option value="">Custom</option><option value="No effects">No effects</option></select></label>
      <div id="fx" class="fx-grid"></div>
      <h3>Generated code</h3>
      <pre id="codePreview"></pre>
    </section>

    <section class="card">
      <h2>Log</h2>
      <pre id="log">Ready.</pre>
    </section>
  </div>
`;

// ---- Catalogue ----
const speakers = listVoices();
$('voiceCount').textContent = speakers.length;
const table = document.createElement('table');
table.className = 'catalogue';
for (const v of speakers) {
  const tr = document.createElement('tr');
  const name = document.createElement('td');
  name.innerHTML = `<b>${v.name}</b><br><span class="muted">${v.sub}</span>`;
  const versions = document.createElement('td');
  for (const ver of v.versions) {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.textContent = ver.label;
    chip.title = ver.id;
    versions.appendChild(chip);
  }
  tr.append(name, versions);
  table.appendChild(tr);
}
$('catalogue').appendChild(table);

for (const v of speakers) {
  const o = document.createElement('option');
  o.value = v.key;
  o.textContent = `${v.name} — ${v.sub}`;
  $('voice').appendChild(o);
}
$('voice').value = DEFAULT_VOICE;
function fillVersions() {
  $('version').innerHTML = '';
  for (const v of listVersions($('voice').value)) {
    const o = document.createElement('option');
    o.value = v.id;
    o.textContent = v.label;
    $('version').appendChild(o);
  }
}
$('voice').addEventListener('change', fillVersions);
fillVersions();

// ---- Effects widget ----
const fxParams = listFxParameters();
const presets = listFxPresets();
const inputs = {};
const defaults = { ...FX_DEFAULTS };
for (const name of Object.keys(FX_PRESETS)) {
  if (name === 'No effects') continue;
  const o = document.createElement('option');
  o.value = name;
  o.textContent = name;
  $('preset').appendChild(o);
}
for (const group of fxParams) {
  const fs = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = group.group;
  fs.appendChild(legend);
  for (const p of group.params) {
    const row = document.createElement('div');
    row.className = 'fx-row';
    const lbl = document.createElement('div');
    lbl.className = 'fx-row-label';
    const value = document.createElement('span');
    value.textContent = p.default;
    lbl.append(document.createTextNode(p.label), value);
    const input = document.createElement('input');
    input.type = 'range';
    input.min = p.min;
    input.max = p.max;
    input.step = p.step;
    input.value = p.default;
    input.addEventListener('input', () => {
      value.textContent = input.value;
      $('preset').value = '';
      updatePreview();
    });
    inputs[p.key] = { input, value };
    row.append(lbl, input);
    fs.appendChild(row);
  }
  $('fx').appendChild(fs);
}
$('preset').addEventListener('change', () => {
  const values = presets[$('preset').value] || {};
  for (const group of fxParams) for (const p of group.params) {
    const v = values[p.key] ?? p.default;
    inputs[p.key].input.value = v;
    inputs[p.key].value.textContent = v;
  }
  updatePreview();
});

function currentEffects() {
  const values = {};
  for (const p of fxParams.flatMap((g) => g.params)) values[p.key] = Number(inputs[p.key].input.value);
  if ($('preset').value === 'No effects') return 'No effects';
  return values;
}
function effectsLiteral() {
  if (currentEffects() === 'No effects') return "'No effects'";
  const preset = $('preset').value;
  const base = preset && presets[preset] ? presets[preset] : defaults;
  const lines = [];
  if (preset) lines.push(`  preset: '${preset}',`);
  for (const p of fxParams.flatMap((g) => g.params)) {
    const value = Number(inputs[p.key].input.value);
    if (value !== (base[p.key] ?? p.default)) lines.push(`  ${p.key}: ${value},`);
  }
  if (!lines.length) lines.push('  // defaults');
  return `{\n${lines.join('\n')}\n}`;
}
function updatePreview() {
  const literal = effectsLiteral();
  $('codePreview').textContent = `import { speak, applyEffects } from '@suarify/kecil-tts';

const { audio, sampleRate, wav } = await speak('Selamat malam.', {
  voice: '${$('voice').value}',
  speed: ${Number($('speed').value)},
  effects: ${literal},
});

const shaped = applyEffects(audio, { sampleRate, effects: ${literal} });`;
}
$('speed').addEventListener('input', () => {
  $('speedValue').textContent = $('speed').value;
  updatePreview();
});
$('voice').addEventListener('change', updatePreview);
updatePreview();

// ---- Helpers ----
const play = (audio, sampleRate = SAMPLE_RATE) => {
  $('player').src = URL.createObjectURL(new Blob([encodeWav(audio, sampleRate)], { type: 'audio/wav' }));
};
const baseOpts = () => ({
  voice: $('voice').value,
  version: $('version').value,
  speed: Number($('speed').value),
});
const text = () => $('text').value || 'Selamat pagi.';

$('btnVersions').addEventListener('click', () => {
  log(`listVersions('yati') → ${JSON.stringify(listVersions('yati'))}`);
});
$('btnResolve').addEventListener('click', () => {
  log(`resolveModel → ${resolveModel('michael', { version: 'v0.3.1 (latest)' })}`);
});

$('btnSpeak').addEventListener('click', async () => {
  try {
    const r = await speak(text(), { ...baseOpts(), effects: currentEffects() });
    play(r.audio, r.sampleRate);
    log(`speak(): ${r.audio.length} samples @ ${r.sampleRate} Hz, WAV ${r.wav.byteLength} bytes`);
  } catch (e) { log(`speak() ERROR: ${e.message}`); }
});

$('btnStream').addEventListener('click', async () => {
  try {
    const chunks = [];
    for await (const c of stream(text(), baseOpts())) chunks.push(c);
    const audio = concatFloat32(chunks);
    play(audio);
    log(`stream(): ${chunks.length} chunks, ${audio.length} samples`);
  } catch (e) { log(`stream() ERROR: ${e.message}`); }
});

$('btnPcm').addEventListener('click', async () => {
  try {
    const r = await speakPCM(text(), { ...baseOpts(), effects: currentEffects() });
    play(r.audio, r.sampleRate);
    log(`speakPCM(): ${r.audio.length} Float32 samples @ ${r.sampleRate} Hz`);
  } catch (e) { log(`speakPCM() ERROR: ${e.message}`); }
});

$('btnDownload').addEventListener('click', async () => {
  try {
    const r = await speak(text(), baseOpts());
    downloadWav(r.wav, { filename: 'external-consumer.wav' });
    log(`downloadWav(): saved external-consumer.wav (${r.wav.byteLength} bytes)`);
  } catch (e) { log(`downloadWav() ERROR: ${e.message}`); }
});

// ---- Comprehensive smoke test ----
async function runAll() {
  const results = [];
  const check = async (name, fn) => {
    try { results.push(`✓ ${name}: ${await fn()}`); }
    catch (e) { results.push(`✗ ${name}: ${e.message}`); }
  };
  log('Running all checks…');

  await check('DEFAULT_VOICE / DEFAULT_MODEL', () => `${DEFAULT_VOICE}, ${DEFAULT_MODEL}`);
  await check('VOICES / VOICE_VERSIONS', () => `${Object.keys(VOICES).length} speakers, ${Object.values(VOICE_VERSIONS).reduce((n, v) => n + v.length, 0)} versions`);
  await check('listVoices / listVersions', () => `${listVoices().length} speakers, ${listVersions('nicole').length} Nicole versions`);
  await check('resolveModel', () => resolveModel('yati', { version: 'v0.4.1' }));
  await check('normalize / createG2P / chunk', () => {
    const t = normalize('Harga RM12.50');
    const g = createG2P();
    if (!(g instanceof G2P)) throw new Error('G2P instance check failed');
    const ph = g.phonemize(t);
    return `${ph.slice(0, 30)}…, chunks=${chunk(ph, 10).length}`;
  });
  await check('encodeWav / concatFloat32', () => {
    const audio = concatFloat32([new Float32Array(100), new Float32Array(50)]);
    return `${audio.length} samples → ${encodeWav(audio).byteLength} WAV bytes`;
  });
  await check('listFxParameters / listFxPresets', () => `${fxParams.length} groups, ${Object.keys(presets).length} presets`);
  await check('applyEffects', async () => {
    const r = await speak('Selamat malam.', { ...baseOpts(), effects: currentEffects() });
    play(r.audio, r.sampleRate);
    return `${r.audio.length} shaped samples`;
  });
  await check('runtimeInfo / checkOnnxRuntime', async () => {
    const info = runtimeInfo();
    const rt = await checkOnnxRuntime();
    return `node=${info.node}, nativeOnnx=${rt.ok}`;
  });
  await check('loadTTS', async () => {
    const tts = await loadTTS(baseOpts());
    return `device=${tts.device}`;
  });
  await check('KecilTTS / Suaradee alias', async () => {
    const tts = await KecilTTS.load({ model: DEFAULT_MODEL });
    if (Suaradee !== KecilTTS) throw new Error('alias mismatch');
    const r = await tts.speak('Selamat malam.');
    return `${r.audio.length} samples`;
  });
  await check('speak', async () => {
    const r = await speak(text(), baseOpts());
    play(r.audio, r.sampleRate);
    return `${r.audio.length} samples`;
  });
  await check('speakPCM', async () => {
    const r = await speakPCM(text(), baseOpts());
    return `${r.audio.length} samples`;
  });
  await check('stream', async () => {
    const chunks = [];
    for await (const c of stream(text(), baseOpts())) chunks.push(c);
    return `${chunks.length} chunks`;
  });
  await check('downloadWav', async () => {
    const r = await speak(text(), baseOpts());
    downloadWav(r.wav, { filename: 'all-checks.wav' });
    return 'triggered';
  });

  log(`\nAll checks:\n${results.join('\n')}`);
}
$('btnAll').addEventListener('click', runAll);
