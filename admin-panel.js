/**
 * 🖥️ פאנל ניהול לבוט — http://localhost:3877 (טוקן ב-.env: ADMIN_TOKEN).
 * קריאה/כתיבה ישירה ל-bot-store.json (תצוגה) + פקודות דרך admin-ops.json (הבוט מיישם כל דקה).
 * האזנה ל-localhost בלבד.
 */
import 'dotenv/config';
import http from 'node:http';
import fs from 'node:fs';
import { exec } from 'node:child_process';
import { saveAdsConfig, adsStatus } from './ads.js';
import { saveStatusCfg, statusStatus, NOW_FLAG } from './status-config.js';
import { loadDealsConfig, saveDealsConfig, getDealTargets, saveDealTargets, dealsStatus, previewDeal, listGroups } from './deals.js';

const PORT = Number(process.env.ADMIN_PORT || 3877);
const HOST = process.env.ADMIN_HOST || '127.0.0.1'; // 0.0.0.0 = גישה מהרשת הביתית (לאפליקציה)
const TOKEN = (process.env.ADMIN_TOKEN || '').trim();
const DIR = new URL('./', import.meta.url);
const STORE = new URL('./bot-store.json', import.meta.url);
const OPS = new URL('./admin-ops.json', import.meta.url);
const ENVF = new URL('./.env', import.meta.url);
const TBF = new URL('./tag-broadcast.json', import.meta.url);
const STATUSF = new URL('./bot-status.json', import.meta.url);
const QRF = new URL('./qr.png', import.meta.url);

const TOGGLES = [
  ['antilink', '🔗 הסרת קישורים (3 = העפה)'],
  ['linkAllowInfo', null],
  ['antispam', '🌊 אנטי-ספאם קשוח'],
  ['anticurse', '🤬 סינון קללות'],
  ['antiSticker', '🧷 הסרת סטיקרים (3 = העפה)'],
  ['welcome', '👋 ברוכים הבאים'],
  ['autoSticker', '⭐ אוטו-סטיקר'],
  ['autoTranslate', '🌐 תרגום אוטומטי'],
  ['autoTranscribe', '🎙️ תמלול אוטומטי'],
  ['onlyTranscribe', '🔒 תמלול בלבד'],
  ['morning', '🌅 בוקר-טוב יומי'],
  ['rates', '💹 שערים יומיים'],
  ['brief', '📰 בריף בוקר'],
];

function store() {
  try {
    return JSON.parse(fs.readFileSync(STORE, 'utf-8'));
  } catch {
    return { groups: {}, chatLog: {} };
  }
}
function allowedGroups() {
  try {
    const env = fs.readFileSync(ENVF, 'utf-8');
    const m = env.match(/^ALLOWED_GROUPS=(.*)$/m);
    return (m ? m[1] : '').split(',').map((s) => s.trim()).filter(Boolean);
  } catch {
    return [];
  }
}
function tagBroadcastCfg() {
  try {
    const j = JSON.parse(fs.readFileSync(TBF, 'utf-8')) || {};
    return { enabled: j.enabled !== false, targets: Array.isArray(j.targets) ? j.targets : [] };
  } catch {
    return { enabled: true, targets: [] };
  }
}
const PUBLOG = new URL('./publish-log.json', import.meta.url);
const PAGEF = new URL('./admin-page.html', import.meta.url);
const jlist = (v) => [...new Set((Array.isArray(v) ? v : []).map((x) => String(x || '').trim()).filter((x) => x.endsWith('@g.us')))];
function readTB() { try { return JSON.parse(fs.readFileSync(TBF, 'utf-8')) || {}; } catch { return {}; } }
function writeTB(patch) { const j = { ...readTB(), ...patch, at: Date.now() }; fs.writeFileSync(TBF, JSON.stringify(j)); return j; }
function publishCfg() {
  const j = readTB();
  const sources = jlist(j.sources);
  let log = [];
  try { log = JSON.parse(fs.readFileSync(PUBLOG, 'utf-8')) || []; } catch {}
  return {
    publishEnabled: j.publishEnabled !== false,
    sources,
    targets: jlist(j.targets).filter((t) => !sources.includes(t)),
    gapSec: Math.min(60, Math.max(1, Number(j.gapSec) || 3)),
    log: log.slice(-10).reverse(),
  };
}
function botStatus() {
  let s = {};
  try { s = JSON.parse(fs.readFileSync(STATUSF, 'utf-8')) || {}; } catch {}
  const hb = Number(s.heartbeat || s.at || 0);
  return {
    ...s,
    connected: !!s.connected,
    stale: !hb || Date.now() - hb > 180000,
    heartbeatAge: hb ? Math.max(0, Math.round((Date.now() - hb) / 1000)) : null,
  };
}
function send(res, code, obj, type = 'application/json') {
  const body = typeof obj === 'string' ? obj : JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': `${type}; charset=utf-8` });
  res.end(body);
}
function auth(req, url) {
  if (!TOKEN) return false;
  if (req.headers['x-token'] === TOKEN) return true;
  return url.searchParams.get('token') === TOKEN;
}
function readBody(req) {
  return new Promise((resolve) => {
    let b = '';
    req.on('data', (c) => { b += c; if (b.length > 200000) req.destroy(); });
    req.on('end', () => {
      try { resolve(JSON.parse(b || '{}')); } catch { resolve({}); }
    });
  });
}
function pushOp(op) {
  let arr = [];
  try { arr = JSON.parse(fs.readFileSync(OPS, 'utf-8')) || []; } catch {}
  if (!Array.isArray(arr)) arr = [];
  arr.push({ ...op, at: Date.now() });
  fs.writeFileSync(OPS, JSON.stringify(arr.slice(-50)));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/') {
    if (!auth(req, url)) return send(res, 401, 'nope');
    let page = PAGE;
    if (!url.searchParams.has('classic')) {
      try { page = fs.readFileSync(PAGEF, 'utf-8'); } catch {}
    }
    return send(res, 200, page.replaceAll('__TOKEN__', TOKEN), 'text/html');
  }
  if (url.pathname === '/qr.png') {
    if (!auth(req, url)) return send(res, 401, 'nope');
    try {
      const buf = fs.readFileSync(QRF);
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store, max-age=0' });
      return res.end(buf);
    } catch {
      return send(res, 404, { ok: false, error: 'no qr' });
    }
  }
  if (url.pathname === '/links') {
    if (!auth(req, url)) return send(res, 401, 'nope');
    const q = String(url.searchParams.get('q') || '');
    const only = String(url.searchParams.get('only') || '');
    let mine = { total: 0, withLink: 0, groups: [] };
    let shared = { total: 0, valid: 0, dead: 0, unknown: 0, links: [] };
    try {
      const v = await import('./linkvault.js');
      mine = v.listGroupInvites({ q });
      shared = v.listLinks({ q, only, limit: 1000 });
    } catch (e) {
      console.warn('links page:', String(e?.message || e).slice(0, 120));
    }
    const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const dt = (t) => (t ? new Date(t).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
    const mineRows = mine.groups.map((g) => `<tr><td>${esc(g.subject)}</td><td class="muted">${Number(g.size || 0)}</td>` +
      `<td>${g.url ? `<a href="${esc(g.url)}" target="_blank" rel="noopener">${esc(g.url)}</a>` : '<span class="muted">אין הרשאת מנהל</span>'}</td>` +
      `<td>${g.code ? `<button class="joinbtn" data-code="${esc(g.code)}">הצטרף ופרסם</button>` : ''}</td></tr>`).join('');
    const sharedRows = shared.links.map((l) => {
      const status = l.valid === true ? '✅' : l.valid === false ? '❌' : '⏳';
      return `<tr><td>${status} <a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.url)}</a></td>` +
        `<td>${esc(l.subject || l.fromName || l.fromJid || '—')}${l.size ? ` <span class="muted">(${Number(l.size)})</span>` : ''}</td>` +
        `<td>${esc(l.sender || '')}</td><td class="muted">${esc(dt(l.lastAt || l.at))}</td>` +
        `<td><button class="joinbtn" data-code="${esc(l.code)}">הצטרף ופרסם</button></td></tr>`;
    }).join('');
    const chip = (key, label, count) => `<a class="chip${only === key ? ' on' : ''}" href="/links?token=__TOKEN__${q ? `&q=${encodeURIComponent(q)}` : ''}${key ? `&only=${key}` : ''}">${label}${count != null ? ` (${count})` : ''}</a>`;
    const html = `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>קישורים — ניהול הבוט</title>
<style>
:root{--bg:#0b141a;--panel:#111b21;--head:#202c33;--line:#222d34;--green:#00a884;--text:#e9edef;--muted:#8696a0}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
.wrap{max-width:1200px;margin:0 auto;padding:18px}
h1{font-size:20px;margin:0 0 4px}h2{font-size:16px;margin:26px 0 8px;color:#cfe9e2}
.sub{color:var(--muted);font-size:13px;margin-bottom:14px}
form{display:flex;gap:8px;margin-bottom:10px}
input[type=search]{flex:1;background:var(--head);border:0;border-radius:10px;padding:10px 14px;color:var(--text);outline:none}
button{background:var(--green);border:0;border-radius:10px;padding:10px 18px;color:#04231c;font-weight:600;cursor:pointer}
a{color:#53bdeb;text-decoration:none;word-break:break-all}
.chips{display:flex;gap:8px;margin:10px 0;flex-wrap:wrap}
.chip{background:var(--head);color:var(--muted);border-radius:18px;padding:6px 14px;font-size:13px}
.chip.on{background:#0a332c;color:#25d366}
table{width:100%;border-collapse:collapse;background:var(--panel);border-radius:12px;overflow:hidden}
th,td{padding:10px 12px;text-align:right;border-bottom:1px solid var(--line);font-size:14px;vertical-align:top}
th{background:var(--head);font-weight:600;color:#cfe9e2}
tr:last-child td{border-bottom:0}.muted{color:var(--muted);white-space:nowrap}
.joinbtn{background:var(--head);color:#25d366;border:1px solid #0a332c;border-radius:9px;padding:6px 12px;font-size:13px;cursor:pointer;white-space:nowrap}
.joinbtn:disabled{opacity:.6;cursor:default}
</style></head><body><div class="wrap">
<h1>🔗 קישורים</h1>
<div class="sub">כל הקישורים של הקבוצות שהבוט נמצא בהן, וכל קישור קבוצה שנשלח בצ'אט.</div>
<form method="get" action="/links"><input type="search" name="q" placeholder="חיפוש לפי שם קבוצה / קישור / שולח" value="${esc(q)}">
<input type="hidden" name="token" value="__TOKEN__"><button type="submit">חיפוש</button></form>
<h2>📇 קישורי ההזמנה של הקבוצות שלי — ${mine.withLink}/${mine.total}</h2>
<table><thead><tr><th>קבוצה</th><th>חברים</th><th>קישור הזמנה</th><th></th></tr></thead>
<tbody>${mineRows || '<tr><td colspan="4" class="muted">עוד לא נאספו — הבוט מסנכרן 8 קבוצות בדקה</td></tr>'}</tbody></table>
<h2>💬 קישורים שנשלחו בצ'אט — ${shared.total}</h2>
<div class="chips">${chip('', 'הכל', shared.total)}${chip('valid', '✅ תקינים', shared.valid)}${chip('dead', '❌ פגי תוקף', shared.dead)}${chip('unknown', '⏳ לא נבדקו', shared.unknown)}</div>
<table><thead><tr><th>קישור</th><th>קבוצה</th><th>שולח</th><th>מתי</th><th></th></tr></thead>
<tbody>${sharedRows || '<tr><td colspan="5" class="muted">אין קישורים בסינון הזה</td></tr>'}</tbody></table>
<p class="muted"><a href="/?token=__TOKEN__">→ חזרה לפאנל</a></p>
</div>
<script>
document.querySelectorAll('.joinbtn').forEach((b) => {
  b.addEventListener('click', async () => {
    const code = b.dataset.code;
    if (!code) return;
    b.disabled = true;
    b.textContent = 'מצטרף…';
    try {
      const r = await fetch('/api/link-join?token=__TOKEN__', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
      const j = await r.json();
      b.textContent = j.ok ? '✅ יתווסף בעוד דקה' : ('❌ ' + (j.error || 'שגיאה'));
    } catch {
      b.textContent = '❌ שגיאה';
    }
  });
});
</script>
</body></html>`;
    return send(res, 200, html.replaceAll('__TOKEN__', TOKEN), 'text/html');
  }
  if (url.pathname === '/api/link-join' && req.method === 'POST') {
    const b = await readBody(req);
    const code = String(b.code || '').trim();
    if (!code) return send(res, 400, { ok: false, error: 'code' });
    pushOp({ op: 'joinPublish', code, jid: `invite:${code}` });
    return send(res, 200, { ok: true, note: 'מצטרף בתוך דקה ומוסיף ליעדי הפרסום' });
  }

  if (url.pathname === '/api/links') {
    if (!auth(req, url)) return send(res, 401, { ok: false });
    try {
      const v = await import('./linkvault.js');
      const q = url.searchParams.get('q') || '';
      return send(res, 200, { ok: true, ...v.listLinks({ q, only: url.searchParams.get('only') || '', limit: 1000 }), mine: v.listGroupInvites({ q }) });
    } catch (e) {
      return send(res, 200, { ok: false, error: String((e && e.message) || e).slice(0, 120) });
    }
  }
  if (!url.pathname.startsWith('/api/')) return send(res, 404, { ok: false });
  if (!auth(req, url)) return send(res, 401, { ok: false, error: 'auth' });

  if (url.pathname === '/api/state') {
    const s = store();
    const allowed = allowedGroups();
    const merged = {};
    for (const [jid, g] of Object.entries(s.groups || {})) {
      if (!jid.endsWith('@g.us')) continue; // רק קבוצות — בלי צ'אטים פרטיים
      merged[jid] = g;
    }
    const liveSet = new Set(Object.keys(s.knownGroups || {}));
    for (const [jid, k] of Object.entries(s.knownGroups || {})) {
      if (!merged[jid]) {
        merged[jid] = { subject: k.subject || '', toggles: {}, linkAllow: [], warns: {}, muted: [], rules: '', welcomeText: '' };
      } else if (!merged[jid].subject && k.subject) {
        merged[jid] = { ...merged[jid], subject: k.subject };
      }
    }
    const groups = Object.entries(merged).map(([jid, g]) => {
      const log = (s.chatLog && s.chatLog[jid]) || [];
      const lastName = log.length ? (log[log.length - 1].name || '') : '';
      return {
        jid,
        subject: g.subject || '',
        name: lastName,
        live: liveSet.has(jid),
        toggles: g.toggles || {},
        linkAllow: g.linkAllow || [],
        warns: g.warns || {},
        warnsCount: Object.keys(g.warns || {}).length,
        muted: g.muted || [],
        rules: g.rules || '',
        features: g.features || {},
        welcomeText: g.welcomeText || '',
        msgs: log.length,
        lastMsg: log.length ? log[log.length - 1].time : 0,
      };
    }).sort((a, b) => b.lastMsg - a.lastMsg);
    const knownGroups = Object.entries(s.knownGroups || {}).map(([jid, k]) => ({
      jid,
      subject: k.subject || '',
      at: k.at || 0,
      allowed: allowed.length === 0 || allowed.includes(jid),
    })).sort((a, b) => String(a.subject).localeCompare(String(b.subject), 'he'));
    const seenJids = new Set();
    const privates = [];
    for (const [jid, log] of Object.entries(s.chatLog || {})) {
      if (jid.endsWith('@g.us')) continue;
      seenJids.add(jid);
      const last = (log || []).slice(-1)[0] || {};
      const g = (s.groups || {})[jid] || {};
      privates.push({
        jid,
        name: last.name || (g.names && Object.values(g.names)[0]) || '',
        msgs: (log || []).length,
        lastMsg: last.time || 0,
        muted: !!(g.botMutedUntil && g.botMutedUntil > Date.now()),
      });
    }
    // צ'אטים בלי הודעות טקסט (מדיה בלבד) — מהשמות השמורים
    for (const [jid, g] of Object.entries(s.groups || {})) {
      if (jid.endsWith('@g.us') || seenJids.has(jid)) continue;
      const names = Object.values(g.names || {});
      privates.push({
        jid,
        name: names[0] || '',
        msgs: 0,
        lastMsg: 0,
        muted: !!(g.botMutedUntil && g.botMutedUntil > Date.now()),
      });
    }
    privates.sort((a, b) => b.lastMsg - a.lastMsg);
    return send(res, 200, { ok: true, groups, knownGroups, dealGroups: listGroups(), privates, allowedGroups: allowed, tagBroadcast: tagBroadcastCfg(), publish: publishCfg(), ads: adsStatus(), deals: dealsStatus(), statuses: statusStatus(), dealTargets: getDealTargets(), bot: botStatus(), now: Date.now() });
  }

  if (url.pathname === '/api/tag-broadcast' && req.method === 'POST') {
    const b = await readBody(req);
    const enabled = b.enabled !== false;
    const targets = Array.isArray(b.targets)
      ? [...new Set(b.targets.map((s) => String(s || '').trim()).filter((s) => s.endsWith('@g.us')))]
      : [];
    writeTB({ enabled, targets });
    return send(res, 200, { ok: true, tagBroadcast: { enabled, targets } });
  }

  // 📣 קבוצת פרסום: שינוי חד-קבוצתי (source/target) או הגדרות כלליות (enabled/gapSec). נכנס לתוקף מיד, בלי הפעלה מחדש.
  if (url.pathname === '/api/publish' && req.method === 'POST') {
    const b = await readBody(req);
    const cur = publishCfg();
    let sources = cur.sources, targets = cur.targets;
    const jid = String(b.jid || '').trim();
    if (jid.endsWith('@g.us')) {
      if (b.source !== undefined) {
        sources = b.source ? [...new Set([...sources, jid])] : sources.filter((x) => x !== jid);
        if (b.source) targets = targets.filter((x) => x !== jid); // מקור לא יכול להיות גם יעד
      }
      if (b.target !== undefined) {
        targets = b.target ? [...new Set([...targets, jid])] : targets.filter((x) => x !== jid);
        if (b.target) sources = sources.filter((x) => x !== jid);
      }
    }
    const patch = { sources, targets };
    if (b.publishEnabled !== undefined) patch.publishEnabled = b.publishEnabled !== false;
    if (b.gapSec !== undefined) patch.gapSec = Math.min(60, Math.max(1, Number(b.gapSec) || 3));
    writeTB(patch);
    return send(res, 200, { ok: true, publish: publishCfg() });
  }

  if (url.pathname === '/api/publish-send' && req.method === 'POST') {
    const b = await readBody(req);
    const text = String(b.text || '').trim();
    if (!text) return send(res, 400, { ok: false, error: 'ריק' });
    pushOp({ op: 'publishText', text });
    return send(res, 200, { ok: true, note: 'נשלח לתור — יישום עד דקה' });
  }

  if (url.pathname === '/api/ads' && req.method === 'POST') {
    const b = await readBody(req);
    const patch = {};
    if (b.enabled !== undefined) patch.enabled = b.enabled !== false;
    if (Array.isArray(b.categories)) patch.categories = b.categories.map((s) => String(s || '').trim()).filter(Boolean);
    if (b.intervalMinutes !== undefined) patch.intervalMinutes = Number(b.intervalMinutes) || 180;
    if (b.maxPerDay !== undefined) patch.maxPerDay = Number(b.maxPerDay) || 3;
    if (b.productsPerAd !== undefined) patch.productsPerAd = Number(b.productsPerAd) || 3;
    if (Array.isArray(b.activeHours) && b.activeHours.length >= 2) patch.activeHours = [Number(b.activeHours[0]) || 0, Number(b.activeHours[1]) || 24];
    if (b.header !== undefined) patch.header = String(b.header || '');
    if (b.footer !== undefined) patch.footer = String(b.footer || '');
    if (Array.isArray(b.customAds)) patch.customAds = b.customAds;
    saveAdsConfig(patch);
    return send(res, 200, { ok: true, ads: adsStatus() });
  }

  // 📲 סטטוסים: ערוצי יוטיוב, שעות העלאה, אורך מקסימלי. הבוט קורא את ההגדרות מחדש בכל דקה.
  if (url.pathname === '/api/statuses' && req.method === 'POST') {
    const b = await readBody(req);
    const patch = {};
    if (b.enabled !== undefined) patch.enabled = b.enabled !== false;
    if (Array.isArray(b.channels)) patch.channels = b.channels;
    if (b.signup !== undefined) patch.signup = b.signup !== false;
    if (b.audienceMode !== undefined) patch.audienceMode = b.audienceMode;
    if (b.perDay !== undefined) patch.perDay = b.perDay;
    if (b.from !== undefined) patch.from = b.from;
    if (b.to !== undefined) patch.to = b.to;
    if (b.maxSeconds !== undefined) patch.maxSeconds = b.maxSeconds;
    saveStatusCfg(patch);
    return send(res, 200, { ok: true, statuses: statusStatus() });
  }
  if (url.pathname === '/api/statuses-send' && req.method === 'POST') {
    fs.writeFileSync(NOW_FLAG, String(Date.now()));
    return send(res, 200, { ok: true, statuses: statusStatus(), note: 'הבוט יעלה סטטוס תוך דקה' });
  }

  if (url.pathname === '/api/ads-send' && req.method === 'POST') {
    pushOp({ op: 'sendAd' });
    return send(res, 200, { ok: true, note: 'נשלח — הבוט מיישם עד דקה' });
  }

  if (url.pathname === '/api/deals' && req.method === 'POST') {
    const b = await readBody(req);
    const patch = {};
    if (b.enabled !== undefined) patch.enabled = b.enabled !== false;
    if (b.maxPrice !== undefined) patch.maxPrice = Number(b.maxPrice) || 50;
    if (b.intervalMinutes !== undefined) patch.intervalMinutes = Number(b.intervalMinutes) || 240;
    if (b.maxPerDay !== undefined) patch.maxPerDay = Number(b.maxPerDay) || 2;
    if (Array.isArray(b.activeHours) && b.activeHours.length >= 2) {
      patch.activeHours = [Number(b.activeHours[0]) || 0, Number(b.activeHours[1]) || 24];
    }
    if (Array.isArray(b.queries)) patch.queries = b.queries.map((q) => String(q || '').trim()).filter(Boolean);
    if (b.header !== undefined) patch.header = String(b.header || '');
    if (b.footer !== undefined) patch.footer = String(b.footer || '');
    if (b.sendDelayMs !== undefined) patch.sendDelayMs = Number(b.sendDelayMs) || 2500;
    saveDealsConfig(patch);
    if (Array.isArray(b.targets)) {
      saveDealTargets({ targets: b.targets, enabled: b.targetsEnabled !== false });
    } else if (b.targetsEnabled !== undefined) {
      saveDealTargets({ enabled: b.targetsEnabled !== false });
    }
    return send(res, 200, { ok: true, deals: dealsStatus(), dealTargets: getDealTargets() });
  }

  if (url.pathname === '/api/deals-send' && req.method === 'POST') {
    pushOp({ op: 'sendDeal' });
    return send(res, 200, { ok: true, note: 'נשלח — הבוט מיישם עד דקה' });
  }

  if (url.pathname === '/api/deals-preview' && req.method === 'POST') {
    try {
      const r = await previewDeal();
      return send(res, 200, { ok: true, ...r });
    } catch (e) {
      return send(res, 200, { ok: false, error: String(e?.message || e) });
    }
  }

  if (url.pathname === '/api/op' && req.method === 'POST') {
    const b = await readBody(req);
    if (!b.op || !b.jid) return send(res, 400, { ok: false, error: 'op+jid' });
    pushOp(b);
    return send(res, 200, { ok: true, note: 'יישום עד דקה' });
  }

  if (url.pathname === '/api/allowed' && req.method === 'POST') {
    const b = await readBody(req);
    const jid = String(b.jid || '').trim();
    if (!jid) return send(res, 400, { ok: false });
    let env = fs.readFileSync(ENVF, 'utf-8');
    const m = env.match(/^ALLOWED_GROUPS=(.*)$/m);
    let list = (m ? m[1] : '').split(',').map((x) => x.trim()).filter(Boolean);
    if (b.action === 'add' && !list.includes(jid)) list.push(jid);
    if (b.action === 'remove') list = list.filter((x) => x !== jid);
    env = env.replace(/^ALLOWED_GROUPS=.*$/m, `ALLOWED_GROUPS=${list.join(',')}`);
    fs.writeFileSync(ENVF, env);
    exec('sudo -n systemctl restart wa-multibot');
    return send(res, 200, { ok: true, allowedGroups: list, note: 'הבוט מופעל מחדש' });
  }

  if (url.pathname === '/api/logs') {
    exec('sudo -n journalctl -u wa-multibot --since "30 min ago" --no-pager 2>&1 | tail -80', (e, out) => {
      send(res, 200, { ok: true, logs: String(out || '').slice(-8000) }, 'application/json');
    });
    return;
  }

  if (url.pathname === '/api/restart' && req.method === 'POST') {
    exec('sudo -n systemctl restart wa-multibot');
    return send(res, 200, { ok: true });
  }

  return send(res, 404, { ok: false });
});

server.listen(PORT, HOST, () => {
  console.log(`🖥️ admin panel: http://${HOST}:${PORT}/?token=${TOKEN ? '***' : 'NOT-SET'}`);
});

const PAGE = `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>ניהול הבוט 🤖</title>
<style>
body{font-family:system-ui;background:#0f1419;color:#e7e9ea;margin:0;padding:16px}
h1{font-size:20px}h2{font-size:16px;margin:18px 0 8px;color:#1d9bf0}
.card{background:#15202b;border-radius:12px;padding:12px;margin:8px 0}
select,input[type=text],textarea{width:100%;padding:8px;margin:4px 0;border-radius:8px;border:1px solid #333;background:#0f1419;color:#e7e9ea}
button{background:#1d9bf0;color:#fff;border:0;border-radius:8px;padding:8px 14px;margin:4px;cursor:pointer}
button.red{background:#f4212e}button.green{background:#00ba7c}button.gray{background:#333}
.row{display:flex;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px solid #222}
.switch{transform:scale(1.4)}
.small{font-size:12px;color:#8899a6}.mono{font-family:monospace;font-size:12px}
pre{background:#000;padding:8px;border-radius:8px;max-height:220px;overflow:auto;font-size:11px;direction:ltr;text-align:left}
.warn{background:#2a1500;border-radius:8px;padding:6px;margin:4px 0;font-size:13px}
</style></head><body>
<h1>🤖 ניהול הבוט</h1>
<div class="card"><h2>📱 חיבור לוואטסאפ</h2>
<div id="botStatus" class="small">בודק...</div>
<div id="qrWrap" style="display:none;text-align:center;margin-top:8px">
<img id="qrImg" alt="QR" style="width:260px;max-width:100%;border-radius:12px;background:#fff;padding:6px">
<div class="small">סרוק בוואטסאפ → מכשירים מקושרים → קשר מכשיר</div>
</div>
<div style="margin-top:8px"><button class="green" onclick="restart()">🔄 הפעל בוט מחדש</button>
<button class="gray" onclick="load()">רענן סטטוס</button></div>
<div class="small" id="botMeta" style="margin-top:6px"></div></div>
<div class="card"><label>קבוצה:</label><select id="g"></select>
<div class="small" id="ginfo"></div></div>
<div class="card"><h2>🛡️ מסננים</h2><div id="toggles"></div>
<label>🔗 דומיינים מותרים (פסיקים):</label><input type="text" id="linkAllow" dir="ltr" placeholder="youtube.com, facebook.com">
<button onclick="saveLinkAllow()">שמור דומיינים</button></div>
<div class="card"><h2>🧩 פיצ׳רים (וי = פעיל)</h2><div id="features"></div>
<div class="row"><button class="green" onclick="featuresAll(true)">הכל פעיל ✅</button><button class="red" onclick="featuresAll(false)">הכל כבוי</button></div></div>
<div class="card"><h2>⚠️ אזהרות (<span id="wcount">0</span>)</h2><div id="warns"></div>
<button class="red" onclick="op({op:'clearWarns'},'נוקו כל האזהרות')">נקה הכל</button></div>
<div class="card"><h2>🔇 מושתקים</h2><div id="muted"></div>
<input type="text" id="muteUser" dir="ltr" placeholder="user@lid / phone@s.whatsapp.net">
<button onclick="op({op:'mute',user:v('muteUser')},'הושתק')">השתק</button>
<button onclick="op({op:'unmute',user:v('muteUser')},'שוחרר')">שחרר</button></div>
<div class="card"><h2>📜 חוקים + 👋 ברוכים</h2>
<input type="text" id="rules" placeholder="חוקי הקבוצה...">
<button onclick="op({op:'rules',text:v('rules')},'נשמר')">שמור חוקים</button>
<input type="text" id="welcome" placeholder="הודעת ברוכים הבאים...">
<button onclick="op({op:'welcome',text:v('welcome')},'נשמר')">שמור ברכה</button></div>
<div class="card"><h2>💬 צ׳אטים פרטיים — כיבוי/הדלקה</h2><input type="text" id="psearch" placeholder="חיפוש שם/מספר..." oninput="renderPrivates()"><div id="privates"></div></div>
<div class="card"><h2>👥 קבוצות מורשות</h2>
<div class="small">כל הקבוצות שהבוט חבר בהן (נסרק אוטומטית) — אישור בלחיצה, בלי להעתיק מזהים:</div>
<div id="known"></div>
<div class="small">הוספה ידנית:</div>
<input type="text" id="newGroup" dir="ltr" placeholder="1203...@g.us">
<button class="green" onclick="allowed('add')">הוסף + הפעל מחדש</button>
<div id="allowed"></div></div>
<div class="card"><h2>🎯 קבוצות לפרסום</h2>
<div class="small">בחר כאן את הקבוצות שאליהן ישלחו הפרסומות (רק קבוצות שמנהליהן אישרו). הפקודה <b>!פרסום &lt;טקסט&gt;</b> בקבוצת הניהול שולחת הודעה חד-פעמית לכל הקבוצות המסומנות.</div>
<div class="row"><span>פעיל</span><input type="checkbox" class="switch" id="tbOn"></div>
<div id="tbList"></div>
<button class="green" onclick="saveTB()">שמור קבוצות פרסום</button>
<div class="small" id="tbInfo"></div></div>
<div class="card"><h2>📣 פרסומות אוטומטיות</h2>
<div class="small">שולח פרסומות בפרקי זמן קבועים לקבוצות המסומנות למעלה. מוצרים אוטומטיים מ-AliExpress עם קישורי שותפים (הגדר ALI_TAG ב-.env כדי להרוויח), או פרסומות ידניות. כבוי כברירת מחדל — הפעל בכוונה.</div>
<div class="row"><span>פעיל</span><input type="checkbox" class="switch" id="adsOn"></div>
<div class="small">קטגוריות (שורה לכל אחת):</div>
<textarea id="adsCats" rows="3"></textarea>
<div class="row"><span>מרווח בין פרסומות (דק׳)</span><input type="number" id="adsInterval" min="15" style="width:90px"></div>
<div class="row"><span>מקסימום פרסומות ביום</span><input type="number" id="adsMax" min="1" style="width:90px"></div>
<div class="row"><span>מוצרים בפרסומת</span><input type="number" id="adsProducts" min="1" max="6" style="width:90px"></div>
<div class="row"><span>שעות פעילות</span><input type="number" id="adsFrom" min="0" max="23" style="width:70px"> עד <input type="number" id="adsTo" min="0" max="24" style="width:70px"></div>
<div class="row"><span>כותרת</span><input type="text" id="adsHeader"></div>
<div class="row"><span>שורת סיום</span><input type="text" id="adsFooter"></div>
<div class="small">פרסומות ידניות (שורה = פרסומת). אם יש כאן תוכן — הוא עוקף את המוצרים האוטומטיים:</div>
<textarea id="adsCustom" rows="3"></textarea>
<button class="green" onclick="saveAds()">שמור הגדרות פרסום</button>
<button onclick="sendAds()">שלח עכשיו</button>
<div class="small" id="adsInfo"></div></div>
<div class="card"><h2>🛒 דילים אוטומטיים — AliExpress</h2>
<div class="small">שולח מוצר אקראי עד תקרת מחיר לקבוצות שנבחרו. הבחירה כאן נשמרת ולא דורשת הפעלה מחדש. הפקודות <b>!דילים</b> זמינות גם בקבוצת הניהול.</div>
<div class="row"><span>פעיל</span><input type="checkbox" class="switch" id="dealsOn"></div>
<div class="row"><span>תקרת מחיר (₪)</span><input type="number" id="dealsMaxPrice" min="1" max="5000" style="width:100px"></div>
<div class="row"><span>מרווח (דק׳)</span><input type="number" id="dealsInterval" min="15" max="1440" style="width:90px"></div>
<div class="row"><span>מקסימום ביום</span><input type="number" id="dealsMaxPerDay" min="1" max="20" style="width:90px"></div>
<div class="row"><span>שעות פעילות</span><input type="number" id="dealsFrom" min="0" max="23" style="width:70px"> עד <input type="number" id="dealsTo" min="0" max="24" style="width:70px"></div>
<div class="row"><span>כותרת</span><input type="text" id="dealsHeader"></div>
<div class="row"><span>שורת סיום</span><input type="text" id="dealsFooter"></div>
<div class="small">שאילתות חיפוש (שורה לכל אחת) — מחפש בכל אחת ובוחר מוצר אקראי:</div>
<textarea id="dealsQueries" rows="4"></textarea>
<div class="row"><span>שליחה לקבוצות</span><input type="checkbox" class="switch" id="dealsTargetsOn"></div>
<div class="small">בחר קבוצות (✅ = יקבלו דילים):</div>
<div id="dealsTargets" style="max-height:300px;overflow:auto"></div>
<button class="green" onclick="saveDeals()">שמור דילים</button>
<button onclick="sendDeals()">שלח דיל עכשיו</button>
<button class="gray" onclick="previewDeals()">תצוגה מקדימה</button>
<div class="small" id="dealsInfo"></div>
<pre id="dealsPreview" style="display:none"></pre></div>
<div class="card"><h2>📋 לוג</h2><button onclick="logs()">רענן</button>
<button class="gray" onclick="restart()">הפעל בוט מחדש</button><pre id="log"></pre></div>
<script>
const T='__TOKEN__';
const api=(p,o)=>fetch(p+(p.includes('?')?'&':'?')+'token='+T,o).then(r=>r.json());
const v=id=>document.getElementById(id).value.trim();
let S=null,cur=null;
const TOGGLES=[['antilink','🔗 הסרת קישורים (3=העפה)'],['antispam','🌊 אנטי-ספאם'],['anticurse','🤬 קללות'],['antiSticker','🧷 הסרת סטיקרים'],['welcome','👋 ברוכים'],['autoSticker','⭐ אוטו-סטיקר'],['autoTranslate','🌐 תרגום'],['autoTranscribe','🎙️ תמלול אוטומטי'],['onlyTranscribe','🔒 תמלול בלבד'],['morning','🌅 בוקר-טוב'],['rates','💹 שערים'],['brief','📰 בריף']];
const FEATURES=[['chat','💬 צ׳אט AI'],['image','🎨 תמונות'],['song','🎵 שירים'],['video','🎬 סרטונים והורדות'],['sticker','⭐ סטיקרים'],['tts','🔊 הקראה ותמלול'],['info','🌤️ מידע'],['qr','🔳 ברקוד'],['games','🎮 משחקים'],['fun','😂 כיף'],['bg','🖼️ רקעים'],['site','🌐 אתרים'],['tools','⏰ כלי קבוצה'],['shop','🛒 קניות']];
async function load(){S=await api('/api/state');const g=document.getElementById('g');
g.innerHTML=S.groups.map(x=>'<option value="'+x.jid+'">'+(x.live?'🟢 ':'⚪ ')+esc(x.subject||x.name||x.jid)+' ('+x.msgs+')</option>').join('');
if(!cur&&S.groups[0])cur=S.groups[0].jid;g.value=cur;render();
const a=document.getElementById('allowed');
a.innerHTML=(S.knownGroups||[]).map(k=>'<div class="row"><span>'+esc(k.subject||k.jid)+'<br><span class="mono">'+k.jid+'</span></span>'+(k.allowed?'<button class="red" onclick="allowed(\\'remove\\',\\''+k.jid+'\\')">הסר</button>':'<button class="green" onclick="allowed(\\'add\\',\\''+k.jid+'\\')">אשר ✅</button>')+'</div>').join('')||'<span class="small">אין עדיין (סריקה פעם בשעה)</span>';
a.innerHTML+='<div class="small">ידני ('+S.allowedGroups.length+'):</div>'+S.allowedGroups.filter(j=>!(S.knownGroups||[]).some(k=>k.jid===j)).map(j=>'<div class="row"><span class="mono">'+j+'</span><button class="red" onclick="allowed(\\'remove\\',\\''+j+'\\')">הסר</button></div>').join('')||'';renderBot(S.bot||{});renderTB();renderAds();renderDeals();}
function renderBot(B){B=B||{};const st=B.state||'unknown';
const names={connected:'מחובר לוואטסאפ ✅',qr:'ממתין לסריקת QR 📷',connecting:'מתחבר...',reconnecting:'מתחבר מחדש...',logged_out:'מנותק — נדרש QR ⛔',unknown:'מצב לא ידוע ❓'};
let line=names[st]||st;if(B.stale&&st==='connected')line='הבוט לא מדווח (אין דופק) ⚠️';
document.getElementById('botStatus').innerHTML='<b>'+esc(line)+'</b>'+(B.userName?' · '+esc(B.userName):'')+(B.user?'<br><span class="mono" dir="ltr">'+esc(B.user)+'</span>':'');
const qr=document.getElementById('qrWrap');if(st==='qr'){qr.style.display='block';document.getElementById('qrImg').src='/qr.png?token='+encodeURIComponent(T)+'&t='+Date.now();}else{qr.style.display='none';}
const parts=[];if(B.connectedAt)parts.push('מחובר מאז: '+new Date(B.connectedAt).toLocaleString('he-IL'));if(B.heartbeatAge!=null)parts.push('דופק: לפני '+B.heartbeatAge+' שנ׳');if(B.uptime)parts.push('זמן ריצה: '+Math.floor(B.uptime/3600)+'ש׳ '+Math.floor((B.uptime%3600)/60)+'ד׳');if(B.error)parts.push('שגיאה: '+B.error);
document.getElementById('botMeta').textContent=parts.join(' · ');}
function renderTB(){const TB=S.tagBroadcast||{enabled:true,targets:[]};const ts=TB.targets||[];
document.getElementById('tbOn').checked=TB.enabled!==false;
document.getElementById('tbList').innerHTML=(S.knownGroups||[]).map(k=>'<div class="row"><span>'+esc(k.subject||k.jid)+'<br><span class="mono">'+k.jid+'</span></span><input type="checkbox" class="switch tbj" data-jid="'+k.jid+'"'+(ts.indexOf(k.jid)>=0?' checked':'')+'></div>').join('')||'<span class="small">אין עדיין קבוצות מוכרות (סריקה פעם בשעה)</span>';
document.getElementById('tbInfo').textContent='מסומנות לפרסום: '+ts.length;}
async function saveTB(){const ts=[];document.querySelectorAll('.tbj').forEach(i=>{if(i.checked)ts.push(i.dataset.jid);});
const r=await api('/api/tag-broadcast',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({enabled:document.getElementById('tbOn').checked,targets:ts})});
if(!r.ok){alert('שגיאה');return;}
alert('נשמר: '+ts.length+' קבוצות לפרסום');await load();}
function renderAds(){const A=S.ads||{};
document.getElementById('adsOn').checked=!!A.enabled;
document.getElementById('adsCats').value=(A.categories||[]).join('\\n');
document.getElementById('adsInterval').value=A.intervalMinutes||180;
document.getElementById('adsMax').value=A.maxPerDay||3;
document.getElementById('adsProducts').value=A.productsPerAd||3;
document.getElementById('adsFrom').value=(A.activeHours||[9,22])[0];
document.getElementById('adsTo').value=(A.activeHours||[9,22])[1];
document.getElementById('adsHeader').value=A.header||'';
document.getElementById('adsFooter').value=A.footer||'';
document.getElementById('adsCustom').value=(A.customAds||[]).map(a=>a.text).join('\\n');
const last=A.lastPostAt?new Date(A.lastPostAt).toLocaleString('he-IL'):'אף פעם';
document.getElementById('adsInfo').textContent='קבוצות: '+(A.targetCount||0)+' · נשלח היום: '+(A.todayCount||0)+'/'+(A.maxPerDay||3)+' · אחרון: '+last;}
async function saveAds(){const cats=document.getElementById('adsCats').value.split('\\n').map(s=>s.trim()).filter(Boolean);
const custom=document.getElementById('adsCustom').value.split('\\n').map(s=>s.trim()).filter(Boolean).map(t=>({text:t}));
const body={enabled:document.getElementById('adsOn').checked,categories:cats,customAds:custom,
intervalMinutes:+document.getElementById('adsInterval').value||180,
maxPerDay:+document.getElementById('adsMax').value||3,
productsPerAd:+document.getElementById('adsProducts').value||3,
activeHours:[+document.getElementById('adsFrom').value||0,+document.getElementById('adsTo').value||24],
header:document.getElementById('adsHeader').value,
footer:document.getElementById('adsFooter').value};
const r=await api('/api/ads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
if(!r.ok){alert('שגיאה');return;}alert('הגדרות הפרסום נשמרו');await load();}
async function sendAds(){if(!confirm('לשלוח פרסומת עכשיו לכל הקבוצות המסומנות?'))return;
const r=await api('/api/ads-send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({})});
alert(r.ok?'נשלח — הבוט מיישם עד דקה':'שגיאה');}
function renderDeals(){const D=S.deals||{};const T=S.dealTargets||{enabled:true,targets:[]};const ts=T.targets||[];
document.getElementById('dealsOn').checked=D.enabled!==false;
document.getElementById('dealsMaxPrice').value=D.maxPrice||50;
document.getElementById('dealsInterval').value=D.intervalMinutes||240;
document.getElementById('dealsMaxPerDay').value=D.maxPerDay||2;
document.getElementById('dealsFrom').value=(D.activeHours||[9,23])[0];
document.getElementById('dealsTo').value=(D.activeHours||[9,23])[1];
document.getElementById('dealsHeader').value=D.header||'';
document.getElementById('dealsFooter').value=D.footer||'';
document.getElementById('dealsQueries').value=(D.queries||[]).join('\\n');
document.getElementById('dealsTargetsOn').checked=T.enabled!==false;
document.getElementById('dealsTargets').innerHTML=(S.dealGroups||S.knownGroups||[]).map(k=>'<div class="row"><span>'+esc(k.subject||k.jid)+'<br><span class="mono">'+k.jid+'</span></span><input type="checkbox" class="switch dtj" data-jid="'+k.jid+'"'+(ts.indexOf(k.jid)>=0?' checked':'')+'></div>').join('')||'<span class="small">אין קבוצות חיות (רענון פעם ב-6 שעות)</span>';
const last=D.lastPostAt?new Date(D.lastPostAt).toLocaleString('he-IL'):'אף פעם';
const err=D.lastError?' · שגיאה: '+D.lastError:'';
document.getElementById('dealsInfo').textContent='קבוצות: '+ts.length+' · נשלח היום: '+(D.todayCount||0)+'/'+(D.maxPerDay||2)+' · אחרון: '+last+err;}
async function saveDeals(){const ts=[];document.querySelectorAll('.dtj').forEach(i=>{if(i.checked)ts.push(i.dataset.jid);});
const queries=document.getElementById('dealsQueries').value.split('\\n').map(s=>s.trim()).filter(Boolean);
const body={enabled:document.getElementById('dealsOn').checked,maxPrice:+document.getElementById('dealsMaxPrice').value||50,
intervalMinutes:+document.getElementById('dealsInterval').value||240,maxPerDay:+document.getElementById('dealsMaxPerDay').value||2,
activeHours:[+document.getElementById('dealsFrom').value||0,+document.getElementById('dealsTo').value||24],
queries:queries,header:document.getElementById('dealsHeader').value,footer:document.getElementById('dealsFooter').value,
targets:ts,targetsEnabled:document.getElementById('dealsTargetsOn').checked};
const r=await api('/api/deals',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
if(!r.ok){alert('שגיאה');return;}alert('הגדרות הדילים נשמרו ('+ts.length+' קבוצות)');await load();}
async function sendDeals(){if(!confirm('לשלוח דיל אקראי עכשיו לכל הקבוצות המסומנות?'))return;
const r=await api('/api/deals-send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({})});
alert(r.ok?'נשלח — הבוט מיישם עד דקה':'שגיאה');}
async function previewDeals(){const box=document.getElementById('dealsPreview');box.style.display='block';box.textContent='מביא מוצר לדוגמה...';
const r=await api('/api/deals-preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({})});
if(!r.ok){box.textContent='שגיאה: '+(r.error||'לא נמצא מוצר');return;}
box.textContent=(r.caption||'')+'\\n\\n(קישור לתמונה: '+(r.product&&r.product.img||'')+')';}
function esc(s){return String(s||'').replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));}
function G(){return S.groups.find(x=>x.jid===cur)||{};}
function renderPrivates(){const q=(document.getElementById('psearch').value||'').trim();document.getElementById('privates').innerHTML=(S.privates||[]).filter(p=>!q||(p.name||'').includes(q)||p.jid.includes(q)).map(p=>'<div class="row"><span>'+esc(p.name||p.jid)+'<br><span class="mono">'+p.jid+'</span></span>'+(p.muted?'<button class="green" onclick="privOp(\\''+p.jid+'\\',\\'unmuteChat\\')">הדלק 🔔</button>':'<button class="red" onclick="privOp(\\''+p.jid+'\\',\\'muteChat\\')">כבה 🔕</button>')+'</div>').join('')||'<span class="small">אין עדיין</span>';}
function render(){const g=G();document.getElementById('ginfo').innerHTML='<span class="mono">'+g.jid+'</span>';
renderPrivates();
document.getElementById('toggles').innerHTML=TOGGLES.map(t=>'<div class="row"><span>'+t[1]+'</span><input type="checkbox" class="switch" '+(g.toggles&&g.toggles[t[0]]?'checked':'')+' onchange="op({op:\\'toggle\\',key:\\''+t[0]+'\\',value:this.checked},\\'נשמר — יישום עד דקה\\')"></div>').join('');
document.getElementById('linkAllow').value=(g.linkAllow||[]).join(', ');
document.getElementById('features').innerHTML=FEATURES.map(f=>{const on=(g.features||{})[f[0]]!==false;return '<div class="row"><span>'+f[1]+'</span><input type="checkbox" class="switch" '+(on?'checked':'')+' onchange="feat(\\''+f[0]+'\\',this.checked)"></div>';}).join('');
document.getElementById('wcount').textContent=Object.keys(g.warns||{}).length;
document.getElementById('warns').innerHTML=Object.entries(g.warns||{}).map(e=>'<div class="warn"><span class="mono">'+e[0]+'</span> — '+e[1]+'/3 <button onclick="op({op:\\'clearWarns\\',user:\\''+e[0]+'\\'},\\'נוקה\\')">נקה</button></div>').join('')||'<span class="small">אין</span>';
document.getElementById('muted').innerHTML=(g.muted||[]).map(u=>'<div class="warn"><span class="mono">'+u+'</span> <button onclick="op({op:\\'unmute\\',user:\\''+u+'\\'},\\'שוחרר\\')">שחרר</button></div>').join('')||'<span class="small">אין</span>';
document.getElementById('rules').value=g.rules||'';document.getElementById('welcome').value=g.welcomeText||'';}
async function op(o,msg){o.jid=o.jid||cur;const r=await api('/api/op',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o)});if(!r.ok){alert('שגיאה');return;}alert((msg||'נשלח')+' — מרענן עד ליישום...');let n=0;const iv=setInterval(async()=>{n++;await load();if(n>=6)clearInterval(iv);},15000);}
async function privOp(jid,op){const r=await api('/api/op',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:op,jid:jid})});alert(r.ok?'בוצע — יישום עד דקה':'שגיאה');const iv=setInterval(async()=>{await load();},15000);setTimeout(()=>clearInterval(iv),90000);}
async function feat(k,val){const g=G();const f=Object.assign({},g.features||{});f[k]=!!val;await op({op:'features',features:f},'נשמר — יישום עד דקה');}
async function featuresAll(val){const f={};FEATURES.forEach(x=>f[x[0]]=!!val);await op({op:'features',features:f},'נשמר — יישום עד דקה');}
async function saveLinkAllow(){await op({op:'linkAllow',domains:v('linkAllow').split(/[,|\\s]+/)},'נשמר');}
async function allowed(act,jid){const j=jid||v('newGroup');if(!j)return;const r=await api('/api/allowed',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:act,jid:j})});alert(r.ok?'בוצע + הפעלה מחדש':'שגיאה');setTimeout(load,20000);}
async function logs(){const r=await api('/api/logs');document.getElementById('log').textContent=r.logs||'';}
async function restart(){if(confirm('להפעיל מחדש?')){await api('/api/restart',{method:'POST'});alert('מופעל מחדש');}}
document.getElementById('g').onchange=e=>{cur=e.target.value;render();};
load();logs();setInterval(load,45000);
</script></body></html>`;
