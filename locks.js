/**
 * 🔒 נעילות אוטומטיות לקבוצה — לילה, חלונות זמן, ושבת (קיים).
 *
 * הרעיון: כל דקה הבוט בודק לכל קבוצה אם עכשיו אמור להיות "סגור" לפי
 * לוח הזמנים (נעילת לילה + חלונות שהוגדרו). אם כן — הופך את הקבוצה
 * להודעות-מנהלים בלבד (announcement), שולח סטיקר לילה טוב והודעה.
 * כשהחלון נגמר — פותח מחדש, שולח סטיקר בוקר טוב והודעה.
 * שבת גוברת על הכל: אם מצב שבת פעיל לא נוגעים בקבוצה.
 *
 * הפקודות (מנהל/בעלים):
 *   נעילה-לילה 23:30 06:00   הגדרת חלון לילה
 *   נעילה-לילה on/off        הפעלה/כיבוי
 *   נעילה 14:00 16:00        הוספת חלון יומי זמני
 *   נעילה off                ניקוי כל החלונות
 *   נעילות                   מצב מלא
 */
import fs from 'node:fs';
import sharp from 'sharp';
import { gdata, save as saveStore } from './advanced.js';
import { botRole, setGroupAnnounce } from './admin.js';

const MINUTE = 60 * 1000;
const MAX_WINDOWS = 3;

/* ================= הגדרות ================= */

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function parseHM(s) {
  const m = String(s || '').match(/^(\d{1,2})(?::(\d{2}))?$/);
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2] || 0);
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}
const hmStr = (mins) => `${pad2(Math.floor(mins / 60))}:${pad2(mins % 60)}`;

export function lockCfg(jid) {
  const gd = gdata(jid);
  if (!gd.locks || typeof gd.locks !== 'object') gd.locks = {};
  const L = gd.locks;
  if (!L.night || typeof L.night !== 'object') L.night = { on: false, close: '23:00', open: '06:00' };
  if (typeof L.night.on !== 'boolean') L.night.on = false;
  if (!L.night.close) L.night.close = '23:00';
  if (!L.night.open) L.night.open = '06:00';
  if (!Array.isArray(L.windows)) L.windows = [];
  if (typeof L.closed !== 'string') L.closed = '';
  return L;
}

/** האם הזמן הנוכחי נמצא בתוך חלון (תומך בחציית חצות) */
function insideWindow(nowMin, fromMin, toMin) {
  if (fromMin === toMin) return false;
  if (fromMin < toMin) return nowMin >= fromMin && nowMin < toMin;
  return nowMin >= fromMin || nowMin < toMin;
}

function minuteOfDay(d = new Date()) {
  return d.getHours() * 60 + d.getMinutes();
}

/** מצב רצוי: '' פתוח, 'night'/'window' סגור ואיזה סוג */
export function desiredLock(L, now = new Date()) {
  const nowMin = minuteOfDay(now);
  if (L.night.on) {
    const c = parseHM(L.night.close);
    const o = parseHM(L.night.open);
    if (c != null && o != null && insideWindow(nowMin, c, o)) return 'night';
  }
  for (const w of L.windows) {
    const f = parseHM(w.from);
    const t = parseHM(w.to);
    if (f != null && t != null && insideWindow(nowMin, f, t)) return 'window';
  }
  return '';
}

/* ================= סטיקרים ================= */

const stickerCache = new Map();

async function stickerBuffer(kind) {
  if (stickerCache.has(kind)) return stickerCache.get(kind);
  const night = kind === 'night';
  const bg = night ? '#0a1030' : '#8fd3ff';
  const stars = night
    ? Array.from({ length: 16 }, (_, i) => {
      const x = 40 + ((i * 97) % 430);
      const y = 30 + ((i * 61) % 480);
      const r = 2 + (i % 4);
      return `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffffff" opacity="${0.5 + (i % 5) / 10}"/>`;
    }).join('')
    : '';
  const scene = night
    ? `<circle cx="256" cy="230" r="120" fill="#f7f3c2"/><circle cx="300" cy="200" r="110" fill="${bg}"/>`
    : `<circle cx="256" cy="240" r="110" fill="#ffd54a"/>
       ${Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    const x1 = 256 + Math.cos(a) * 140;
    const y1 = 240 + Math.sin(a) * 140;
    const x2 = 256 + Math.cos(a) * 185;
    const y2 = 240 + Math.sin(a) * 185;
    return `<line x1="${x1.toFixed(0)}" y1="${y1.toFixed(0)}" x2="${x2.toFixed(0)}" y2="${y2.toFixed(0)}" stroke="#ffd54a" stroke-width="14" stroke-linecap="round"/>`;
  }).join('')}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <rect width="512" height="512" fill="${bg}"/>
    ${stars}
    ${scene}
    <circle cx="256" cy="470" r="220" fill="#ffffff" opacity="0.06"/>
  </svg>`;
  const buf = await sharp(Buffer.from(svg)).resize(512, 512, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
  stickerCache.set(kind, buf);
  return buf;
}

export async function sendMoodSticker(sock, jid, kind) {
  try {
    const sticker = await stickerBuffer(kind);
    await sock.sendMessage(jid, { sticker });
    return true;
  } catch (e) {
    console.warn('mood sticker fail:', String(e?.message || e).slice(0, 100));
    return false;
  }
}

/* ================= נעילה / פתיחה ================= */

function groupJids() {
  try {
    const s = JSON.parse(fs.readFileSync(new URL('./bot-store.json', import.meta.url), 'utf-8'));
    return Object.keys(s.groups || {}).filter((j) => j.endsWith('@g.us'));
  } catch {
    return [];
  }
}

async function closeGroup(sock, jid, kind, L) {
  if (L.closedAt && Date.now() - L.closedAt < 5 * 60 * 1000 && L.closed) return true;
  const res = await setGroupAnnounce(sock, jid, true);
  if (!res.ok) {
    const role = await botRole(sock, jid).catch(() => 'unknown');
    console.warn(`🔒 נעילה נכשלה ב-${jid} (תפקיד הבוט: ${role}, announce=${res.announce}):`, String(res.error || '').slice(0, 100));
    return false;
  }
  L.closed = kind;
  L.closedAt = Date.now();
  saveStore();
  await sendMoodSticker(sock, jid, 'night');
  const why = kind === 'night'
    ? `נעילת לילה — נפתח ב-${lockCfg(jid).night.open}`
    : 'חלון שקט שהוגדר לקבוצה';
  await sock.sendMessage(jid, {
    text: `🌙 *לילה טוב!*\n\nהקבוצה ננעלת עכשיו (${why}).\nרק מנהלים יכולים לכתוב עד הפתיחה.`,
  }).catch(() => {});
  console.log(`🌙 נעילה (${kind}) ב-${jid}`);
  return true;
}

async function openGroup(sock, jid, L) {
  if (L.openedAt && Date.now() - L.openedAt < 5 * 60 * 1000) { L.closed = ''; saveStore(); return true; }
  const res = await setGroupAnnounce(sock, jid, false);
  if (!res.ok) {
    const role = await botRole(sock, jid).catch(() => 'unknown');
    console.warn(`🔓 פתיחה נכשלה ב-${jid} (תפקיד הבוט: ${role}, announce=${res.announce}):`, String(res.error || '').slice(0, 100));
    return false;
  }
  L.closed = '';
  L.openedAt = Date.now();
  saveStore();
  await sendMoodSticker(sock, jid, 'morning');
  await sock.sendMessage(jid, {
    text: '☀️ *בוקר טוב!*\n\nהקבוצה נפתחה — אפשר לכתוב שוב 🙂',
  }).catch(() => {});
  console.log(`☀️ פתיחה ב-${jid}`);
  return true;
}

/** נקרא מהטיק הדקתי — מנעיל/פותח לפי לוח הזמנים */
export async function locksTick(sock) {
  if (!sock) return;
  for (const jid of groupJids()) {
    let L;
    try { L = lockCfg(jid); } catch { continue; }
    if (!L.night.on && !L.windows.length) {
      if (L.closed === 'night' || L.closed === 'window') await openGroup(sock, jid, L);
      continue;
    }
    const gd = gdata(jid);
    if (gd.shabbatState === 'on') continue; // שבת גוברת — לא נוגעים
    const want = desiredLock(L);
    if (want && !L.closed) {
      await closeGroup(sock, jid, want, L);
    } else if (!want && (L.closed === 'night' || L.closed === 'window')) {
      await openGroup(sock, jid, L);
    }
  }
}

/* ================= פקודות ================= */

function statusText(L, jid) {
  const gd = gdata(jid);
  const now = desiredLock(L);
  const wl = L.windows.length
    ? L.windows.map((w) => `• ${w.from}–${w.to}`).join('\n')
    : '• אין חלונות נוספים';
  return [
    '🔒 *נעילות אוטומטיות*',
    '',
    `🌙 נעילת לילה: ${L.night.on ? `*פעילה* ${L.night.close}–${L.night.open}` : 'כבויה'}`,
    `🕯️ מצב שבת: ${gd.shabbatAuto ? 'פעיל (נעילה חצי שעה לפני הדלקת נרות עד צאתה)' : 'כבוי'}`,
    `⏳ חלונות שקט:\n${wl}`,
    '',
    `📌 עכשיו: ${now ? 'הקבוצה אמורה להיות *נעולה*' : 'הקבוצה *פתוחה*'}`,
    L.closed ? `🔐 מצב נוכחי: נעול (${L.closed === 'night' ? 'לילה' : 'חלון'})` : '',
    '',
    '*פקודות (מנהל/בעלים):*',
    '• נעילה-לילה 23:30 06:00',
    '• נעילה-לילה off',
    '• נעילה 14:00 16:00 (חלון יומי) · נעילה off',
    '• שבת-מוד on/off',
  ].filter(Boolean).join('\n');
}

/**
 * מטפל בפקודות הנעילה. מחזיר true אם טופל.
 * ctx: { sock, msg, jid, text, prefix, usedPrefix, isAdmin, isOwner }
 */
export async function handleLocks(ctx) {
  const { sock, msg, jid, prefix = '!', usedPrefix } = ctx;
  if (!usedPrefix) return false;
  const text = String(ctx.text || '').trim();
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return false;
  const send = async (t) => {
    try { await sock.sendMessage(jid, { text: t }, { quoted: msg }); } catch {}
    return true;
  };
  const admin = !!(ctx.isAdmin || ctx.isOwner);
  const L = lockCfg(jid);
  const head = words[0];

  if (/^(נעילות|נעילה-מצב|locks)$/i.test(head)) return send(statusText(L, jid));

  if (/^(נעילה-לילה|night-lock)$/i.test(head)) {
    if (!admin) return send('⛔ רק מנהל/בעלים.');
    const rest = words.slice(1);
    if (!rest.length) {
      return send(`🌙 נעילת לילה: ${L.night.on ? `*פעילה* ${L.night.close}–${L.night.open}` : 'כבויה'}\nלהגדרה: ${prefix}נעילה-לילה 23:30 06:00`);
    }
    if (/^(off|כבה|בטל)$/i.test(rest[0])) {
      L.night.on = false;
      saveStore();
      return send('🌙 נעילת הלילה כובתה — הקבוצה לא תינעל בלילה.');
    }
    if (/^(on|הפעל|פעיל)$/i.test(rest[0])) {
      L.night.on = true;
      saveStore();
      return send(`🌙 נעילת לילה פעילה: ${L.night.close}–${L.night.open}`);
    }
    const close = parseHM(rest[0]);
    const open = parseHM(rest[1] || '');
    if (close == null || open == null) return send(`🌙 שימוש: ${prefix}נעילה-לילה 23:30 06:00`);
    L.night = { on: true, close: hmStr(close), open: hmStr(open) };
    saveStore();
    return send(`🌙 נעילת לילה הוגדרה: *${hmStr(close)}–${hmStr(open)}* ✅\nבשעת הסגירה אשלח סטיקר לילה טוב, ובפתיחה סטיקר בוקר טוב.`);
  }

  if (/^(נעילה|lock)$/i.test(head)) {
    if (!admin) return send('⛔ רק מנהל/בעלים.');
    const rest = words.slice(1);
    if (!rest.length) return send(statusText(L, jid));
    if (/^(off|כבה|בטל|נקה)$/i.test(rest[0])) {
      L.windows = [];
      saveStore();
      return send('⏳ כל חלונות השקט נמחקו — נשארה רק נעילת הלילה (אם פעילה).');
    }
    if (/^(on|הפעל|פעיל)$/i.test(rest[0])) return send(`⏳ להגדרת חלון: ${prefix}נעילה 14:00 16:00`);
    const from = parseHM(rest[0]);
    const to = parseHM(rest[1] || '');
    if (from == null || to == null) return send(`⏳ שימוש: ${prefix}נעילה 14:00 16:00`);
    if (L.windows.length >= MAX_WINDOWS) return send(`⏳ אפשר עד ${MAX_WINDOWS} חלונות. ${prefix}נעילה off לניקוי.`);
    if (L.windows.some((w) => w.from === hmStr(from) && w.to === hmStr(to))) {
      return send(`⏳ החלון ${hmStr(from)}–${hmStr(to)} כבר מוגדר.`);
    }
    L.windows.push({ from: hmStr(from), to: hmStr(to) });
    saveStore();
    return send(`⏳ חלון שקט נוסף: *${hmStr(from)}–${hmStr(to)}* (כל יום) ✅`);
  }

  // נעילה מיידית/פתיחה מיידית של השקט האוטומטי
  if (/^(נעל-עכשיו)$/i.test(head)) {
    if (!admin) return send('⛔ רק מנהל/בעלים.');
    const ok = await closeGroup(sock, jid, 'window', L);
    return ok ? true : send('😢 לא הצלחתי לנעול — אני חייב להיות מנהל בקבוצה.');
  }
  if (/^(פתח-עכשיו)$/i.test(head)) {
    if (!admin) return send('⛔ רק מנהל/בעלים.');
    const ok = await openGroup(sock, jid, L);
    return ok ? true : send('😢 לא הצלחתי לפתוח — אני חייב להיות מנהל בקבוצה.');
  }

  return false;
}
