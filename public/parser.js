/*
 * parser.js - rule-based understanding of spoken ledger commands.
 * Works offline, no API key. Handles Hindi / Tamil / English (and mixes of them),
 * Latin-script romanisation as well as Devanagari and Tamil script, digits and
 * spoken number words ("do sau pachas", "irunooru ainbadhu", "two fifty").
 *
 * parse(text, knownNames) -> { intent, name, amount, tokens }
 *   intent: credit | payment | balance | top | undo | yes | no | amount_only | unknown
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Parser = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- keyword lists -------------------------------------------------
  const KW = {
    undo: ['undo', 'galat', 'गलत', 'delete last', 'last entry', 'hata do', 'hatao', 'हटा', 'தவறு', 'நீக்கு', 'cancel last'],
    top: ['sabse zyada', 'sabse jyada', 'सबसे ज्यादा', 'सबसे ज़्यादा', 'most', 'top', 'highest', 'zyada baaki',
      'kiska', 'किसका', 'kis ka', 'அதிக', 'யாருக்கு அதிக', 'all dues', 'list'],
    balance: ['kitna', 'kitne', 'कितना', 'कितने', 'balance', 'how much', 'baaki', 'baki', 'बाकी', 'பாக்கி', 'எவ்வளவு',
      'owe', 'owes', 'due', 'dues', 'pending', 'paakki', 'pakki', 'evvalavu', 'evlo'],
    credit: ['udhaar', 'udhar', 'uddhar', 'उधार', 'उधारी', 'कर्ज', 'कर्ज़', 'karz', 'kadan', 'கடன்', 'credit', 'liya',
      'लिया', 'took', 'borrowed'],
    payment: ['diye', 'diya', 'दिए', 'दिया', 'paid', 'pay', 'payment', 'jama', 'जमा', 'wapas', 'वापस', 'chuka', 'चुका',
      'chukaya', 'received', 'return', 'returned', 'settled', 'கொடுத்தார்', 'கொடுத்தாங்க', 'கொடுத்தான்',
      'கட்டினார்', 'செலுத்தினார்', 'தந்தார்', 'kodutthar', 'kuduthar', 'kuduthaanga', 'kattinaar', 'thandhaar'],
    payOverride: ['chuka', 'चुका', 'chukaya', 'wapas', 'वापस', 'jama', 'जमा', 'paid back', 'returned', 'received', 'settled'],
    yes: ['haan', 'han', 'haa', 'ha', 'हाँ', 'हां', 'हा', 'sahi', 'सही', 'theek', 'thik', 'ठीक', 'yes', 'yeah', 'ok',
      'okay', 'correct', 'confirm', 'ஆம்', 'ஆமா', 'சரி', 'aam', 'sari', 'seri'],
    no: ['nahi', 'nahin', 'nahee', 'नहीं', 'नही', 'no', 'cancel', 'ரத்து', 'இல்லை', 'வேண்டாம்', 'mat', 'illai', 'venam'],
  };

  const RUPEE = new Set(['rupaye', 'rupees', 'rupee', 'rupaya', 'rs', 'रुपये', 'रुपए', 'रुपया', 'ரூபாய்', 'ரூ', 'inr', 'rupay']);

  const STOP = new Set([
    'ne', 'ka', 'ki', 'ke', 'ko', 'se', 'ku', 'kku', 'ukku', 'anna', 'bhai', 'bhaiya', 'ji', 'sir', 'akka', 'amma', 'aunty', 'uncle',
    'saman', 'samaan', 'sauda', 'items', 'item', 'ration', 'pal', 'aur', 'and', 'the', 'to', 'for', 'of', 'on', 'gave', 'give',
    'add', 'put', 'note', 'enter', 'record', 'write', 'likh', 'likho', 'likhna', 'karo', 'kar', 'do', 'hai', 'he', 'hain', 'tha',
    'is', 'a', 'an', 'in', 'does', 'did', 'who', 'whom', 'whose', 'what', 'how', 'much', 'many', 'kya', 'kitna', 'paakki', 'pakki', 'evvalavu', 'evlo', 'my', 'me', 'please', 'zara', 'ye', 'yeh', 'is', 'wo', 'woh', 'aaj', 'today', 'abhi', 'now',
    'ने', 'का', 'की', 'के', 'को', 'से', 'सामान', 'और', 'है', 'हैं', 'लिख', 'लिखो', 'भैया', 'जी', 'भाई',
    'கு', 'க்கு', 'அண்ணா', 'அக்கா', 'ரூபாய்', 'ரூ', 'ஆ', 'தான்', 'சாமான்', 'பொருள்',
  ]);

  // ---------- number words --------------------------------------------------
  // value, or 'H' (x100) / 'T' (x1000) multipliers
  const NUMW = {
    // Hindi (romanised)
    ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chah: 6, saat: 7, aath: 8, nau: 9, das: 10,
    gyarah: 11, barah: 12, terah: 13, chaudah: 14, pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19,
    bees: 20, pachchis: 25, pachis: 25, tees: 30, chalis: 40, pachas: 50, saath: 60, sattar: 70, assi: 80, nabbe: 90,
    dhai: 2.5, derh: 1.5, dedh: 1.5, sau: 'H', hazaar: 'T', hazar: 'T', hajar: 'T',
    // Hindi (Devanagari)
    'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5, 'छह': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
    'बीस': 20, 'तीस': 30, 'चालीस': 40, 'पचास': 50, 'साठ': 60, 'सत्तर': 70, 'अस्सी': 80, 'नब्बे': 90, 'ढाई': 2.5,
    'सौ': 'H', 'हज़ार': 'T', 'हजार': 'T',
    // Tamil (romanised) - compound hundreds are single tokens, added to the tens that follow
    onru: 1, irandu: 2, moonru: 3, naangu: 4, aindhu: 5, aaru: 6, ezhu: 7, ettu: 8, onbadhu: 9, pathu: 10,
    irubadhu: 20, muppadhu: 30, naarpadhu: 40, aimbadhu: 50, ainbadhu: 50, arubadhu: 60, ezhubadhu: 70, enbadhu: 80, thonnooru: 90,
    nooru: 100, irunooru: 200, munnooru: 300, naanooru: 400, ainnooru: 500, aarunooru: 600, ezhunooru: 700, ettunooru: 800,
    thollayiram: 900, ayiram: 1000,
    // Tamil (script)
    'நூறு': 100, 'இருநூறு': 200, 'முன்னூறு': 300, 'நானூறு': 400, 'ஐநூறு': 500, 'ஆயிரம்': 1000,
    'ஐம்பது': 50, 'இருபது': 20, 'முப்பது': 30, 'நாற்பது': 40, 'பத்து': 10,
    // English
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
    twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
    hundred: 'H', thousand: 'T',
  };

  // ---------- helpers -------------------------------------------------------
  function normDigits(s) {
    return s
      .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x966))
      .replace(/[௦-௯]/g, (c) => String(c.charCodeAt(0) - 0xbe6))
      .replace(/(\d),(?=\d)/g, '$1');
  }

  function tokenize(text) {
    return normDigits(String(text || ''))
      .split(/[^\p{L}\p{M}\p{N}]+/u)
      .filter(Boolean);
  }

  function isNative(s) { return /[^\u0000-ɏ]/.test(s); }

  function hasAny(list, low, set) {
    const joined = ' ' + low.join(' ') + ' ';
    return list.some((kw) => {
      if (kw.includes(' ')) return joined.includes(' ' + kw + ' ');
      if (!isNative(kw)) return set.has(kw);
      return joined.includes(kw); // native script: substring (suffixes vary)
    });
  }

  function lev(a, b) {
    const m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[n];
  }

  // ---------- amount --------------------------------------------------------
  function findAmount(tokens, low) {
    const nums = [];
    low.forEach((t, i) => { if (/^\d+$/.test(t)) nums.push(i); });
    if (nums.length) {
      const withR = nums.find((i) => RUPEE.has(low[i + 1]));
      const pick = withR !== undefined ? withR : nums.reduce((a, b) => (+low[b] > +low[a] ? b : a));
      return { amount: +low[pick], used: new Set([pick]) };
    }
    // spoken number words: take the first run that clearly looks like an amount
    let i = 0;
    while (i < low.length) {
      if (NUMW[low[i]] === undefined) { i++; continue; }
      let j = i, total = 0, cur = 0, hasMult = false, big = false;
      while (j < low.length && NUMW[low[j]] !== undefined) {
        const v = NUMW[low[j]];
        if (v === 'H') { cur = (cur || 1) * 100; hasMult = true; }
        else if (v === 'T') { total += (cur || 1) * 1000; cur = 0; hasMult = true; }
        else { cur += v; if (v >= 10) big = true; }
        j++;
      }
      const value = total + cur;
      const followedByRupee = RUPEE.has(low[j]);
      if (value > 0 && (hasMult || big || followedByRupee)) {
        const used = new Set();
        for (let k = i; k < j; k++) used.add(k);
        return { amount: Math.round(value), used };
      }
      i = j;
    }
    return { amount: null, used: new Set() };
  }

  // ---------- names ---------------------------------------------------------
  const KW_TOKENS = new Set();
  Object.keys(KW).forEach((k) => KW[k].forEach((w) => w.split(' ').forEach((x) => { if (!isNative(x)) KW_TOKENS.add(x); })));
  const KW_NATIVE = [];
  Object.keys(KW).forEach((k) => KW[k].forEach((w) => { if (isNative(w)) KW_NATIVE.push(w); }));

  function isKeywordToken(t) {
    return KW_TOKENS.has(t) || STOP.has(t) || RUPEE.has(t) || (isNative(t) && KW_NATIVE.some((k) => t.includes(k)));
  }

  function cap(s) {
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  }

  function findName(tokens, low, used) {
    const cands = [];
    low.forEach((t, i) => {
      if (used.has(i) || /^\d+$/.test(t) || NUMW[t] !== undefined || isKeywordToken(t)) return;
      cands.push(i);
    });
    if (!cands.length) return null;
    let name = tokens[cands[0]];
    if (cands[1] === cands[0] + 1 && !isKeywordToken(low[cands[1]])) name += ' ' + tokens[cands[1]];
    return name.split(' ').map(cap).join(' ');
  }

  function norm(s) { return String(s || '').trim().toLowerCase(); }

  /** Compare a heard name with known customers. type: exact | close | ambiguous | new */
  function matchName(heard, known) {
    const h = norm(heard);
    const exact = known.find((k) => norm(k) === h);
    if (exact) return { type: 'exact', names: [exact] };
    const thr = h.length >= 8 ? 2 : h.length >= 4 ? 1 : 0;
    const near = known.filter((k) => {
      const kn = norm(k);
      return kn.startsWith(h + ' ') || h.startsWith(kn + ' ') || lev(kn, h) <= thr;
    });
    if (near.length === 1) return { type: 'close', names: near };
    if (near.length > 1) return { type: 'ambiguous', names: near.slice(0, 3) };
    return { type: 'new', names: [] };
  }

  // ---------- main ----------------------------------------------------------
  function parse(text) {
    const tokens = tokenize(text);
    const low = tokens.map((t) => t.toLowerCase());
    const set = new Set(low);
    const { amount, used } = findAmount(tokens, low);
    const name = findName(tokens, low, used);
    const out = { intent: 'unknown', name, amount, tokens: low };
    if (!low.length) return out;

    const short = low.length <= 3 && amount === null;
    if (short && hasAny(KW.yes, low, set) && !hasAny(KW.no, low, set)) { out.intent = 'yes'; out.name = null; return out; }
    if (short && hasAny(KW.no, low, set)) { out.intent = 'no'; out.name = null; return out; }
    if (hasAny(KW.undo, low, set)) { out.intent = 'undo'; out.name = null; return out; }
    if (amount === null && hasAny(KW.top, low, set) && !name) { out.intent = 'top'; return out; }
    if (hasAny(KW.payOverride, low, set)) { out.intent = 'payment'; return out; }
    if (hasAny(KW.credit, low, set)) { out.intent = 'credit'; return out; }
    if (hasAny(KW.payment, low, set)) { out.intent = 'payment'; return out; }
    if (amount === null && hasAny(KW.top, low, set)) { out.intent = 'top'; out.name = null; return out; }
    if (amount === null && hasAny(KW.balance, low, set)) { out.intent = 'balance'; return out; }
    if (amount !== null || name) out.intent = 'amount_only';
    return out;
  }

  return { parse, matchName, findAmount, tokenize, lev, cap, KW };
});
