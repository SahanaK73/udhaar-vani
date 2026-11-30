/*
 * engine.js - the voice dialog: no DOM, no microphone, fully testable.
 *
 *   const e = Engine.create({ store, lang })
 *   e.handle("Ramesh ne 250 ka saman udhaar liya", 0.92)
 *     -> { say, card, listen, ok, unknown }
 *
 * Rules that protect money data:
 *  - nothing is saved until the owner says yes (haan / sahi / சரி / ok)
 *  - low recognition confidence (< 0.6) is read back first, never acted on
 *  - similar names are never guessed: the owner is asked which one
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parser.js'), require('./messages.js'));
  else root.Engine = factory(root.Parser, root.Messages);
})(typeof self !== 'undefined' ? self : this, function (Parser, Messages) {
  'use strict';

  const MIN_CONFIDENCE = 0.6;
  const fmt = (n) => Number(n).toLocaleString('en-IN');

  function create({ store, lang = 'hi' }) {
    let L = lang;
    let pending = null;

    const entries = () => store.get();
    const t = (key, p) => Messages.M[L][key](p || {});

    function balances() {
      const map = new Map();
      entries().forEach((e) => {
        const k = e.name.toLowerCase();
        const row = map.get(k) || { name: e.name, balance: 0 };
        row.balance += e.type === 'credit' ? e.amount : -e.amount;
        map.set(k, row);
      });
      return [...map.values()].sort((a, b) => b.balance - a.balance);
    }
    const names = () => balances().map((b) => b.name);
    const balanceOf = (name) => {
      const row = balances().find((b) => b.name.toLowerCase() === name.toLowerCase());
      return row ? row.balance : 0;
    };

    function reply(key, params, o = {}) {
      return Object.assign({ say: t(key, params), card: null, listen: false, ok: true, unknown: false }, o);
    }

    // ---- entry pipeline: name -> match -> amount -> confirm -> save ----------
    function advance(entry) {
      if (!entry.name) {
        pending = { kind: 'need_name', entry };
        return reply('askName', {}, { listen: true, card: card('ask', entry) });
      }
      if (!entry.resolved) {
        const m = Parser.matchName(entry.name, names());
        if (m.type === 'exact') { entry.name = m.names[0]; entry.resolved = true; }
        else if (m.type === 'close') {
          pending = { kind: 'confirm_name', entry, candidates: m.names, heard: entry.name };
          return reply('didYouMean', { name: m.names[0] }, { listen: true, card: card('ask', entry) });
        } else if (m.type === 'ambiguous') {
          pending = { kind: 'confirm_name', entry, candidates: m.names, heard: entry.name };
          return reply('which', { names: m.names }, { listen: true, card: card('ask', entry) });
        } else if (entry.intent === 'credit') {
          pending = { kind: 'confirm_new', entry };
          return reply('newCust', { name: entry.name }, { listen: true, card: card('ask', entry) });
        } else {
          pending = null;
          return reply('unknownCustomer', { name: entry.name }, { ok: false, card: card('err', entry) });
        }
      }
      if (entry.intent === 'balance') {
        pending = null;
        const total = balanceOf(entry.name);
        return reply('balance', { name: entry.name, total: fmt(total) }, { card: cardBalance(entry.name, total) });
      }
      if (!entry.amount) {
        pending = { kind: 'need_amount', entry };
        return reply('askAmount', {}, { listen: true, card: card('ask', entry) });
      }
      const total = balanceOf(entry.name) + (entry.intent === 'credit' ? entry.amount : -entry.amount);
      entry.projected = total;
      pending = { kind: 'confirm_entry', entry };
      const key = entry.intent === 'credit' ? 'confirmCredit' : 'confirmPay';
      return reply(key, { name: entry.name, amt: fmt(entry.amount), total: fmt(total) }, { listen: true, card: card('ask', entry) });
    }

    function commit(entry) {
      const list = entries();
      list.push({
        id: Date.now() + '-' + list.length,
        name: entry.name,
        amount: entry.amount,
        type: entry.intent,
        ts: new Date().toISOString(),
      });
      store.set(list);
      pending = null;
      const total = balanceOf(entry.name);
      return reply('saved', { name: entry.name, total: fmt(total) }, { card: card('ok', entry, total) });
    }

    function card(tone, e, total) {
      const lines = [];
      if (e.name) lines.push(e.name);
      if (e.amount) lines.push((e.intent === 'payment' ? '− ₹' : '+ ₹') + fmt(e.amount));
      const t2 = total !== undefined ? total : e.projected;
      if (t2 !== undefined) lines.push('Balance ₹' + fmt(t2));
      return { tone, title: e.intent === 'payment' ? 'Payment' : e.intent === 'credit' ? 'Udhaar' : '', lines };
    }
    function cardBalance(name, total) {
      return { tone: 'info', title: 'Balance', lines: [name, '₹' + fmt(total)] };
    }

    // ---- pending question handling ---------------------------------------------
    function resolvePending(p, text) {
      const pd = pending;
      const isNo = p.intent === 'no' || p.intent === 'undo';
      switch (pd.kind) {
        case 'heard':
          pending = null;
          if (p.intent === 'yes') return handle(pd.text, 1);
          return reply('again', {}, { listen: true });
        case 'confirm_entry':
          if (p.intent === 'yes') return commit(pd.entry);
          if (isNo) { pending = null; return reply('cancelled', {}, { card: card('err', pd.entry) }); }
          return null;
        case 'confirm_name': {
          if (p.intent === 'yes' && pd.candidates.length === 1) { pd.entry.name = pd.candidates[0]; pd.entry.resolved = true; return advance(pd.entry); }
          if (p.name) {
            const hit = pd.candidates.find((c) => c.toLowerCase().startsWith(p.name.toLowerCase()));
            if (hit) { pd.entry.name = hit; pd.entry.resolved = true; return advance(pd.entry); }
          }
          if (isNo) {
            pd.entry.name = pd.heard; pd.entry.resolved = true;
            if (pd.entry.intent === 'credit') return advance(pd.entry);
            pending = null;
            return reply('unknownCustomer', { name: pd.heard }, { ok: false });
          }
          return null;
        }
        case 'confirm_new':
          if (p.intent === 'yes') { pd.entry.resolved = true; return advance(pd.entry); }
          if (isNo) { pending = null; return reply('cancelled'); }
          return null;
        case 'need_amount':
          if (p.amount) { pd.entry.amount = p.amount; return advance(pd.entry); }
          if (isNo) { pending = null; return reply('cancelled'); }
          return null;
        case 'need_name':
          if (p.name) { pd.entry.name = p.name; return advance(pd.entry); }
          if (isNo) { pending = null; return reply('cancelled'); }
          return null;
        default:
          return null;
      }
    }

    // ---- main entry point -----------------------------------------------------
    function handle(text, confidence = 1, parsedOverride) {
      text = String(text || '').trim();
      if (!text) return reply('nothing', {}, { ok: false, listen: false });

      if (confidence < MIN_CONFIDENCE && !(pending && pending.kind === 'heard')) {
        pending = { kind: 'heard', text };
        return reply('heard', { text }, { listen: true, card: { tone: 'ask', title: '?', lines: [text] } });
      }

      const p = parsedOverride || Parser.parse(text);

      if (pending) {
        const r = resolvePending(p, text);
        if (r) return r;
        pending = null; // a new command replaces the open question
      }

      switch (p.intent) {
        case 'credit':
        case 'payment':
        case 'balance':
          return advance({ intent: p.intent, name: p.name, amount: p.amount, resolved: false });
        case 'amount_only': // e.g. "Ramesh 250" - ask nothing clever, treat as credit only if both present
          if (p.name && p.amount) return advance({ intent: 'credit', name: p.name, amount: p.amount, resolved: false });
          return reply('unknown', {}, { ok: false, unknown: true, listen: true });
        case 'top': {
          const rows = balances().filter((b) => b.balance > 0).slice(0, 5);
          if (!rows.length) return reply('noDues');
          const list = rows.map((r) => `${r.name} ${fmt(r.balance)}`).join(', ');
          return reply('top', { list }, { card: { tone: 'info', title: 'Top dues', lines: rows.map((r) => `${r.name} — ₹${fmt(r.balance)}`) } });
        }
        case 'undo': {
          const list = entries();
          if (!list.length) return reply('nothingUndo', {}, { ok: false });
          const last = list.pop();
          store.set(list);
          return reply('undone', { name: last.name, amt: fmt(last.amount) }, { card: { tone: 'err', title: 'Removed', lines: [last.name, '₹' + fmt(last.amount)] } });
        }
        default:
          return reply('unknown', {}, { ok: false, unknown: true, listen: true });
      }
    }

    return {
      handle,
      balances,
      names,
      parse: (text) => Parser.parse(text),
      hasPending: () => !!pending,
      cancelPending: () => { pending = null; },
      setLang: (l) => { L = l; },
      say: (key, params) => t(key, params),
      lang: () => L,
      MIN_CONFIDENCE,
    };
  }

  return { create, MIN_CONFIDENCE };
});
