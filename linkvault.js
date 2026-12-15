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
export function listLinks({ q = '', limit = 500 } = {}) {
  const db = load();
  const names = groupNames();
  const needle = String(q || '').trim().toLowerCase();
  const rows = Object.values(db.links).map((l) => ({
    ...l,
    fromName: names[l.fromJid] || l.fromName || l.fromJid,
  }));
  const filtered = needle
    ? rows.filter((r) => `${r.code} ${r.url} ${r.fromName} ${r.sender}`.toLowerCase().includes(needle))
    : rows;
  filtered.sort((a, b) => (b.lastAt || b.at || 0) - (a.lastAt || a.at || 0));
  return {
    total: rows.length,
    shown: Math.min(filtered.length, limit),
    links: filtered.slice(0, limit),
  };
}

export function linksCount() {
  return Object.keys(load().links).length;
}
