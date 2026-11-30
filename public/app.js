/*
 * app.js - browser glue: microphone (Web Speech API), spoken replies, UI, demo mode.
 * All dialog decisions live in engine.js; this file only moves audio and pixels.
 */
(function () {
  'use strict';
  const { M, UI } = Messages;
  const $ = (id) => document.getElementById(id);
  const KEY = 'udhaar-vani-ledger-v1';
  const NO_SPEECH_MS = 6000;
  const MAX_FAILS = 3;

  // ---- storage (localStorage, with in-memory fallback) -----------------------
  let memory = [];
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return memory; } },
    set(list) { memory = list; try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* private mode */ } },
  };

  let lang = (localStorage.getItem('uv-lang') || 'hi');
  const engine = Engine.create({ store, lang });
  let aiEnabled = false;
  let recog = null, listening = false, speaking = false, fails = 0, noSpeechTimer = null, gotResult = false, demoRunning = false;

  // ---- UI helpers ----------------------------------------------------------------
  function setStatus(text) { $('status').textContent = text; }
  function setMic(state) { $('mic').className = 'mic' + (state ? ' ' + state : ''); }
  function showBanner(text) { const b = $('banner'); b.textContent = text; b.hidden = !text; }
  const MARKS = { ok: '✅', err: '❌', ask: '❓', info: 'ℹ️' };

  function showCard(c) {
    const el = $('card');
    if (!c) { el.hidden = true; return; }
    el.hidden = false;
    el.className = 'card ' + c.tone;
    $('cardMark').textContent = MARKS[c.tone] || '';
    $('cardTitle').textContent = c.title || '';
    $('cardLines').innerHTML = '';
    c.lines.forEach((l) => { const d = document.createElement('div'); d.textContent = l; $('cardLines').appendChild(d); });
  }

  function renderLedger() {
    const ul = $('ledger'); ul.innerHTML = '';
    const rows = engine.balances();
    if (!rows.length) { ul.innerHTML = '<li class="empty">No customers yet. Say your first udhaar.</li>'; }
    rows.forEach((r) => {
      const li = document.createElement('li');
      const n = document.createElement('span'); n.textContent = r.name;
      const a = document.createElement('span');
      a.className = 'amt ' + (r.balance > 0 ? 'owes' : 'clear');
      a.textContent = '₹' + r.balance.toLocaleString('en-IN');
      li.append(n, a); ul.appendChild(li);
    });
    const rc = $('recent'); rc.innerHTML = '';
    store.get().slice(-5).reverse().forEach((e) => {
      const li = document.createElement('li');
      li.textContent = `${e.type === 'credit' ? '+' : '−'} ₹${e.amount} · ${e.name} · ${new Date(e.ts).toLocaleTimeString()}`;
      rc.appendChild(li);
    });
  }

  function applyLang(l) {
    lang = l; engine.setLang(l); localStorage.setItem('uv-lang', l);
    document.querySelectorAll('.langs button').forEach((b) => b.classList.toggle('on', b.dataset.lang === l));
    $('retry').textContent = UI[l].retry;
    if (!listening && !speaking) setStatus(UI[l].tap);
  }

  // ---- speech out ----------------------------------------------------------------
  function speak(text) {
    return new Promise((resolve) => {
      if (!('speechSynthesis' in window)) return resolve();
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = M[lang].speech; u.rate = 0.95;
        const voices = window.speechSynthesis.getVoices();
        const v = voices.find((x) => x.lang === u.lang) || voices.find((x) => x.lang.startsWith(u.lang.slice(0, 2)));
        if (v) u.voice = v;
        speaking = true; setMic('speaking');
        const done = () => { speaking = false; setMic(listening ? 'listening' : ''); resolve(); };
        u.onend = done; u.onerror = done;
        setTimeout(done, Math.max(4000, text.length * 120)); // safety net if the browser never fires onend
        window.speechSynthesis.speak(u);
      } catch (e) { resolve(); }
    });
  }

  // ---- speech in -----------------------------------------------------------------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  function stopListening() { clearTimeout(noSpeechTimer); listening = false; try { if (recog) recog.stop(); } catch (e) { /* noop */ } setMic(''); }

  function startListening() {
    if (!SR) { showBanner(UI[lang].noMic); return; }
    if (listening) return;
    showBanner('');
    recog = new SR();
    recog.lang = M[lang].speech;
    recog.interimResults = true;
    recog.maxAlternatives = 1;
    recog.continuous = false;
    gotResult = false; listening = true;
    setMic('listening'); setStatus(UI[lang].listening); $('transcript').innerHTML = '<em>…</em>'; $('retry').hidden = true;

    recog.onresult = (ev) => {
      const r = ev.results[ev.results.length - 1];
      const text = r[0].transcript;
      $('transcript').textContent = text;
      if (r.isFinal) { gotResult = true; clearTimeout(noSpeechTimer); const conf = r[0].confidence || 1; stopListening(); process(text, conf); }
    };
    recog.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { showBanner('Microphone permission blocked. Allow the mic, or type below.'); stopListening(); return; }
      if (ev.error === 'no-speech' || ev.error === 'audio-capture' || ev.error === 'network') noSpeech();
    };
    recog.onend = () => { if (listening && !gotResult) noSpeech(); };
    clearTimeout(noSpeechTimer);
    noSpeechTimer = setTimeout(() => { if (listening && !gotResult) noSpeech(); }, NO_SPEECH_MS);
    try { recog.start(); } catch (e) { noSpeech(); }
  }

  // silence / noise: apologise by voice, offer a big retry button after 3 failures
  async function noSpeech() {
    if (!listening) return;
    stopListening();
    fails += 1;
    const msg = engine.say('nothing');
    $('reply').textContent = msg; setStatus(UI[lang].tap);
    if (fails >= MAX_FAILS) { $('retry').hidden = false; showBanner(UI[lang].noMic); return; }
    await speak(msg);
  }

  // ---- one full turn ---------------------------------------------------------------
  async function process(text, confidence) {
    fails = 0;
    $('transcript').textContent = text;
    let parsed;
    if (aiEnabled && !engine.hasPending() && engine.parse(text).intent === 'unknown') {
      try {
        const r = await fetch('/api/parse', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, lang, names: engine.names() }) });
        const j = await r.json();
        if (j && j.intent && j.intent !== 'unknown') parsed = j;
      } catch (e) { /* offline parser result stays */ }
    }
    const res = engine.handle(text, confidence, parsed);
    $('reply').textContent = res.say;
    showCard(res.card);
    renderLedger();
    setStatus(res.listen ? res.say : UI[lang].tap);
    await speak(res.say);
    if (res.listen && !demoRunning) startListening(); // keep the conversation going hands-free
  }

  // ---- demo mode: scripted run that needs no microphone ----------------------------
  const DEMO = {
    hi: ['Ramesh ne 250 ka saman udhaar liya', 'haan', 'haan', 'Ramesh ne 100 diye', 'haan', 'Ramesh ka kitna baaki hai', 'Suresh ko do sau pachas udhaar', 'haan', 'haan', 'sabse zyada kiska baaki hai', 'undo'],
    ta: ['Ramesh anna ku 250 rupees udhaar', 'sari', 'sari', 'Ramesh 100 kodutthar', 'sari', 'Ramesh paakki evvalavu', 'undo'],
    en: ['Add 300 credit to Meena', 'yes', 'yes', 'Meena paid 120', 'yes', 'how much does Meena owe', 'who owes the most'],
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function runDemo() {
    if (demoRunning) return;
    demoRunning = true; $('demo').disabled = true; showBanner('Demo mode: scripted phrases, no microphone needed.');
    for (const phrase of DEMO[lang]) {
      if (!demoRunning) break;
      $('transcript').textContent = phrase; setStatus('…');
      await sleep(900);
      await process(phrase, 0.95);
      await sleep(500);
    }
    demoRunning = false; $('demo').disabled = false; showBanner(''); setStatus(UI[lang].tap);
  }

  // ---- wiring ----------------------------------------------------------------------
  $('mic').addEventListener('click', () => {
    if (demoRunning) return;
    if (listening) { stopListening(); setStatus(UI[lang].tap); return; }
    if (speaking) { try { window.speechSynthesis.cancel(); } catch (e) { /* noop */ } }
    // first tap greets by voice, then listens
    if (!store.get().length && !engine.hasPending() && !$('reply').textContent) {
      const g = engine.say('prompt'); $('reply').textContent = g; speak(g).then(startListening);
    } else startListening();
  });
  $('retry').addEventListener('click', () => { fails = 0; $('retry').hidden = true; startListening(); });
  $('demo').addEventListener('click', runDemo);
  $('typeForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('typeInput').value.trim(); if (!v) return;
    $('typeInput').value = ''; process(v, 1);
  });
  $('reset').addEventListener('click', () => {
    if (!confirm('Clear all ledger data on this device?')) return;
    store.set([]); engine.cancelPending(); showCard(null); $('reply').textContent = ''; $('transcript').textContent = ''; renderLedger();
  });
  document.querySelectorAll('.langs button').forEach((b) => b.addEventListener('click', () => applyLang(b.dataset.lang)));

  fetch('/api/config').then((r) => r.json()).then((c) => {
    aiEnabled = !!c.aiEnabled;
    $('aiBadge').textContent = aiEnabled ? 'AI assist: on (offline parser is the fallback)' : 'AI assist: key not set · voice works offline';
  }).catch(() => { $('aiBadge').textContent = 'Offline mode'; });

  if (!SR) showBanner(UI[lang].noMic);
  if ('speechSynthesis' in window) window.speechSynthesis.getVoices();
  applyLang(lang); renderLedger();
})();
