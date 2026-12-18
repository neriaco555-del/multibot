/**
 * 🔗 כספת קישורים — אוספת קישורי הזמנה לקבוצות וואטסאפ מכל קבוצה שהבוט נמצא בה,
 * גם אם הבוט מושתק/לא פעיל שם. הנתונים ב-links-store.json ונצפים בפאנל הניהול.
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('./links-store.json', import.meta.url));
const STORE = fileURLToPath(new URL('./bot-store.json', import.meta.url));
const INVITE_RE = /(?:https?:\/\/)?chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9]{10,30})/g;

let cache = null;
let dirty = false;

function load() {
  if (cache) return cache;
  try {
    const j = JSON.parse(fs.readFileSync(FILE, 'utf-8'));
    cache = j && typeof j === 'object' ? j : { links: {} };
  } catch {
    cache = { links: {} };
  }
  if (!cache.links || typeof cache.links !== 'object') cache.links = {};
  return cache;
}

let saveTimer = null;
function save() {
  dirty = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.writeFileSync(FILE, JSON.stringify(load()));
      dirty = false;
    } catch (e) {
      console.warn('links store:', String(e?.message || e).slice(0, 100));
    }
  }, 1500);
}

function groupNames() {
  try {
    const s = JSON.parse(fs.readFileSync(STORE, 'utf-8'));
    const out = {};
    for (const [jid, k] of Object.entries(s.knownGroups || {})) out[jid] = k?.subject || '';
    for (const [jid, g] of Object.entries(s.groups || {})) if (!out[jid] && g?.subject) out[jid] = g.subject;
    return out;
  } catch {
    return {};
  }
}

export function extractInvites(text) {
  const out = new Set();
  const s = String(text || '');
  let m;
  INVITE_RE.lastIndex = 0;
  while ((m = INVITE_RE.exec(s))) out.add(m[1]);
  return [...out];
}

/** קולט קישורים מהודעה. מחזיר כמה קישורים חדשים/מעודכנים נשמרו. */
export function captureLinks(fromJid, text, senderName = '', senderJid = '') {
  const codes = extractInvites(text);
  if (!codes.length) return 0;
  const db = load();
  let n = 0;
  for (const code of codes) {
    const key = String(code);
    const cur = db.links[key];
    if (cur) {
      cur.count = (cur.count || 1) + 1;
      cur.lastAt = Date.now();
      if (senderName) cur.lastSender = String(senderName).slice(0, 40);
    } else {
      db.links[key] = {
        code: key,
        url: `https://chat.whatsapp.com/${key}`,
        fromJid: String(fromJid || ''),
        fromName: '',
        sender: String(senderName || '').slice(0, 40),
        senderJid: String(senderJid || ''),
        at: Date.now(),
        lastAt: Date.now(),
        count: 1,
      };
      n++;
    }
  }
  save();
  return n;
}

/** ממלא מההיסטוריה השמורה (chatLog) של כל הקבוצות. */
export function backfillFromStore() {
  let scanned = 0;
  let found = 0;
  try {
    const s = JSON.parse(fs.readFileSync(STORE, 'utf-8'));
    for (const [jid, log] of Object.entries(s.chatLog || {})) {
      if (!jit_isGroup(jid)) continue;
      for (const l of log || []) {
        scanned++;
        const before = Object.keys(load().links).length;
        captureLinks(jid, l?.text || '', l?.name || '', l?.sender || '');
        if (Object.keys(load().links).length > before) found++;
      }
    }
  } catch (e) {
    console.warn('links backfill:', String(e?.message || e).slice(0, 120));
  }
  return { scanned, found, total: Object.keys(load().links).length };
}

const jit_isGroup = (jid) => String(jid || '').endsWith('@g.us');

/** רשימה מסודרת לתצוגה בפאנל. */
export function listLinks({ q = '', limit = 500, only = '' } = {}) {
  const db = load();
  const names = groupNames();
  const needle = String(q || '').trim().toLowerCase();
  const rows = Object.values(db.links).map((l) => ({
    ...l,
    fromName: names[l.fromJid] || l.fromName || l.fromJid,
  }));
  let filtered = needle
    ? rows.filter((r) => `${r.code} ${r.url} ${r.fromName} ${r.sender}`.toLowerCase().includes(needle))
    : rows;
  if (only === 'valid') filtered = filtered.filter((r) => r.valid === true);
  else if (only === 'dead') filtered = filtered.filter((r) => r.valid === false);
  else if (only === 'unknown') filtered = filtered.filter((r) => r.valid === undefined);
  const rank = (r) => (r.valid === true ? 0 : r.valid === false ? 2 : 1);
  filtered.sort((a, b) => (rank(a) - rank(b)) || ((b.lastAt || b.at || 0) - (a.lastAt || a.at || 0)));
  return {
    total: rows.length,
    valid: rows.filter((r) => r.valid === true).length,
    dead: rows.filter((r) => r.valid === false).length,
    unknown: rows.filter((r) => r.valid === undefined).length,
    shown: Math.min(filtered.length, limit),
    links: filtered.slice(0, limit),
  };
}

export function linksCount() {
  return Object.keys(load().links).length;
}

/** מאמת קישורים מול וואטסאפ: שם קבוצה, מספר משתתפים ותוקף. */
export async function validateLinks(sock, { limit = 30, onlyUnknown = true } = {}) {
  const db = load();
  const codes = Object.values(db.links)
    .filter((l) => (onlyUnknown ? l.valid === undefined : true))
    .map((l) => l.code)
    .slice(0, limit);
  let ok = 0;
  let bad = 0;
  for (const code of codes) {
    try {
      const info = await sock.groupGetInviteInfo(code);
      const rec = db.links[code];
      if (rec) {
        rec.valid = !!info?.id;
        rec.subject = String(info?.subject || '').slice(0, 80);
        rec.size = Number(info?.size || 0) || (Array.isArray(info?.participants) ? info.participants.length : 0);
        rec.checkedAt = Date.now();
        if (info?.id) ok++;
        else bad++;
      }
    } catch {
      const rec = db.links[code];
      if (rec) { rec.valid = false; rec.checkedAt = Date.now(); }
      bad++;
    }
    save();
    await new Promise((r) => setTimeout(r, 700));
  }
  return { checked: codes.length, ok, bad, remaining: Object.values(db.links).filter((l) => l.valid === undefined).length };
}

/* ================= 📇 קישורי ההזמנה של הקבוצות שלי ================= */

function groupsStore() {
  const db = load();
  if (!db.groups || typeof db.groups !== 'object') db.groups = {};
  return db.groups;
}

/**
 * מסנכרן את קישור ההזמנה של כל קבוצה שהבוט חבר בה.
 * דורש שהבוט יהיה מנהל בקבוצה (אחרת וואטסאפ לא נותן ליצור קישור).
 */
export async function syncGroupInvites(sock, jids = [], { limit = 12, refreshDays = 7 } = {}) {
  const gs = groupsStore();
  const now = Date.now();
  // קבוצה בלי הרשאת מנהל מסומנת ליום — כדי שהסבב יתקדם לקבוצות הבאות ולא ייתקע
  const fresh = (r) => {
    if (!r) return false;
    const age = now - (r.at || 0);
    if (r.code) return age < refreshDays * 86400000;
    return age < 86400000;
  };
  const todo = jids.filter((j) => !fresh(gs[j])).slice(0, limit);
  let ok = 0;
  let denied = 0;
  for (const jid of todo) {
    let code = '';
    let subject = '';
    let size = 0;
    try {
      code = await sock.groupInviteCode(jid);
    } catch {
      code = '';
    }
    try {
      const meta = await sock.groupMetadata(jid);
      subject = String(meta?.subject || '');
      size = Array.isArray(meta?.participants) ? meta.participants.length : 0;
    } catch {}
    gs[jid] = {
      jid,
      code: code || '',
      url: code ? `https://chat.whatsapp.com/${code}` : '',
      subject,
      size,
      at: now,
      ok: !!code,
    };
    if (code) ok++;
    else denied++;
    save();
    await new Promise((r) => setTimeout(r, 500));
  }
  return { tried: todo.length, ok, denied, remaining: jids.filter((j) => !fresh(gs[j])).length };
}

export function listGroupInvites({ q = '', limit = 800 } = {}) {
  const gs = groupsStore();
  const names = groupNames();
  const needle = String(q || '').trim().toLowerCase();
  const rows = Object.values(gs)
    .map((g) => ({ ...g, subject: g.subject || names[g.jid] || g.jid }))
    .filter((g) => (needle ? `${g.subject} ${g.url} ${g.jid}`.toLowerCase().includes(needle) : true))
    .sort((a, b) => (b.size || 0) - (a.size || 0));
  return {
    total: Object.keys(gs).length,
    withLink: Object.values(gs).filter((g) => g.code).length,
    shown: Math.min(rows.length, limit),
    groups: rows.slice(0, limit),
  };
}
