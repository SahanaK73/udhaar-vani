/*
 * server.js - tiny static server + optional AI-assist endpoint.
 * Zero npm dependencies on purpose: `docker compose up` cannot fail on a package install.
 * Starts and serves the full app with NO secret keys. OPENAI_API_KEY is optional.
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(__dirname, 'public');
const OPENAI_API_KEY = (process.env.OPENAI_API_KEY || '').trim();
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const aiEnabled = () => OPENAI_API_KEY.length > 0 && !OPENAI_API_KEY.startsWith('your-');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
  res.end(body);
}

function readBody(req, limit = 20000) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > limit) { reject(new Error('too large')); req.destroy(); } });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

/** Ask the model to turn a messy utterance into {intent,name,amount}. Only used when the key is set. */
async function aiParse({ text, lang, names }) {
  const system = 'You parse spoken kirana-shop ledger commands in Hindi, Tamil, English or a mix. ' +
    'Reply with JSON only: {"intent":"credit|payment|balance|top|undo|yes|no|unknown","name":string|null,"amount":number|null}. ' +
    'credit = customer took goods on credit (udhaar). payment = customer paid money back. ' +
    'balance = asking how much a customer owes. top = who owes the most. Never invent a name or amount. ' +
    'Known customers: ' + (names || []).slice(0, 50).join(', ');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + OPENAI_API_KEY },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: system }, { role: 'user', content: `(${lang}) ${text}` }],
      }),
    });
    if (!r.ok) throw new Error('upstream ' + r.status);
    const j = await r.json();
    const p = JSON.parse(j.choices[0].message.content);
    const intent = ['credit', 'payment', 'balance', 'top', 'undo', 'yes', 'no'].includes(p.intent) ? p.intent : 'unknown';
    const amount = Number.isFinite(+p.amount) && +p.amount > 0 ? Math.round(+p.amount) : null;
    const name = typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 40) : null;
    return { intent, name, amount };
  } finally {
    clearTimeout(timer);
  }
}

async function handleApi(req, res, url) {
  if (url.pathname === '/api/health') return sendJson(res, 200, { ok: true, app: 'udhaar-vani' });
  if (url.pathname === '/api/config') {
    return sendJson(res, 200, { aiEnabled: aiEnabled(), message: aiEnabled() ? 'AI assist on' : 'key not set' });
  }
  if (url.pathname === '/api/parse' && req.method === 'POST') {
    if (!aiEnabled()) return sendJson(res, 200, { error: 'key_not_set' });
    try {
      const body = JSON.parse(await readBody(req));
      if (!body || typeof body.text !== 'string' || body.text.length > 300) return sendJson(res, 400, { error: 'bad_request' });
      return sendJson(res, 200, await aiParse(body));
    } catch (e) {
      return sendJson(res, 502, { error: 'ai_unavailable' }); // client falls back to the offline parser
    }
  }
  return sendJson(res, 404, { error: 'not_found' });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }

    let rel = decodeURIComponent(url.pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.normalize(path.join(PUBLIC, rel));
    if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end('Forbidden'); }

    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(req.method === 'HEAD' ? undefined : buf);
    });
  } catch (e) {
    res.writeHead(500); res.end('Server error');
  }
});

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Udhaar Vani running on http://0.0.0.0:${PORT}  (AI assist: ${aiEnabled() ? 'on' : 'key not set'})`);
  });
}
module.exports = { server, aiEnabled };
