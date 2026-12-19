/**
 * 🛡️ עזרי ניהול קבוצה — קובץ חדש, לא שובר שום דבר קיים.
 * כל ההגדרות נשמרות ב-bot-store.json דרך gdata() מ-advanced.js
 * (עם ברירות מחדל תואמות-לאחור, כך שקבוצות קיימות לא נשברות).
 */

// ---------- זיהוי קישורים ----------
const LINK_RE = /(https?:\/\/|www\.|bit\.ly|t\.me\/|whatsapp\.com\/|chat\.whatsapp\.com\/|instagram\.com\/|tiktok\.com\/|youtube\.com\/|youtu\.be\/)/i;
export function hasLink(text) {
  return LINK_RE.test(text || '');
}
/** כל הדומיינים/כתובות שמופיעים בטקסט. */
export function linkDomains(text) {
  const out = [];
  const re = /(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+\.[a-z0-9.-]+)(?:[\/?#\s]|$)/gi;
  let m;
  while ((m = re.exec(String(text || '')))) {
    out.push(m[1].toLowerCase());
  }
  return [...new Set(out)];
}
/** true אם יש קישור חסום (דומיין שלא ברשימת המותרים). רשימה ריקה = הכל חסום. */
export function hasBlockedLink(text, allow = []) {
  if (!hasLink(text)) return false;
  const allowList = (Array.isArray(allow) ? allow : []).map((d) => String(d || '').toLowerCase().replace(/^www\./, '').trim()).filter(Boolean);
  if (!allowList.length) return true;
  const doms = linkDomains(text).map((d) => d.replace(/^www\./, ''));
  if (!doms.length) return true; // זוהה כקישור אבל בלי דומיין ברור — חוסמים
  return doms.some((d) => !allowList.some((a) => d === a || d.endsWith(`.${a}`)));
}

// ---------- מילות קללה (רשימת בסיס, ניתנת להרחבה דרך !מילה-אסורה) ----------
const DEFAULT_CURSES = [
  'מזדיין', 'מזדין', 'מזוין', 'בן זונה', 'בת זונה', 'זונה', 'זונות', 'זין', 'זיין',
  'כוס', 'מניאק', 'שרמוטה', 'הומו', 'מפגר',
];
/** נרמול טקסט לבדיקת מילים: בלי ניקוד, בלי תווי כיווניות, אותיות קטנות */
const NICQ = /[\u0591-\u05C7]/g;
function normCurse(s) {
  return String(s || '')
    .replace(NICQ, '')
    .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** מנקה ערך שנוסף לרשימה — למשל "<עירום> — הוספה לרשימה" → "עירום" */
export function cleanCurseWord(w) {
  let s = normCurse(w);
  const angle = s.match(/^<([^>]+)>/);
  if (angle) s = angle[1];
  s = s.replace(/הוספה לרשימה/g, ' ');
  s = s.split(/\s+[-–—]+\s+/)[0];
  s = s.replace(/^[<>"'`.,;:!?()\[\]{}#*_~]+|[<>"'`.,;:!?()\[\]{}#*_~]+$/g, '').trim();
  return s.slice(0, 40);
}

const HEB = 'א-תa-zA-Z0-9_';
function hasWord(t, w) {
  // גבולות עבריים אמיתיים (\b לא עובד בעברית!) + אותיות יחס תחיליות (ב/כ/ל/מ/ש/ה/ו)
  const esc = String(w || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!esc) return false;
  // סיומות נפוצות (נקבה/רבים) — בלי ה' (מכוסה/כוסה חפים!)
  const re = new RegExp(`(^|[^${HEB}])(?:[בכלמשהו]|וה|וב|וכ|ול|ומ|וש)?${esc}(?:ת|ים|ות)?(?![${HEB}])`, 'i');
  return re.test(t || '');
}
/** יוצאי דופן: מילים תמימות שמכילות "קללה" (כוס מים, כוס קפה וכו') */
const CURSE_EXCEPTIONS = {
  'כוס': /כוס\s*(?:של\s*)?(?:מים|קפה|תה|חלב|יין|בירה|קולה|מיץ|משקה|מרק|קר|חם|זכוכית|נייר|חד\s*פעמי)/i,
  'זין': /(?:שם\s*)?זין\s*(?:של\s*)?(?:דג|כלב|חתול)/i,
};

export function hasCurse(text, extra = []) {
  const t = normCurse(text);
  if (!t) return false;
  const all = [...DEFAULT_CURSES, ...(extra || [])]
    .map((w) => cleanCurseWord(w))
    .filter((w) => w && w.length >= 2);
  return all.some((w) => {
    const ex = CURSE_EXCEPTIONS[w];
    if (ex && ex.test(t)) return false;
    return hasWord(t, w);
  });
}

// ---------- מטמון מטא-דאטה של קבוצה (למנוע הצפת API) ----------
const metaCache = new Map(); // jid -> { at, data }
const META_TTL = 60 * 1000;

export async function getGroupMeta(sock, jid, force = false) {
  const now = Date.now();
  const cached = metaCache.get(jid);
  if (!force && cached && now - cached.at < META_TTL) return cached.data;
  const data = await sock.groupMetadata(jid);
  metaCache.set(jid, { at: now, data });
  return data;
}
export function invalidateMeta(jid) {
  metaCache.delete(jid);
}

// נרמול מזהה משתתף (תמיכה ב-@lid החדש וב-@s.whatsapp.net הישן)
function normId(id) {
  return String(id || '').split('@')[0].split(':')[0];
}

export function findParticipant(meta, senderId) {
  const want = normId(senderId);
  return (meta?.participants || []).find((p) =>
    normId(p.id) === want || (p.phoneNumber && normId(p.phoneNumber) === want)
  ) || null;
}

// מזהה קנוני: תמיד בצורת participant (LID בקבוצות חדשות) —
// כך שאזהרות/השתקות/הרחקות נשמרות תמיד תחת אותו מפתח, לא משנה
// אם הגיעו ממנשן (PN), מתגובה או ממפתח ההודעה (LID).
export function canonicalId(meta, userId) {
  if (!userId) return userId;
  const p = findParticipant(meta, userId);
  return p?.id || userId;
}

export async function resolveCanonical(sock, jid, userId) {
  try {
    const meta = await getGroupMeta(sock, jid);
    return canonicalId(meta, userId);
  } catch {
    return userId;
  }
}

export async function isSenderAdmin(sock, jid, senderId) {
  try {
    // הבעלים שכותב מהחשבון של הבוט — תמיד מורשה
    if (senderId === 'me') return true;
    const meta = await getGroupMeta(sock, jid);
    const p = findParticipant(meta, senderId);
    return p?.admin === 'admin' || p?.admin === 'superadmin';
  } catch {
    return false; // בלי מידע — לא מאשרים פעולת מנהל
  }
}

/** תפקיד הבוט בקבוצה — לאבחון: admin / superadmin / member / not-found */
export async function botRole(sock, jid) {
  try {
    const meta = await getGroupMeta(sock, jid);
    for (const c of [sock.user?.id, sock.user?.lid].filter(Boolean)) {
      const p = findParticipant(meta, c);
      if (p) return p.admin || 'member';
    }
    return 'not-found';
  } catch (e) {
    return `error:${String(e?.message || e).slice(0, 40)}`;
  }
}

/** נעילה/פתיחה של הקבוצה עם אימות וחוזרים — מחזיר {ok, announce, attempts, error} */
export async function setGroupAnnounce(sock, jid, locked, tries = 3) {
  const want = !!locked;
  let lastErr = '';
  let lastAnnounce = null;
  for (let i = 0; i < tries; i++) {
    try {
      await sock.groupSettingUpdate(jid, want ? 'announcement' : 'not_announcement');
    } catch (e) {
      lastErr = String(e?.message || e);
      console.warn(`setGroupAnnounce(${want}) נכשל בניסיון ${i + 1}: ${lastErr.slice(0, 100)}`);
    }
    await new Promise((r) => setTimeout(r, 1200));
    try {
      invalidateMeta(jid);
      const meta = await getGroupMeta(sock, jid, true);
      lastAnnounce = !!meta?.announce;
      if (lastAnnounce === want) return { ok: true, announce: lastAnnounce, attempts: i + 1, error: '' };
    } catch (e) {
      lastErr = String(e?.message || e);
    }
  }
  return { ok: false, announce: lastAnnounce, attempts: tries, error: lastErr };
}

export async function isBotAdmin(sock, jid) {
  try {
    const meta = await getGroupMeta(sock, jid);
    // הבוט מזוהה לפעמים כ-PN ולפעמים כ-LID — בודקים את שתי הצורות
    const candidates = [sock.user?.id, sock.user?.lid].filter(Boolean);
    for (const c of candidates) {
      const p = findParticipant(meta, c);
      if (p?.admin === 'admin' || p?.admin === 'superadmin') return true;
    }
    return false;
  } catch {
    return false;
  }
}

// הרחקה עם פתרון מזהה קנוני + דיווח סיבה (לא שקט!)
export async function kickParticipant(sock, jid, userId) {
  try {
    const target = await resolveCanonical(sock, jid, userId);
    await sock.groupParticipantsUpdate(jid, [target], 'remove');
    invalidateMeta(jid);
    return { ok: true, target };
  } catch (e) {
    console.error('kick fail:', e?.message?.slice(0, 200));
    return { ok: false, error: e?.message?.slice(0, 120) || 'unknown' };
  }
}

export async function listAdmins(sock, jid) {
  try {
    const meta = await getGroupMeta(sock, jid);
    return (meta?.participants || []).filter((p) => p.admin === 'admin' || p.admin === 'superadmin');
  } catch {
    return [];
  }
}

// ---------- חילוץ משתמש ממנשן או מתגובה ----------
export function extractTarget(msg) {
  const ctx = msg.message?.extendedTextMessage?.contextInfo;
  if (ctx?.mentionedJid?.length) return ctx.mentionedJid[0];
  if (ctx?.participant) return ctx.participant; // תגובה (Reply) — המשתתף המצוטט
  return null;
}

// ---------- אזהרות (נשמר ב-store של הקבוצה) ----------
export function addWarn(gd, userId) {
  if (!gd.warns) gd.warns = {};
  gd.warns[userId] = (gd.warns[userId] || 0) + 1;
  return gd.warns[userId];
}
export function getWarns(gd, userId) {
  return (gd.warns || {})[userId] || 0;
}
export function clearWarns(gd, userId) {
  if (gd.warns) delete gd.warns[userId];
}
// איחוד אזהרות שנשמרו תחת מזהה ישן (PN) עם המזהה הקנוני (LID)
export function mergeWarnAlias(gd, canonical, raw) {
  if (!gd.warns) gd.warns = {};
  if (raw && raw !== canonical && gd.warns[raw]) {
    gd.warns[canonical] = (gd.warns[canonical] || 0) + gd.warns[raw];
    delete gd.warns[raw];
  }
  return gd.warns[canonical] || 0;
}
/** מאפס אזהרות לפי מספר טלפון/LID מנורמל — עובד גם אם הזהות נשמרה בצורה אחרת */
export function clearWarnsMatching(gd, ...ids) {
  if (!gd.warns) return 0;
  const wants = new Set(ids.filter(Boolean).map((x) => normId(x)).filter(Boolean));
  if (!wants.size) return 0;
  let n = 0;
  for (const k of Object.keys(gd.warns)) {
    if (wants.has(normId(k))) {
      delete gd.warns[k];
      n++;
    }
  }
  return n;
}

export function clearWarnsAll(gd, ...ids) {
  if (!gd.warns) return;
  for (const id of new Set(ids.filter(Boolean))) delete gd.warns[id];
}

// ---------- השתקה מקומית (הבוט מוחק הודעות של מושתקים) ----------
export function isMuted(gd, userId) {
  const want = normId(userId);
  return (gd.muted || []).some((x) => x === userId || normId(x) === want);
}
export function muteUser(gd, userId) {
  if (!gd.muted) gd.muted = [];
  if (!isMuted(gd, userId)) gd.muted.push(userId);
}
export function unmuteUser(gd, userId) {
  if (!gd.muted) return;
  const want = normId(userId);
  gd.muted = gd.muted.filter((x) => normId(x) !== want && x !== userId);
}

// ---------- מחיקת הודעה (דורש שהבוט מנהל) ----------
export async function deleteMsg(sock, jid, msg) {
  try {
    await sock.sendMessage(jid, {
      delete: {
        remoteJid: jid,
        fromMe: !!msg.key.fromMe,
        id: msg.key.id,
        participant: msg.key.participant || msg.key.remoteJid,
      },
    });
    return true;
  } catch {
    return false;
  }
}

// ---------- בניית טקסט ברוכים הבאים ----------
export const COMMANDS_BRIEF =
  `🤖 *מה הבוט יודע? (הכל עם !)*\n` +
  `💬 !שאל — צ'אט חכם (מחפש בגוגל אוטומטית)\n` +
  `🎨 !תמונה — יצירת תמונה · ⭐ !סטיקר · 🔊 !דבר\n` +
  `🎵 !שיר · 🎬 !וידאו · 🖼️ !תמונות\n` +
  `🌤️ !מזג · 🕯️ !שבת · 📈 !מניה · 📰 !חדשות\n` +
  `🌍 !תרגום · 🔗 !קצר · 🔳 !qr\n` +
  `🎲 !קוביה · !בחר · 🎯 !טריוויה · ⏰ !תזכורת\n` +
  `🎮 !איקס-עיגול · !אמת-או-חובה · !מלחמת-משפטים\n` +
  `📖 מדריך מלא: !עזרה`;

export const CREATOR_NAME = 'נריה כהן';
export const CREATOR_LINE = `👑 מולטי נבנה ופותח ע"י ${CREATOR_NAME}`;

export const DEFAULT_WELCOME = `👋 ברוך הבא {שם} לקבוצת {קבוצה}! 🎉\n\n{פקודות}\n\n${CREATOR_LINE}`;

export function buildWelcome(text, name, group) {
  return String(text || '')
    .replaceAll('{שם}', name || 'חבר חדש')
    .replaceAll('{קבוצה}', group || '')
    .replaceAll('{פקודות}', COMMANDS_BRIEF + '\n' + CREATOR_LINE)
    .slice(0, 1500);
}
