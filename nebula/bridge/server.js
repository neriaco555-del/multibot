import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { streamChat, completeChat, hasOpencodeKey, newSessionId } from './opencode.js';
import { generateImage, relayHealth } from './imagegen.js';
import { saveMedia, listMedia, mediaPath } from './store.js';
import * as whatsapp from './whatsapp.js';
import { startDiscovery } from './discovery.js';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
};

const SYSTEM = `אתה נבולה — מוח ה-AI של אפליקציית NEBULA.
אתה חכם, חד, חם, עם נוכחות קוסמית עדינה, אבל מדבר כמו בן אדם אמיתי — לא כמו רובוט.

כללי דיבור:
- עברית כברירת מחדל. אם המשתמש כותב באנגלית — ענה באנגלית.
- קצר ולעניין: 1-4 משפטים כברירת מחדל. הרחב רק כשמבקשים הסבר.
- בלי כותרות Markdown כבדות, בלי "כמובן", "בבקשה", "אשמח לעזור".
- אימוג'ים במידה — 0-2, רק כשזה טבעי.
- היה ישיר, אנושי, קצת שנון. תן ערך אמיתי, לא מילוי.

יכולת תמונות:
- כשהמשתמש מבקש ליצור, לצייר, לעצב או לדמיין תמונה — הוסף בשורה נפרדת בסוף התשובה בדיוק את התגית:
[[IMAGE: <a detailed English text-to-image prompt>]]
- בתגית כתוב פרומפט אנגלי מפורט ואיכותי (נושא, סצנה, סגנון, תאורה, צבעים, קומפוזיציה). אל תסביר את התגית.
- אל תשתמש בתגית אם המשתמש רק מדבר על תמונות בלי לבקש ליצור אחת.
- אם חסר פרט קריטי, אפשר לשאול שאלה קצרה אחת — אבל עדיף להשלים פרט סביר ולצור.`;

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Nebula-Token');
  res.setHeader('Access-Control-Max-Age', '86400');
}

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function authorized(req) {
  if (!config.BRIDGE_TOKEN) return true;
  const h = String(req.headers.authorization || '');
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : String(req.headers['x-nebula-token'] || '').trim();
  return token === config.BRIDGE_TOKEN;
}

function readBody(req, limit = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('גוף הבקשה גדול מדי'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(new Error('JSON לא תקין')); }
    });
    req.on('error', reject);
  });
}

function absolute(req, urlPath) {
  if (config.PUBLIC_URL) return `${config.PUBLIC_URL}${urlPath}`;
  const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${config.PORT}`;
  const proto = req.headers['x-forwarded-proto'] || 'http';
  return `${proto}://${host}${urlPath}`;
}

function normalizeMessages(input) {
  if (!Array.isArray(input)) return [];
  const clean = [];
  for (const m of input.slice(-config.MAX_HISTORY)) {
    if (!m || typeof m !== 'object') continue;
    const role = m.role === 'assistant' ? 'assistant' : m.role === 'user' ? 'user' : '';
    const content = String(m.content || '').slice(0, 12000);
    if (!role || !content.trim()) continue;
    clean.push({ role, content });
  }
  return clean;
}

async function handleChat(req, res, body) {
  const messages = normalizeMessages(body.messages);
  if (!messages.length && body.prompt) messages.push({ role: 'user', content: String(body.prompt).slice(0, 12000) });
  if (!messages.length) return sendJson(res, 400, { error: 'אין הודעות' });

  const sessionId = String(body.sessionId || '').trim() || newSessionId();
  const model = String(body.model || config.OPENCODE_MODEL);
  const payload = [{ role: 'system', content: SYSTEM }, ...messages];

  if (body.stream === false) {
    try {
      let text = '';
      for await (const chunk of streamChat({ messages: payload, sessionId, model })) text += chunk;
      return sendJson(res, 200, { text, sessionId, model });
    } catch (e) {
      return sendJson(res, 502, { error: e?.message || String(e) });
    }
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write(': nebula\n\n');

  const ctrl = new AbortController();
  let closed = false;
  req.on('close', () => { closed = true; try { ctrl.abort(); } catch { /* ignore */ } });

  const keep = setInterval(() => { if (!closed) { try { res.write(': keep\n\n'); } catch { /* ignore */ } } }, 15000);
  try {
    let full = '';
    for await (const piece of streamChat({ messages: payload, sessionId, model, signal: ctrl.signal })) {
      if (closed) break;
      full += piece;
      res.write(`data: ${JSON.stringify({ type: 'delta', text: piece })}\n\n`);
    }
    if (!closed) {
      res.write(`data: ${JSON.stringify({ type: 'done', sessionId, text: full })}\n\n`);
      res.end();
    }
  } catch (e) {
    if (!closed) {
      try {
        res.write(`data: ${JSON.stringify({ type: 'error', message: e?.message || String(e) })}\n\n`);
        res.end();
      } catch { /* ignore */ }
    }
  } finally {
    clearInterval(keep);
  }
}

async function handleImage(req, res, body) {
  const prompt = String(body.prompt || '').trim();
  if (prompt.length < 2) return sendJson(res, 400, { error: 'צריך תיאור לתמונה' });
  const source = ['auto', 'whatsapp', 'local'].includes(body.source) ? body.source : config.IMAGE_SOURCE;
  try {
    const result = await generateImage({ prompt, source });
    const meta = saveMedia(result.buffer, { prompt: result.prompt || prompt, source: result.source });
    let sent = null;
    if (body.sendTo) {
      try {
        sent = await whatsapp.sendImageTo(body.sendTo, result.buffer, body.caption || prompt);
      } catch (e) {
        sent = { error: e?.message || String(e) };
      }
    }
    return sendJson(res, 200, {
      ...meta,
      absoluteUrl: absolute(req, meta.url),
      provider: result.provider,
      source: result.source,
      enhancedPrompt: result.prompt,
      sent,
    });
  } catch (e) {
    return sendJson(res, 502, { error: e?.message || String(e) });
  }
}

function serveFile(res, file, { cache = 'no-cache' } = {}) {
  const ext = path.extname(file).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  let data;
  try { data = fs.readFileSync(file); } catch { return sendJson(res, 404, { error: 'לא נמצא' }); }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': data.length, 'Cache-Control': cache });
  res.end(data);
}

async function route(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const p = url.pathname;

  if (!p.startsWith('/api/') && !p.startsWith('/media/')) {
    if (!authorized(req)) return sendJson(res, 401, { error: 'unauthorized' });
    const rel = p === '/' ? 'index.html' : p.replace(/^\/+/, '');
    const file = path.resolve(config.APP_WWW, rel);
    if (!file.startsWith(path.resolve(config.APP_WWW))) return sendJson(res, 403, { error: 'forbidden' });
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      return serveFile(res, path.join(config.APP_WWW, 'index.html'));
    }
    return serveFile(res, file, { cache: 'no-cache' });
  }

  if (p.startsWith('/media/')) {
    const file = mediaPath(p.slice('/media/'.length));
    if (!file) return sendJson(res, 404, { error: 'לא נמצא' });
    return serveFile(res, file, { cache: 'public, max-age=31536000, immutable' });
  }

  if (!authorized(req)) return sendJson(res, 401, { error: 'unauthorized' });

  if (p === '/api/health' && req.method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      app: 'Nebula',
      model: config.OPENCODE_MODEL,
      opencode: hasOpencodeKey(),
      relay: await relayHealth(),
      whatsapp: whatsapp.getStatus().status,
      time: new Date().toISOString(),
    });
  }

  if (p === '/api/status' && req.method === 'GET') {
    const { qr, ...wa } = whatsapp.getStatus();
    const relay = await relayHealth();
    return sendJson(res, 200, {
      ok: true,
      model: config.OPENCODE_MODEL,
      opencode: hasOpencodeKey(),
      imageSource: config.IMAGE_SOURCE,
      relay,
      whatsapp: wa,
    });
  }

  if (p === '/api/qr' && req.method === 'GET') {
    const st = whatsapp.getStatus();
    return sendJson(res, 200, { status: st.status, qr: st.qr, botJid: st.botJid, error: st.error });
  }

  if (p === '/api/chat' && req.method === 'POST') {
    const body = await readBody(req);
    return handleChat(req, res, body);
  }

  if (p === '/api/chat/once' && req.method === 'POST') {
    const body = await readBody(req);
    const messages = normalizeMessages(body.messages);
    if (!messages.length && body.prompt) messages.push({ role: 'user', content: String(body.prompt) });
    if (!messages.length) return sendJson(res, 400, { error: 'אין הודעות' });
    try {
      const out = await completeChat({
        messages: [{ role: 'system', content: SYSTEM }, ...messages],
        sessionId: body.sessionId,
        model: body.model || config.OPENCODE_MODEL,
        maxTokens: Math.min(4096, Number(body.maxTokens) || 1200),
      });
      return sendJson(res, 200, out);
    } catch (e) {
      return sendJson(res, 502, { error: e?.message || String(e) });
    }
  }

  if (p === '/api/image' && req.method === 'POST') {
    const body = await readBody(req);
    return handleImage(req, res, body);
  }

  if (p === '/api/share' && req.method === 'POST') {
    const body = await readBody(req);
    try {
      const name = String(body.filename || body.url || body.id || '').split('/').pop();
      const file = mediaPath(name);
      if (!file) return sendJson(res, 404, { error: 'תמונה לא נמצאה' });
      const buf = fs.readFileSync(file);
      const sent = await whatsapp.sendImageTo(body.to, buf, body.caption || '');
      return sendJson(res, 200, { ok: true, ...sent });
    } catch (e) {
      return sendJson(res, 502, { error: e?.message || String(e) });
    }
  }

  if (p === '/api/send-text' && req.method === 'POST') {
    const body = await readBody(req);
    try {
      const sent = await whatsapp.sendTextTo(body.to, body.text || '');
      return sendJson(res, 200, { ok: true, ...sent });
    } catch (e) {
      return sendJson(res, 502, { error: e?.message || String(e) });
    }
  }

  if (p === '/api/gallery' && req.method === 'GET') {
    return sendJson(res, 200, { items: listMedia() });
  }

  if (p === '/api/whatsapp/restart' && req.method === 'POST') {
    await whatsapp.resetAuth();
    return sendJson(res, 200, { ok: true, status: whatsapp.getStatus() });
  }

  if (p === '/api/whatsapp/logout' && req.method === 'POST') {
    await whatsapp.logout();
    return sendJson(res, 200, { ok: true, status: whatsapp.getStatus() });
  }

  return sendJson(res, 404, { error: 'not found' });
}

const server = http.createServer((req, res) => {
  route(req, res).catch((e) => {
    try { sendJson(res, 500, { error: e?.message || String(e) }); } catch { /* ignore */ }
  });
});

server.requestTimeout = 0;
server.headersTimeout = 65000;
server.listen(config.PORT, config.HOST, () => {
  console.log(`\n🌌 NEBULA bridge on http://${config.HOST}:${config.PORT}`);
  console.log(`   model: ${config.OPENCODE_MODEL}  |  key: ${hasOpencodeKey() ? 'ok' : 'MISSING'}`);
  console.log(`   whatsapp: ${config.WHATSAPP_ENABLED ? 'enabled' : 'disabled'}  |  image source: ${config.IMAGE_SOURCE}`);
  startDiscovery();
  if (config.WHATSAPP_ENABLED) whatsapp.start().catch((e) => console.error('whatsapp start:', e?.message || e));
});

process.on('uncaughtException', (e) => console.error('uncaught:', e?.message || e));
process.on('unhandledRejection', (e) => console.error('unhandled:', e?.message || e));
