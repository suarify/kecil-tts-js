(() => {
  "use strict";

  const RKEY = "kecil-enhance-ratings-v1";
  const DEFAULT_B = "dfn3_flashsr";

  const $ = (sel) => document.querySelector(sel);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  const state = {
    data: null,
    textId: null,
    variants: [],
    raw: null,
    A: null,
    B: null,
    side: "A",
    playing: false,
    blind: false,
    raf: 0,
    rating: 0,
  };

  let ratings = {};
  try { ratings = JSON.parse(localStorage.getItem(RKEY) || "{}"); } catch { ratings = {}; }
  const saveRatings = () => localStorage.setItem(RKEY, JSON.stringify(ratings));

  function ratingList(textId, variantId) {
    return (ratings[textId] && ratings[textId][variantId]) || [];
  }
  function avg(arr) {
    return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
  }

  const fmtTime = (t) => {
    if (!isFinite(t)) t = 0;
    const m = Math.floor(t / 60);
    const s = t - m * 60;
    return `${m}:${s.toFixed(1).padStart(4, "0")}`;
  };
  const fmtDb = (v) => `${v > 0 ? "+" : ""}${v.toFixed(1)}`;
  const fmtHz = (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz`);
  const signed = (v, digits = 1) => `${v > 0 ? "+" : ""}${v.toFixed(digits)}`;

  /* ---------------- audio ---------------- */

  function makeAudio(variant) {
    const a = new Audio(encodeURI(variant.file));
    a.preload = "metadata";
    a.variant = variant;
    return a;
  }

  function current() {
    return state.side === "A" ? state.A : state.B;
  }

  function stopAll() {
    [state.A, state.B].forEach((x) => x && x.pause());
    state.playing = false;
    cancelAnimationFrame(state.raf);
    paintPlay();
  }

  function paintPlay() {
    const btn = $("#playBtn");
    btn.textContent = state.playing ? "❚❚" : "▶";
    btn.setAttribute("aria-label", state.playing ? "Pause" : "Play");
    paintProgress();
  }

  function paintProgress() {
    const a = current();
    if (!a) return;
    const dur = a.duration || 0;
    const t = a.currentTime || 0;
    $("#cur").textContent = fmtTime(t);
    $("#dur").textContent = fmtTime(dur);
    const p = dur ? Math.min(1000, Math.round((t / dur) * 1000)) : 0;
    const scrub = $("#scrub");
    if (document.activeElement !== scrub) scrub.value = String(p);
    scrub.style.setProperty("--p", `${(p / 10).toFixed(2)}%`);
    cancelAnimationFrame(state.raf);
    if (state.playing) state.raf = requestAnimationFrame(paintProgress);
  }

  let cardAudio = { pause() {} };

  function stopCardAudio() {
    cardAudio.pause();
    document.querySelectorAll(".mini-play").forEach((b) => { b.textContent = "▶ play"; });
    document.querySelectorAll(".card").forEach((c) => c.classList.remove("playing"));
  }

  function play() {
    const a = current();
    if (!a) return;
    stopCardAudio();
    const other = state.side === "A" ? state.B : state.A;
    other.pause();
    a.play().then(() => {
      state.playing = true;
      paintPlay();
    }).catch(() => {
      state.playing = false;
      paintPlay();
    });
  }

  function pause() {
    current().pause();
    state.playing = false;
    paintPlay();
  }

  function togglePlay() {
    if (!state.playing) play();
    else pause();
  }

  function switchSide(side, { keepPlaying = true } = {}) {
    if (side === state.side) return;
    const from = current();
    const to = side === "A" ? state.A : state.B;
    if (!from || !to) return;
    const t = from.currentTime;
    const wasPlaying = state.playing && !from.paused;
    from.pause();
    to.currentTime = Math.min(t, (to.duration || t));
    if (wasPlaying && keepPlaying) {
      to.play().then(() => {
        state.playing = true;
        paintPlay();
      }).catch(() => {
        state.playing = false;
        paintPlay();
      });
    } else {
      state.playing = false;
      paintPlay();
    }
    state.side = side;
    paintSides();
  }

  function paintSides() {
    $("#sideA").classList.toggle("active", state.side === "A");
    $("#sideB").classList.toggle("active", state.side === "B");
    paintNow();
  }

  function visibleBName() {
    if (!state.B) return "—";
    return state.blind ? "hidden" : state.B.variant.label;
  }

  function paintNow() {
    const v = current() && current().variant;
    if (!v) return;
    const sideName = state.side;
    const label = state.side === "B" ? visibleBName() : v.label;
    $("#now").innerHTML = `${sideName} · <b>${label}</b> · ${v.sr / 1000} kHz`;
    $("#bName").textContent = visibleBName();
    const a = current();
    $("#dur").textContent = fmtTime(a.duration || v.duration);
  }

  /* ---------------- A/B setup ---------------- */

  function setB(variant) {
    if (state.B) state.B.pause();
    state.B = makeAudio(variant);
    state.B.addEventListener("timeupdate", () => { if (state.side === "B") paintProgress(); });
    state.B.addEventListener("ended", () => {
      if (state.side === "B") { state.playing = false; paintPlay(); }
    });
    state.B.addEventListener("loadedmetadata", paintNow);
    if (state.side === "B") paintNow();
  }

  function resetBlind() {
    state.blind = false;
    $("#selB").disabled = false;
    $("#blindBtn").hidden = false;
    $("#revealBtn").hidden = true;
    $("#cardSection").hidden = false;
  }

  function loadText(textId) {
    stopAll();
    resetBlind();
    state.textId = textId;
    const text = state.data.texts.find((t) => t.id === textId);
    state.variants = text.variants;
    state.raw = text.variants.find((v) => v.id === "raw");

    const bId = $("#selB").value || DEFAULT_B;
    const bVariant = text.variants.find((v) => v.id === bId) ||
      text.variants.find((v) => v.id === DEFAULT_B) ||
      text.variants.find((v) => v.id !== "raw");

    state.A = makeAudio(state.raw);
    state.B = null;
    setB(bVariant);
    state.side = "A";
    state.playing = false;
    state.rating = 0;

    state.A.addEventListener("timeupdate", () => { if (state.side === "A") paintProgress(); });
    state.A.addEventListener("ended", () => {
      if (state.side === "A") { state.playing = false; paintPlay(); }
    });
    state.A.addEventListener("loadedmetadata", paintNow);

    document.querySelectorAll("#textTabs button").forEach((b) => {
      b.classList.toggle("on", b.dataset.text === textId);
    });
    paintSides();
    paintPlay();
    paintStars();
    paintRatingAvg();
    renderCards();
    renderRatings();
  }

  function buildTabs() {
    const tabs = $("#textTabs");
    tabs.innerHTML = "";
    for (const t of state.data.texts) {
      const b = el("button", "", t.id[0].toUpperCase() + t.id.slice(1));
      b.dataset.text = t.id;
      b.title = t.text;
      b.addEventListener("click", () => loadText(t.id));
      tabs.append(b);
    }
  }

  function buildSelect() {
    const sel = $("#selB");
    sel.innerHTML = "";
    for (const v of state.data.texts[0].variants) {
      if (v.id === "raw") continue;
      const o = el("option", "", `${v.label} — ${v.note}`);
      o.value = v.id;
      sel.append(o);
    }
    sel.value = DEFAULT_B;
    sel.addEventListener("change", () => {
      const v = state.variants.find((x) => x.id === sel.value);
      if (!v) return;
      stopAll();
      setB(v);
      state.side = "A";
      paintSides();
      paintStars();
      paintRatingAvg();
      state.rating = 0;
    });
  }

  /* ---------------- blind ---------------- */

  function blindPick() {
    const candidates = state.variants.filter((v) => v.id !== "raw");
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    stopAll();
    setB(pick);
    state.blind = true;
    state.side = "A";
    $("#selB").disabled = true;
    $("#blindBtn").hidden = true;
    $("#revealBtn").hidden = false;
    $("#cardSection").hidden = true;
    paintSides();
    state.rating = 0;
    paintStars();
    paintRatingAvg();
  }

  function reveal() {
    state.blind = false;
    $("#selB").disabled = false;
    $("#blindBtn").hidden = false;
    $("#revealBtn").hidden = true;
    $("#cardSection").hidden = false;
    $("#selB").value = state.B.variant.id;
    paintSides();
  }

  /* ---------------- rating ---------------- */

  function paintStars() {
    document.querySelectorAll("#stars button").forEach((b) => {
      b.classList.toggle("on", Number(b.dataset.v) <= state.rating);
    });
  }

  function paintRatingAvg() {
    if (!state.B) return;
    const list = ratingList(state.textId, state.B.variant.id);
    const a = avg(list);
    $("#ratingAvg").textContent = a == null
      ? "no ratings yet"
      : `avg ${a.toFixed(1)} / 5 · ${list.length} rating${list.length === 1 ? "" : "s"}`;
  }

  function rate(value) {
    if (!state.B) return;
    state.rating = value;
    const v = state.B.variant.id;
    ratings[state.textId] = ratings[state.textId] || {};
    ratings[state.textId][v] = ratings[state.textId][v] || [];
    ratings[state.textId][v].push(value);
    saveRatings();
    paintStars();
    paintRatingAvg();
    renderRatings();
  }

  function renderRatings() {
    const table = $("#ratingTable");
    table.innerHTML = "";
    const texts = state.data.texts;
    const variants = state.data.texts[0].variants;

    const thead = el("thead");
    const hr = el("tr");
    hr.append(el("th", "", "Variant"));
    for (const t of texts) hr.append(el("th", "", t.id[0].toUpperCase() + t.id.slice(1)));
    hr.append(el("th", "", "Overall"));
    thead.append(hr);
    table.append(thead);

    const tbody = el("tbody");
    for (const v of variants) {
      const tr = el("tr");
      tr.append(el("td", "", v.label));
      const all = [];
      for (const t of texts) {
        const list = ratingList(t.id, v.id);
        all.push(...list);
        tr.append(el("td", "num", list.length ? avg(list).toFixed(1) : "—"));
      }
      const a = avg(all);
      tr.append(el("td", "num", a == null ? "—" : `${a.toFixed(1)} · ${all.length}`));
      tbody.append(tr);
    }
    table.append(tbody);
  }

  /* ---------------- cards ---------------- */

  function chip(label, value, deltaClass) {
    const c = el("span", "chip");
    c.append(el("span", "", label));
    const b = el("b", deltaClass || "", value);
    c.append(b);
    return c;
  }

  function renderCards() {
    const wrap = $("#cards");
    wrap.innerHTML = "";
    const raw = state.raw;

    for (const v of state.variants) {
      const card = el("article", "card" + (v.id === "raw" ? " raw" : ""));
      card.dataset.variant = v.id;

      const head = el("div", "card-head");
      const titles = el("div");
      titles.append(el("div", "card-title", v.label));
      titles.append(el("div", "card-note", v.note));
      head.append(titles);
      head.append(el("span", "badge", v.kind));
      card.append(head);

      const img = el("img", "spectro");
      img.src = v.spectro;
      img.alt = `Spectrogram of ${v.label}`;
      img.loading = "lazy";
      card.append(img);

      const body = el("div", "card-body");
      const meta = el("div", "meta-row");
      meta.append(el("span", "", `${v.sr / 1000} kHz`));
      meta.append(el("span", "dot", "·"));
      meta.append(el("span", "", `${v.duration.toFixed(2)} s`));
      meta.append(el("span", "dot", "·"));
      meta.append(el("span", "", `${v.rmsDb.toFixed(1)} dBFS rms`));
      body.append(meta);

      const chips = el("div", "chips");
      const centroidDelta = ((v.centroidHz - raw.centroidHz) / raw.centroidHz) * 100;
      chips.append(chip("centroid", v.id === "raw" ? fmtHz(v.centroidHz) : `${signed(centroidDelta, 0)}%`));
      chips.append(chip("HF >6k", v.id === "raw" ? `${fmtDb(v.hf6Db)} dB` : `${signed(v.hf6Db - raw.hf6Db)} dB`));
      chips.append(chip("HNR", v.id === "raw" ? `${fmtDb(v.hnrDb)} dB` : `${signed(v.hnrDb - raw.hnrDb)} dB`));
      chips.append(chip("F0 SD", v.id === "raw" ? `${v.f0StdSemitones.toFixed(2)} st` : `${signed(v.f0StdSemitones - raw.f0StdSemitones, 2)} st`));
      chips.append(chip("F0 med", fmtHz(v.f0MedianHz)));
      chips.append(chip("flatness", v.flatness.toFixed(4)));
      body.append(chips);

      if (v.id !== "raw") {
        const d = v.hf6Db - raw.hf6Db;
        chips.children[1].lastChild.className = d > 0 ? "up" : "down";
      }

      const actions = el("div", "card-actions");
      const play = el("button", "mini-play", "▶ play");
      const audio = new Audio(encodeURI(v.file));
      audio.preload = "none";
      play.addEventListener("click", () => {
        if (audio.paused) {
          document.querySelectorAll(".mini-play").forEach((b) => {
            if (b !== play) b.textContent = "▶ play";
          });
          document.querySelectorAll(".card").forEach((c) => c.classList.remove("playing"));
          cardAudio.pause();
          cardAudio = audio;
          card.classList.add("playing");
          play.textContent = "❚❚ pause";
          audio.play().catch(() => {});
        } else {
          audio.pause();
          play.textContent = "▶ play";
          card.classList.remove("playing");
        }
      });
      audio.addEventListener("ended", () => {
        play.textContent = "▶ play";
        card.classList.remove("playing");
      });
      actions.append(play);
      const dl = el("a", "dl", "download wav");
      dl.href = encodeURI(v.file);
      dl.download = `${state.textId}-${v.id}.wav`;
      actions.append(dl);
      body.append(actions);

      card.append(body);
      wrap.append(card);
    }
  }

  /* ---------------- wiring ---------------- */

  function wire() {
    $("#playBtn").addEventListener("click", togglePlay);
    $("#sideA").addEventListener("click", () => switchSide("A"));
    $("#sideB").addEventListener("click", () => switchSide("B"));
    $("#blindBtn").addEventListener("click", blindPick);
    $("#revealBtn").addEventListener("click", reveal);
    document.querySelectorAll("#stars button").forEach((b) => {
      b.addEventListener("click", () => rate(Number(b.dataset.v)));
    });

    $("#scrub").addEventListener("input", (e) => {
      const a = current();
      if (!a) return;
      const dur = a.duration || 0;
      a.currentTime = (Number(e.target.value) / 1000) * dur;
      paintProgress();
    });

    window.addEventListener("keydown", (e) => {
      if (e.code !== "Space") return;
      const tag = (document.activeElement && document.activeElement.tagName) || "";
      if (["INPUT", "SELECT", "TEXTAREA"].includes(tag)) return;
      e.preventDefault();
      switchSide(state.side === "A" ? "B" : "A");
    });
  }

  async function init() {
    wire();
    const res = await fetch("stats.json", { cache: "no-store" });
    state.data = await res.json();
    buildTabs();
    buildSelect();
    loadText(state.data.texts[0].id);
  }

  init().catch((err) => {
    document.querySelector("main").innerHTML =
      `<pre style="color:#ff8a8a">Could not load stats.json\n${err}</pre>`;
  });
})();
