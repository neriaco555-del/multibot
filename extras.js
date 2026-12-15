/**
 * ✨ תוספות מערכת: מדריך, גיבוי יומי, תפריט פרטי, סיכום יומי,
 *   מנהל לזמן מוגבל, וזיהוי "חבר חדש ששלח קישור" (אנטי-ספאם התנהגותי).
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gdata, save as saveStore, recentChat, groupJids } from './advanced.js';
import { W, coinsOf, levelFromPoints } from './wallet.js';

const execFileP = promisify(execFile);
const ROOT = fileURLToPath(new URL('./', import.meta.url));
const BACKUP_DIR = path.join(ROOT, 'backups');
const BACKUP_FILES = ['bot-store.json', 'wallet.json', 'lid-map.json', 'smartguard.json', 'status-config.json', 'chatgroups.json', 'grouptools.json', 'tournament.json'];
const KEEP_BACKUPS = 10;

const dayStr = (d = new Date()) => {
  const x = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return x.toISOString().slice(0, 10);
};
const hm = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
const parseHM = (s) => {
  const m = String(s || '').match(/^(\d{1,2})(?::(\d{2}))?$/);
  if (!m) return null;
  const h = +m[1];
  const mi = +(m[2] || 0);
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
};

/* ================= 📈 דוח שבועי אוטומטי ================= */

export function weeklyCfg(jid) {
  const gd = gdata(jid);
  if (!gd.toggles) gd.toggles = {};
  return gd.toggles;
}

/** ראשון ב-20:00 — דוח שבועי לקבוצות שהפעילו. פעם בשבוע בלבד. */
export async function weeklyTick(sock) {
  const now = new Date();
  if (now.getDay() !== 0 || now.getHours() !== 20) return;
  const wk = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  let sent = 0;
  for (const jid of groupJids()) {
    const gd = gdata(jid);
    if (!gd.toggles?.weeklyReport) continue;
    if (gd.lastWeeklyReport === wk) continue;
    try {
      const { weeklySummary } = await import('./smart.js');
      const { userGains, ensureWeek } = await import('./tournament.js');
      ensureWeek();
      await sock.sendMessage(jid, { text: weeklySummary(jid, userGains, '!') });
      gd.lastWeeklyReport = wk;
      saveStore();
      sent++;
      await new Promise((r) => setTimeout(r, 1500));
    } catch (e) {
      console.warn('weekly report:', String(e?.message || e).slice(0, 100));
    }
  }
  if (sent) console.log(`📈 דוח שבועי נשלח ל-${sent} קבוצות`);
}

/* ================= 🖼️ אלבום מדיה קבוצתי ================= */

const ALBUM_DIR = path.join(ROOT, 'albums');
const ALBUM_INDEX = path.join(ALBUM_DIR, 'index.json');
const ALBUM_MAX = 60;

function albumLoad() {
  try {
    const db = JSON.parse(fs.readFileSync(ALBUM_INDEX, 'utf-8'));
    return db && typeof db === 'object' ? db : {};
  } catch {
    return {};
  }
}

function albumStore(db) {
  fs.mkdirSync(ALBUM_DIR, { recursive: true });
  fs.writeFileSync(ALBUM_INDEX, JSON.stringify(db));
}

export function addToAlbum(jid, { by = '', name = '', buf, mimetype = '', caption = '' } = {}) {
  if (!buf || !buf.length) return { ok: false, error: 'המדיה ריקה או שלא הצלחתי להוריד אותה' };
  if (buf.length > 9 * 1024 * 1024) return { ok: false, error: 'המדיה גדולה מדי — עד 9MB' };
  const video = /video/.test(mimetype || '');
  const db = albumLoad();
  const list = (db[jid] = Array.isArray(db[jid]) ? db[jid] : []);
  const file = `${String(jid).replace(/\D/g, '').slice(-16)}-${Date.now()}.${video ? 'mp4' : 'jpg'}`;
  fs.mkdirSync(ALBUM_DIR, { recursive: true });
  fs.writeFileSync(path.join(ALBUM_DIR, file), buf);
  list.push({ file, by, name: String(name || '').slice(0, 40), at: Date.now(), caption: String(caption || '').slice(0, 100), video });
  while (list.length > ALBUM_MAX) {
    const old = list.shift();
    try { fs.rmSync(path.join(ALBUM_DIR, old.file)); } catch {}
  }
  albumStore(db);
  return { ok: true, count: list.length, video };
}

export function albumItems(jid, n = 6) {
  const list = (albumLoad()[jid] || []).slice(-Math.max(1, Math.min(10, n)));
  return list
    .map((it) => ({ ...it, full: path.join(ALBUM_DIR, it.file) }))
    .filter((it) => { try { return fs.existsSync(it.full); } catch { return false; } });
}

export function albumCount(jid) {
  return (albumLoad()[jid] || []).length;
}

/* ================= 📖 מדריך ================= */

export function guideText(prefix = '!') {
  return [
    `📖 *מדריך מולטי — מה אפשר לעשות כאן*`,
    '',
    `💰 *כסף וכיף*`,
    `${prefix}ארנק · ${prefix}תיק · ${prefix}רמה · ${prefix}יומי · ${prefix}עבודה · ${prefix}גלגל`,
    `${prefix}חנות · ${prefix}קנה 10 · ${prefix}אמץ חתול מיצי · ${prefix}החיה שלי · ${prefix}קרב חיות @חבר`,
    `${prefix}בורסה · המניות שלי · ${prefix}דו-קרב @חבר 100 · ${prefix}הגרלה · ${prefix}עשירים`,
    `🎯 ${prefix}משימות — 3 משימות יומיות עם פרס במטבעות`,
    `🎲 ${prefix}הימור 50 — הימור מהיר (עד 500, פעם בדקה) · 🏆 ${prefix}שיאים · 🎯 ${prefix}בחר 2`,
    `🐾 להחליף חיה: ${prefix}הסר חיה ואז ${prefix}אמץ <סוג> <שם>`,
    '',
    `🎮 *משחקים*`,
    `${prefix}טריוויה (סקר עם משוב) · ${prefix}איש-תלוי · ${prefix}איקס-עיגול · ${prefix}מילים-מעורבות`,
    '',
    `🧠 *עזרה ו-AI*`,
    `פשוט כתבו מה שצריך, או ${prefix}תמונה / ${prefix}שיר / ${prefix}סיכום / ${prefix}טבלה / ${prefix}תרגם`,
    `${prefix}תזכורת בעוד שעה להתקשר · ${prefix}סקר שאלה | אפשרות | אפשרות`,
    `${prefix}עזרה <מילה> — חיפוש במדריך, למשל ${prefix}עזרה קופה`,
    '',
    `📊 *טבלאות ודירוגים*`,
    `${prefix}טבלה <נושא> — טבלה מסודרת · ${prefix}טבלה תמונה — כתמונה`,
    `${prefix}עשירים · ${prefix}בורסה · ${prefix}טורניר · ${prefix}סיכום-שבוע · ${prefix}דוח-קבוצה`,
    `${prefix}כרטיס @חבר — כרטיס חבר · ${prefix}פרופיל-קבוצה — מצב הקבוצה`,
    `${prefix}שמור-קישור <כתובת> · ${prefix}קישורים — קישורים שמורים של הקבוצה`,
    `${prefix}סדר-יום הוסף <פריט> · ${prefix}הצעה <רעיון> · ${prefix}בעד 1 · ${prefix}מי-לא-פעיל 30`,
    '',
    `🧠 *זיכרון וחידון*`,
    `${prefix}זכור וויפי = 12345678 · ${prefix}מה-זה וויפי · ${prefix}זיכרון · ${prefix}שכח וויפי`,
    `${prefix}חידון-ai כדורגל — חידון בכל נושא · ${prefix}מי-אמר — מי אמר את זה`,
    '',
    `🎯 *קופה ואירועים*`,
    `${prefix}קופה · ${prefix}קופה-יעד 300 מתנה · ${prefix}הפקד 50 · ${prefix}קופה-סגור`,
    `${prefix}אירוע מחר 20:00 מסיבה · ${prefix}נרשם · ${prefix}מי-באים · ${prefix}אירועים`,
    `${prefix}שמור (בתגובה לתמונה) · ${prefix}אלבום — אלבום המדיה של הקבוצה`,
    '',
    `📜 *ארנק מפורט*`,
    `${prefix}היסטוריה — 10 התנועות האחרונות · ${prefix}פרופיל · ${prefix}חנות`,
    '',
    `🛡️ *ניהול (מנהלים)*`,
    `${prefix}נעילות · ${prefix}נעילה-לילה 23:00 06:00 · ${prefix}נעל · ${prefix}פתח · ${prefix}קישור לקבוצה`,
    `${prefix}אזהרה @חבר · ${prefix}השתק / שחרר · ${prefix}קדם @חבר · ${prefix}קדם-זמני @חבר 30`,
    `${prefix}סיכום-יומי 21:00 · ${prefix}ברוכים-פרטי on · ${prefix}גיבוי-עכשיו · ${prefix}בדיקת-מערכת`,
    '',
    `⌨️ כל פקודה אפשר גם בשפה חופשית — למשל "תזכיר לי מחר בשמונה" או "מה הקישור לקבוצה".`,
  ].join('\n');
}

/* ================= 💾 גיבוי ================= */

function ensureDir() {
  try { fs.mkdirSync(BACKUP_DIR, { recursive: true }); } catch {}
}

export async function backupNow(tag = 'manual') {
  ensureDir();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const file = path.join(BACKUP_DIR, `backup-${stamp}-${tag}.tar.gz`);
  const existing = BACKUP_FILES.filter((f) => fs.existsSync(path.join(ROOT, f)));
  if (!existing.length) return { ok: false, error: 'אין קבצי נתונים לגבות' };
  try {
    await execFileP('tar', ['-czf', file, ...existing], { cwd: ROOT });
    const size = fs.statSync(file).size;
    pruneBackups();
    return { ok: true, file: path.basename(file), size };
  } catch (e) {
    return { ok: false, error: String(e?.message || e).slice(0, 120) };
  }
}

function pruneBackups() {
  try {
    const files = fs.readdirSync(BACKUP_DIR)
      .filter((f) => f.startsWith('backup-') && f.endsWith('.tar.gz'))
      .sort();
    while (files.length > KEEP_BACKUPS) {
      const f = files.shift();
      try { fs.rmSync(path.join(BACKUP_DIR, f)); } catch {}
    }
  } catch {}
}

export function listBackups() {
  try {
    return fs.readdirSync(BACKUP_DIR)
      .filter((f) => f.startsWith('backup-') && f.endsWith('.tar.gz'))
      .sort()
      .reverse()
      .map((f) => ({ file: f, size: fs.statSync(path.join(BACKUP_DIR, f)).size }));
  } catch {
    return [];
  }
}

/** גיבוי יומי: פעם ביום אחרי 04:00 (שעון ישראל) */
export async function backupTick() {
  const s = (gdata('__global__').backup = gdata('__global__').backup || {});
  const today = dayStr();
  if (s.lastDay === today) return null;
  const hour = new Date().getHours();
  if (hour < 4) return null;
  s.lastDay = today;
  saveStore();
  const res = await backupNow('daily');
  if (res.ok) console.log(`💾 גיבוי יומי: ${res.file} (${Math.round(res.size / 1024)}KB)`);
  else console.warn('💾 גיבוי יומי נכשל:', res.error);
  return res;
}

export async function restoreBackup(fileName) {
  ensureDir();
  const target = path.join(BACKUP_DIR, fileName);
  if (!fs.existsSync(target)) return { ok: false, error: 'גיבוי לא נמצא' };
  const tmp = fs.mkdtempSync(path.join(BACKUP_DIR, 'restore-'));
  try {
    await execFileP('tar', ['-xzf', target, '-C', tmp]);
    const restored = [];
    for (const f of BACKUP_FILES) {
      const src = path.join(tmp, f);
      if (!fs.existsSync(src)) continue;
      const dst = path.join(ROOT, f);
      if (fs.existsSync(dst)) fs.copyFileSync(dst, `${dst}.before-restore`);
      fs.copyFileSync(src, dst);
      restored.push(f);
    }
    return { ok: true, restored };
  } catch (e) {
    return { ok: false, error: String(e?.message || e).slice(0, 120) };
  } finally {
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
}

/* ================= 💬 תפריט פרטי ================= */

export function privateMenu(prefix = '!', name = '') {
  return [
    `👋 ${name ? `${name}, ` : ''}זה מולטי. כאן עונים רק לך.`,
    '',
    `👛 ${prefix}ארנק · ${prefix}רמה · ${prefix}תיק · ${prefix}החיה שלי · ${prefix}המניות שלי`,
    `🎁 ${prefix}יומי · ${prefix}עבודה · ${prefix}גלגל · ${prefix}חנות`,
    `🎮 ${prefix}טריוויה · ${prefix}איש-תלוי · ${prefix}בורסה`,
    '',
    `לכל השאר פשוט כתוב מה שאתה צריך — תמונה, שיר, סיכום, תזכורת, טבלה.`,
    `מדריך מלא: ${prefix}מדריך`,
  ].join('\n');
}

/* ================= 📊 סיכום יומי ================= */

export function summaryCfg(jid) {
  const gd = gdata(jid);
  if (!gd.dailySummary || typeof gd.dailySummary !== 'object') gd.dailySummary = { on: false, at: '21:00', lastDay: '' };
  if (typeof gd.dailySummary.on !== 'boolean') gd.dailySummary.on = false;
  if (!gd.dailySummary.at) gd.dailySummary.at = '21:00';
  if (typeof gd.dailySummary.lastDay !== 'string') gd.dailySummary.lastDay = '';
  return gd.dailySummary;
}

export function buildDailySummary(jid) {
  const gd = gdata(jid);
  const since = Date.now() - 24 * 60 * 60 * 1000;
  const msgs = recentChat(jid, 200).filter((m) => Number(m.time || 0) >= since);
  if (!msgs.length) return null;
  const byUser = new Map();
  for (const m of msgs) {
    const k = m.sender || 'unknown';
    byUser.set(k, (byUser.get(k) || 0) + 1);
  }
  const top = [...byUser.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([id, n], i) => {
      const name = gd.names?.[id] || String(id).split('@')[0];
      return `${['🥇', '🥈', '🥉'][i]} ${name} — ${n} הודעות`;
    });
  const levels = Object.entries(gd.points || {}).sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([id, p], i) => {
      const name = gd.names?.[id] || String(id).split('@')[0];
      return `${['1.', '2.', '3.'][i]} ${name} — רמה ${levelFromPoints(p)}`;
    });
  return [
    '📊 *סיכום היום בקבוצה*',
    '',
    `💬 ${msgs.length} הודעות מ-${byUser.size === 1 ? 'משתתף אחד' : `${byUser.size} משתתפים`}`,
    top.length ? `\n*הכי פעילים:*\n${top.join('\n')}` : '',
    levels.length ? `\n*מובילים ברמות:*\n${levels.join('\n')}` : '',
  ].filter(Boolean).join('\n');
}

export async function dailySummaryTick(sock) {
  if (!sock) return;
  const s = gdata('__global__');
  if (!s.summaryJids || typeof s.summaryJids !== 'object') s.summaryJids = {};
  const jids = Object.keys(s.summaryJids);
  if (!jids.length) return;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const today = dayStr();
  for (const jid of jids) {
    let cfg;
    try { cfg = summaryCfg(jid); } catch { continue; }
    if (!cfg.on) continue;
    const at = parseHM(cfg.at);
    if (at == null) continue;
    if (nowMin < at || cfg.lastDay === today) continue;
    cfg.lastDay = today;
    saveStore();
    const text = buildDailySummary(jid);
    if (!text) continue;
    try { await sock.sendMessage(jid, { text }); } catch {}
  }
}

/* ================= 🎖️ מנהל לזמן מוגבל ================= */

export function tempAdminList(jid) {
  const gd = gdata(jid);
  if (!Array.isArray(gd.tempAdmins)) gd.tempAdmins = [];
  gd.tempAdmins = gd.tempAdmins.filter((x) => x && x.user && x.until > Date.now());
  return gd.tempAdmins;
}

export async function addTempAdmin(sock, jid, user, minutes, by = '') {
  const gd = gdata(jid);
  const list = tempAdminList(jid);
  if (list.some((x) => x.user === user)) return { ok: false, error: 'כבר מנהל זמני' };
  try {
    await sock.groupParticipantsUpdate(jid, [user], 'promote');
  } catch (e) {
    return { ok: false, error: String(e?.message || e).slice(0, 100) };
  }
  gd.tempAdmins = list.concat([{ user, until: Date.now() + minutes * 60000, by }]);
  saveStore();
  return { ok: true, until: Date.now() + minutes * 60000 };
}

export async function tempAdminTick(sock) {
  if (!sock) return;
  const gdAll = gdata('__global__');
  if (!Array.isArray(gdAll.tempAdminGroups)) gdAll.tempAdminGroups = [];
  for (const jid of gdAll.tempAdminGroups) {
    let gd;
    try { gd = gdata(jid); } catch { continue; }
    if (!Array.isArray(gd.tempAdmins) || !gd.tempAdmins.length) continue;
    const expired = gd.tempAdmins.filter((x) => x.until <= Date.now());
    if (!expired.length) continue;
    gd.tempAdmins = gd.tempAdmins.filter((x) => x.until > Date.now());
    saveStore();
    for (const x of expired) {
      try {
        await sock.groupParticipantsUpdate(jid, [x.user], 'demote');
        await sock.sendMessage(jid, { text: `⏱️ ההרשאה של @${String(x.user).split('@')[0]} הסתיימה והיא הוסרה.`, mentions: [x.user] }).catch(() => {});
      } catch (e) {
        console.warn('temp admin demote fail:', String(e?.message || e).slice(0, 100));
      }
    }
  }
}

export function trackTempAdminGroup(jid) {
  const g = gdata('__global__');
  if (!Array.isArray(g.tempAdminGroups)) g.tempAdminGroups = [];
  if (!g.tempAdminGroups.includes(jid)) {
    g.tempAdminGroups.push(jid);
    saveStore();
  }
}

/* ================= 🚪 חבר חדש + קישור ================= */

export function registerJoin(jid, user) {
  const gd = gdata(jid);
  if (!gd.joinedAt || typeof gd.joinedAt !== 'object') gd.joinedAt = {};
  gd.joinedAt[user] = Date.now();
  saveStore();
}

export function isNewbie(jid, user, hours = 24) {
  try {
    const at = gdata(jid).joinedAt?.[user];
    return !!at && Date.now() - at < hours * 3600 * 1000;
  } catch {
    return false;
  }
}
