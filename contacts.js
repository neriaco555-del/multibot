/**
 * 📇 ספר אנשי קשר קבוצתי — חיפוש חכם בעברית ובאנגלית, התאמה מקורבת ומספרי טלפון.
 * הנתונים יושבים ב-contacts.json (לא נכנס ל-git) וההפעלה מוגבלת לקבוצה אחת.
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('./contacts.json', import.meta.url));
const GROUP_FILE = fileURLToPath(new URL('./contacts-group.json', import.meta.url));

const FINALS = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };

export function norm(s) {
  return String(s || '')
    .replace(/[\u0591-\u05C7]/g, '')
    .replace(/[ךםןףץ]/g, (c) => FINALS[c] || c)
    .replace(/["'`׳״.,;:!?()\[\]\/\\|_*+=<>~^]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const digitsOf = (s) => String(s || '').replace(/\D/g, '');

/** וריאציות של מספר טלפון: 05x, 972x, 5x ללא אפס מוביל. */
export function phoneVariants(s) {
  const d = digitsOf(s);
  const out = new Set([d]);
  if (d.startsWith('972')) out.add(`0${d.slice(3)}`);
  if (d.length === 9 && d.startsWith('5')) out.add(`0${d}`);
  if (d.startsWith('0')) out.add(d.slice(1));
  return [...out].filter((x) => x.length >= 7);
}

let DB = null;

function load() {
  if (DB) return DB;
  let arr = [];
  try {
    arr = JSON.parse(fs.readFileSync(FILE, 'utf-8'));
    if (!Array.isArray(arr)) arr = [];
  } catch {
    arr = [];
  }
  DB = arr.map((c, i) => {
    const name = String(c.n || '').trim();
    const tokens = [...new Set(norm(name).split(' ').filter((t) => t.length >= 2))];
    const phones = (c.p || []).map(digitsOf).filter(Boolean);
    const orgTokens = [...new Set(norm(c.o || '').split(' ').filter((t) => t.length >= 3))];
    return { i, name, tokens, phones, org: c.o || '', orgTokens };
  });
  return DB;
}

export function contactsCount() {
  return load().length;
}

export function isLoaded() {
  try {
    return fs.existsSync(FILE);
  } catch {
    return false;
  }
}

/* ---------- הפעלה לקבוצה אחת ---------- */

export function savedGroupJid() {
  try {
    const j = JSON.parse(fs.readFileSync(GROUP_FILE, 'utf-8'));
    return j?.jid || '';
  } catch {
    return '';
  }
}

export function saveGroupJid(jid) {
  const cur = savedGroupJid();
  if (!jid || cur === jid) return;
  try {
    fs.writeFileSync(GROUP_FILE, JSON.stringify({ jid, at: Date.now() }));
  } catch {}
}

function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 99;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

function tokenScore(token, q) {
  if (token === q) return 100;
  if (token.startsWith(q) && q.length >= 2) return 70;
  if (q.startsWith(token) && token.length >= 3) return 45;
  if (token.includes(q) && q.length >= 3) return 35;
  if (q.length >= 4 && token.length >= 4 && editDistance(token, q) <= 1) return 25;
  return 0;
}

/** חיפוש חכם: מילים, תחיליות, שגיאות כתיב קלות ומספרי טלפון. */
export function searchContacts(query, limit = 5) {
  const q = norm(query);
  const qd = digitsOf(query);
  const db = load();
  if (!q && qd.length < 3) return [];
  const words = q.split(' ').filter((w) => w.length >= 2);

  const qVariants = qd.length >= 4 ? phoneVariants(qd) : [];
  const scored = [];
  for (const c of db) {
    let score = 0;
    if (qVariants.length) {
      const hit = c.phones.some((p) => {
        const pv = phoneVariants(p);
        return pv.some((x) => qVariants.some((q2) => x === q2 || x.endsWith(q2) || q2.endsWith(x)));
      });
      if (hit) score += 300;
    }
    if (words.length) {
      let matchedAll = true;
      for (const w of words) {
        let best = 0;
        for (const t of c.tokens) best = Math.max(best, tokenScore(t, w));
        for (const t of c.orgTokens) best = Math.max(best, Math.round(tokenScore(t, w) * 0.6));
        if (!best) { matchedAll = false; break; }
        score += best;
      }
      if (!matchedAll) score = score > 200 ? score : 0;
    }
    if (score > 0) scored.push({ c, score });
  }
  scored.sort((a, b) => b.score - a.score);
  if (scored.length || words.length < 2) return scored.slice(0, limit).map((s) => s.c);

  // אין התאמה מלאה לכל המילים — מחזירים את מי שהתאים לחלק מהמילים (הכי קרוב)
  const partial = [];
  for (const c of db) {
    let matched = 0;
    let score = 0;
    for (const w of words) {
      let best = 0;
      for (const t of c.tokens) best = Math.max(best, tokenScore(t, w));
      if (best) { matched++; score += best; }
    }
    if (matched > 0) partial.push({ c, score: score + matched * 15, matched });
  }
  partial.sort((a, b) => b.matched - a.matched || b.score - a.score);
  return partial.slice(0, limit).map((s) => s.c);
}

const STOP = new Set([
  'שלום', 'תודה', 'בבקשה', 'אפשר', 'אולי', 'בסדר', 'אוקיי', 'אוקי', 'יפה', 'מדהים', 'מעניין', 'נכון', 'בטוח',
  'מה', 'מי', 'איך', 'למה', 'מתי', 'איפה', 'כמה', 'איזה', 'אני', 'אתה', 'את', 'הוא', 'היא', 'אנחנו', 'הם',
  'היום', 'מחר', 'אתמול', 'עכשיו', 'אחר', 'כל', 'עוד', 'גם', 'רק', 'אבל', 'כי', 'אם', 'לא', 'כן', 'יש', 'אין',
  'טוב', 'רע', 'חדש', 'גדול', 'קטן', 'בכלל', 'באמת', 'לגמרי', 'כנראה', 'בערך', 'בעיה', 'שאלה', 'תשובה',
  'בוקר', 'ערב', 'לילה', 'צהריים', 'שבוע', 'חודש', 'שנה', 'דקה', 'שעה', 'אנשים', 'אדם', 'חבר', 'קבוצה', 'בוט',
  'hello', 'thanks', 'please', 'okay', 'good', 'great', 'yes', 'not', 'the', 'and', 'you', 'what', 'who', 'how',
]);

/** איתור לפי טקסט חופשי בקבוצה — מחזיר התאמות חזקות בלבד (ומדלג על מילים גנריות). */
export function matchMention(text, limit = 2) {
  const rawWords = norm(text).split(' ').filter(Boolean);
  const words = [...new Set(rawWords.filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !STOP.has(w)))];
  // צירופים של שתי מילים עוקבות — מזהים שם מלא גם כשבודד המילה גנרי מדי
  const pairs = [];
  for (let i = 0; i < rawWords.length - 1; i++) {
    const a = rawWords[i];
    const b = rawWords[i + 1];
    if (a.length >= 2 && b.length >= 2 && !STOP.has(a) && !STOP.has(b)) pairs.push(`${a} ${b}`);
  }
  if (!words.length && !pairs.length) return [];
  const db = load();
  const best = new Map();
  for (const pr of pairs) {
    for (const c of db) {
      if (norm(c.name).includes(pr)) {
        const prev = best.get(c.i) || 0;
        if (prev < 120) best.set(c.i, 120);
      }
    }
  }
  for (const w of words) {
    const local = [];
    for (const c of db) {
      let s = 0;
      for (const t of c.tokens) {
        if (t === w) s = Math.max(s, 100);
        else if (t.length >= 4 && w.length >= 4 && t.startsWith(w)) s = Math.max(s, 70);
        else if (t.length >= 4 && w.startsWith(t)) s = Math.max(s, 55);
      }
      if (s >= 70) local.push([c.i, s]);
    }
    // מילה שמתאימה ליותר מדי אנשי קשר היא גנרית מדי — מדלגים עליה
    if (local.length > 3) continue;
    for (const [i, s] of local) {
      const prev = best.get(i) || 0;
      if (s > prev) best.set(i, s);
    }
  }
  return [...best.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([i]) => db[i]);
}

export function contactCard(c, { index = 0 } = {}) {
  const phones = c.phones.length ? c.phones.map((p) => `📞 ${p}`).join('\n') : '📞 אין מספר';
  const lines = [`👤 *${c.name || 'ללא שם'}*`];
  if (c.org) lines.push(`🏢 ${c.org}`);
  lines.push(phones);
  if (index) lines.unshift(`#${index}`);
  return lines.join('\n');
}

export function listContacts(page = 1, per = 12) {
  const db = load();
  const pages = Math.max(1, Math.ceil(db.length / per));
  const p = Math.min(Math.max(1, page), pages);
  const slice = db.slice((p - 1) * per, p * per);
  const lines = [`📇 *ספר אנשי הקשר* — ${db.length} רשומות · עמוד ${p}/${pages}`, ''];
  slice.forEach((c, i) => {
    const num = (p - 1) * per + i + 1;
    lines.push(`${num}. ${c.name || 'ללא שם'}${c.phones[0] ? ` — ${c.phones[0]}` : ''}`);
  });
  lines.push('', `לחיפוש: חפש-איש <שם או מילה> · לעמוד הבא: אנשי-קשר ${p + 1}`);
  return { text: lines.join('\n'), page: p, pages };
}

export function findByNumber(n) {
  const idx = Number(n);
  const db = load();
  return idx >= 1 && idx <= db.length ? db[idx - 1] : null;
}
