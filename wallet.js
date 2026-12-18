/**
 * 👛 ארנק — כלכלת המטבעות של הבוט (🪙).
 *
 * ארכיטקטורה בקצרה:
 *   • כל המשתמשים חולקים ארנק אחד גלובלי (wallet.json) — coins הם גלובליים,
 *     XP ורמות נשארים פר-קבוצה כמו שהיו (gd.points).
 *   • XP → מטבעות: כל 5 XP = 🪙1 (עד 250 ביום), עלייה ברמה = רמה × 15.
 *   • חנות: תארים (מופיעים בפרופיל ובמובילים) ופריטים (מגן רצף, מכפיל XP,
 *     אימוג׳י, כרטיס הגרלה, אוכל וצעצוע לחיה), ממוספרת 1..12.
 *   • חיות: אימוץ, האכלה, משחק, קרב — רמה/שובע/שמחה.
 *   • דו-קרב טריוויה: הזמנה → מקבל/מסרב → שאלה עם טיימר → פרס למנצח,
 *     אחוז לקופת הקבוצה.
 *   • בורסה קבוצתית: לכל חבר יש "מניה" שערכה נגזר מהפעילות השבועית,
 *     עם שינוי יומי ואחזקות.
 *   • הגרלה שבועית עם קופה, ליגה שבועית, אתגר אישי.
 *
 * שמירה: db נשמר ל-wallet.json בהשהיה קצרה, ועוד שמירה סופית ביציאה.
 */
import fs from 'node:fs';
import { gdata, save as saveStore, addPoints } from './advanced.js';
import { extractTarget } from './admin.js';

/* ================= קבועים ================= */

export const XP_PER_COIN = 5;
export const TRANSFER_MIN = 10;
const TRANSFER_MAX = 500;
const ROB_MAX = 500;
const PET_FIGHT_FEE_MAX = 50;
const DAILY_COIN_CAP = 250;
export const XP_PER_LEVEL = 50;

const DAILY_BASE = 100;
const DAILY_STEP = 25;
const DAILY_MAX = 300;
const WORK_MIN = 20;
const WORK_MAX = 120;
const WORK_EVERY_MS = 4 * 60 * 60 * 1000;

const FEED_EVERY_MS = 6 * 60 * 60 * 1000;
const PLAY_EVERY_MS = 3 * 60 * 60 * 1000;
const PET_FIGHT_MS = 15 * 60 * 1000;
const ADOPT_COST = 300;

const INVITE_TTL = 2 * 60 * 1000;
const DUEL_QUESTION_MS = 60 * 1000;
const DUEL_FEE = 0.1;

/* ================= אחסון ================= */

const DB = new URL('./wallet.json', import.meta.url);
let db = null;
let saveTimer = null;

function load() {
  if (db) return db;
  try {
    const raw = JSON.parse(fs.readFileSync(DB, 'utf-8'));
    db = raw && typeof raw === 'object' ? raw : {};
  } catch {
    db = {};
  }
  for (const k of ['users', 'groups', 'raffles', 'stocks', 'treasury']) {
    if (!db[k] || typeof db[k] !== 'object') db[k] = {};
  }
  return db;
}

function persist() {
  load();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { fs.writeFileSync(DB, JSON.stringify(db)); } catch {}
  }, 600);
}

export function saveWalletNow() {
  load();
  clearTimeout(saveTimer);
  try { fs.writeFileSync(DB, JSON.stringify(db)); } catch {}
}
process.on('beforeExit', () => { try { saveWalletNow(); } catch {} });

const digitsOf = (id) => String(id || '').split('@')[0].split(':')[0].replace(/\D/g, '');

let idResolver = null;
/** ממפה LID/מספר לזהות קנונית אחת — רושם מ-index (lidPnMap + הבעלים) */
export function setIdentityResolver(fn) {
  idResolver = typeof fn === 'function' ? fn : null;
}

/** ספרות הזהות הקנונית של משתמש (PN אם ידוע, אחרת המזהה כפי שהוא) */
function canonId(id) {
  const d = digitsOf(id);
  if (!d || !idResolver) return d;
  try {
    const mapped = idResolver(id, d);
    return mapped ? String(mapped) : d;
  } catch {
    return d;
  }
}
const fmt = (n) => Number(n || 0).toLocaleString('he-IL');

function dayStr(d = new Date()) {
  const x = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return x.toISOString().slice(0, 10);
}
function weekStr(d = new Date()) {
  const x = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  x.setDate(x.getDate() - x.getDay());
  return x.toISOString().slice(0, 10);
}

function defaults() {
  return {
    coins: 0, totalEarned: 0, earnedToday: 0, dayKey: '',
    streak: 0, lastDaily: 0, lastWork: 0, lastWheel: 0,
    xpCarry: 0, doubleUntil: 0, shieldCharges: 0,
    title: '', emoji: '', tickets: 0, petFood: 0, petToy: 0,
    pet: null, holdings: {},
    levels: {}, weeks: {}, leaguePaid: '', challengePaid: '',
    lastPetFight: 0,
  };
}

/** רשומת ארנק של משתמש */
export function W(userId, name) {
  const key = canonId(userId);
  if (!key) return null;
  const s = load();
  const w = (s.users[key] = Object.assign(defaults(), s.users[key] || {}));
  if (name && name !== w.name) w.name = String(name).slice(0, 40);
  if (w.dayKey !== dayStr()) {
    w.dayKey = dayStr();
    w.earnedToday = 0;
  }
  return w;
}

export function coinsOf(userId) {
  const w = W(userId);
  return w ? w.coins : 0;
}

function note(w, delta, why) {
  if (!w) return;
  w.log = Array.isArray(w.log) ? w.log : [];
  w.log.push({ at: Date.now(), d: Math.round(delta), why: String(why || '').slice(0, 40) });
  if (w.log.length > 20) w.log = w.log.slice(-20);
}

function addCoins(w, n, why = '', { toDaily = false } = {}) {
  const v = Math.max(0, Math.round(n));
  if (!v) return 0;
  note(w, v, why);
  w.coins += v;
  w.totalEarned = (w.totalEarned || 0) + v;
  if (toDaily) w.earnedToday = Math.min(DAILY_COIN_CAP, (w.earnedToday || 0) + v);
  persist();
  return v;
}

/** הוספת מטבעות לשימוש מודולים אחרים (משימות/פרסים) */
export function addCoinsPublic(w, n, why = '') {
  return addCoins(w, n, why);
}

export function spend(w, n, why = '') {
  const v = Math.max(0, Math.round(n));
  if (!w || w.coins < v) return false;
  note(w, -v, why);
  w.coins -= v;
  persist();
  return true;
}

function treasury(jid) {
  const s = load();
  return (s.treasury[jid] = Number(s.treasury[jid]) || 0);
}
function addTreasury(jid, n) {
  const s = load();
  s.treasury[jid] = Math.max(0, Math.round((Number(s.treasury[jid]) || 0) + n));
  persist();
  return s.treasury[jid];
}

/* ================= XP ורמות ================= */

let xpNotifier = null;
/** רישום מאזין לעליית רמה — מקבל ({jid, userId, name, from, to, coins}) */
export function setXpNotifier(fn) {
  xpNotifier = typeof fn === 'function' ? fn : null;
}

export function levelFromPoints(p) {
  return 1 + Math.floor(Math.max(0, p) / XP_PER_LEVEL);
}
function pointsFor(jid, userId) {
  const pts = gdata(jid).points || {};
  const direct = Number(pts[userId] || 0);
  const want = canonId(userId);
  let best = direct;
  for (const [k, v] of Object.entries(pts)) {
    if (canonId(k) === want) best = Math.max(best, Number(v) || 0);
  }
  return best;
}

export function xpGain(jid, userId, name, xp = 1) {
  const w = W(userId, name);
  if (!w) return 0;
  const mult = w.doubleUntil > Date.now() ? 2 : 1;
  const gave = Math.max(1, Math.round(xp * mult));

  addPoints(jid, userId, gave);
  const lvl = levelFromPoints(pointsFor(jid, userId));
  w.levels = w.levels || {};
  if (w.levels[jid] == null) {
    w.levels[jid] = lvl;
  } else if (lvl > w.levels[jid]) {
    const from = w.levels[jid];
    let bonus = 0;
    for (let L = from + 1; L <= lvl; L++) bonus += addCoins(w, L * 15, 'עלייה ברמה');
    w.levels[jid] = lvl;
    if (xpNotifier) {
      try {
        Promise.resolve(xpNotifier({ jid, userId, name: w.name || name, from, to: lvl, coins: bonus }))
          .catch((e) => console.warn('xp notifier:', String(e?.message || e).slice(0, 100)));
      } catch {}
    }
  }

  w.xpCarry = (w.xpCarry || 0) + gave;
  const coins = Math.floor(w.xpCarry / XP_PER_COIN);
  if (coins > 0) {
    w.xpCarry -= coins * XP_PER_COIN;
    const room = Math.max(0, DAILY_COIN_CAP - (w.earnedToday || 0));
    const give = Math.min(coins, room);
    if (give > 0) addCoins(w, give, 'רמת פעילות', { toDaily: true });
  }
  persist();
  return gave;
}

const lastMsgPoint = {};
export function xpMessage(jid, userId, name) {
  const key = `${jid}|${userId}`;
  if (Date.now() - (lastMsgPoint[key] || 0) < 20000) return;

  lastMsgPoint[key] = Date.now();
  const s = load();
  const g = (s.groups[jid] = s.groups[jid] || { week: '', counts: {} });
  const wk = weekStr();
  if (g.week !== wk) { g.week = wk; g.counts = {}; }
  const dig = canonId(userId);
  g.counts[dig] = (g.counts[dig] || 0) + 1;

  const w = W(userId, name);
  if (w) {
    w.weeks = w.weeks || {};
    const cur = w.weeks[jid];
    if (!cur || cur.week !== wk) w.weeks[jid] = { week: wk, n: 1 };
    else cur.n += 1;
  }
  persist();
  xpGain(jid, userId, name, 1);
}

function weeklyMsgs(jid, dig) {
  const g = load().groups[jid];
  if (!g || g.week !== weekStr()) return 0;
  return g.counts?.[dig] || 0;
}

/* ================= חנות ================= */

const TITLES = [
  { name: 'די-ג׳יי', price: 1500 },
  { name: 'ינשוף לילה', price: 1000 },
  { name: 'גאון', price: 3000 },
  { name: 'מלך הקבוצה', price: 8000 },
  { name: 'אגדה', price: 25000 },
  { name: 'מיליונר', price: 75000 },
];

const ITEMS = [
  { key: 'shield', name: 'מגן רצף / יום חסד', price: 500 },
  { key: 'double', name: 'מכפיל XP כפול לשעה', price: 400 },
  { key: 'emoji', name: 'אימוג׳י אישי ליד השם', price: 300 },
  { key: 'ticket', name: 'כרטיס הגרלה שבועית', price: 50 },
  { key: 'food', name: 'אוכל לחיה', price: 30 },
  { key: 'toy', name: 'צעצוע לחיה', price: 60 },
];

const SHOP = [
  ...TITLES.map((t) => ({ type: 'title', name: t.name, price: t.price, stack: false, need: 'text' })),
  ...ITEMS.map((i) => ({
    type: 'item', key: i.key, name: i.name, price: i.price, stack: true,
    need: i.key === 'emoji' ? 'emoji' : 'none',
  })),
];

const STACKABLE = new Set(['ticket', 'food', 'toy', 'shield', 'double']);

function emojiOf(s) {
  const m = String(s || '').match(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/gu);
  return m ? [...new Set(m)].slice(0, 3).join('') : '';
}

function shopText(w) {
  const rows = SHOP.map((it, i) => `${i + 1}. ${it.type === 'title' ? '🏷️' : '🎁'} *${it.name}* — ${fmt(it.price)} 🪙${it.type === 'title' ? ' (תואר)' : ''}`);
  return [
    '🛒 *החנות*',
    '',
    rows.join('\n'),
    '',
    `לקנייה: *קנה <מספר>* · למשל קנה 10 · קנייה מרובה: *קנה 10 5*`,
    `🪙 היתרה שלך: ${fmt(w.coins)}`,
  ].join('\n');
}

function buy(w, idx, qty, extra) {
  const it = SHOP[idx];
  if (!it) return { text: '🛒 אין מוצר במספר הזה — *חנות* כדי לראות את הרשימה.' };
  const n = Math.max(1, Math.min(100, qty || 1));
  if (n > 1 && !STACKABLE.has(it.key)) return { text: `🛒 *${it.name}* נקנה רק אחד בכל פעם.` };

  if (it.type === 'title') {
    if (w.coins < it.price) return { text: `🪙 אין לך מספיק — חסרים ${fmt(it.price - w.coins)} (יש ${fmt(w.coins)}).` };
    spend(w, it.price);
    w.title = it.name;
    persist();
    return { text: `🏷️ קנית את התואר *${it.name}* — הוא יופיע בפרופיל ובטבלת המובילים ✅\n🪙 יתרה: ${fmt(w.coins)}` };
  }

  if (it.need === 'emoji') {
    const em = emojiOf(extra);
    if (!em) return { text: '😀 כתוב איזה אימוג׳י: *קנה 9 😀*' };
    if (w.coins < it.price) return { text: `🪙 אין לך מספיק — חסרים ${fmt(it.price - w.coins)}.` };
    spend(w, it.price);
    w.emoji = em;
    persist();
    return { text: `😀 האימוג׳י שלך: ${em} — יופיע ליד השם ✅\n🪙 יתרה: ${fmt(w.coins)}` };
  }

  const total = it.price * n;
  if (w.coins < total) return { text: `🪙 אין לך מספיק — ${n} × ${fmt(it.price)} = ${fmt(total)}, ויש לך ${fmt(w.coins)}.` };
  spend(w, total);

  if (it.key === 'ticket') w.tickets += n;
  else if (it.key === 'food') w.petFood += n;
  else if (it.key === 'toy') w.petToy += n;
  else if (it.key === 'shield') w.shieldCharges += n;
  else if (it.key === 'double') w.doubleUntil = Math.max(Date.now(), w.doubleUntil || 0) + n * 60 * 60 * 1000;
  persist();

  const inv = {
    ticket: `🎟️ כרטיסי הגרלה: ${w.tickets}`,
    food: `🍖 אוכל לחיה: ${w.petFood}`,
    toy: `🧸 צעצוע לחיה: ${w.petToy}`,
    shield: `🛡️ מגני רצף: ${w.shieldCharges}`,
    double: `⚡ XP כפול פעיל עד ${new Date(w.doubleUntil).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}`,
  }[it.key];
  return { text: `✅ קנית ${n > 1 ? `${n} × ` : ''}*${it.name}* ב-${fmt(total)} 🪙\n${inv}\n🪙 יתרה: ${fmt(w.coins)}` };
}

/* ================= חיות ================= */

const PETS = ['חתול', 'כלב', 'ביצה', 'דרקון', 'שועל', 'ינשוף', 'ארנב'];
const PET_EMOJI = { חתול: '🐱', כלב: '🐶', ביצה: '🥚', דרקון: '🐲', שועל: '🦊', ינשוף: '🦉', ארנב: '🐰' };
const PET_PER_LEVEL = 100;

const PET_MOVES = [
  'מכה מהירה עם הכפה',
  'זינוק מהפינה',
  'נשיכה קטנה באוזן',
  'תפיסה באמצע קפיצה',
  'התחמקות ואז מהלומה',
  'הצלפה בזנב',
  'דחיפה עם הראש',
  'גלגול מהיר вокруг היריב',
];

const petLabel = (p) => `${PET_EMOJI[p.kind] || '🐾'} *${p.name}* (${p.kind})`;
const petPower = (p) => (p.level || 1) * 10 + Math.round((p.joy || 0) / 5) + Math.round((p.hunger || 0) / 5);

function petAddXp(p, n) {
  p.xp = (p.xp || 0) + n;
  let up = 0;
  while (p.xp >= PET_PER_LEVEL * (p.level || 1)) {
    p.xp -= PET_PER_LEVEL * (p.level || 1);
    p.level = (p.level || 1) + 1;
    up++;
  }
  return up;
}

const FEED_FLAVOR = ['אכל/ה בתיאבון!', 'טרף/ה את הכול בשנייה 🐾', 'ליקק/ה את הקערה עד הסוף', 'מכשכש/ת בזנב מהתרגשות', 'נהם/ה בהנאה ורץ/ה לעוד'];
const PLAY_FLAVOR = ['רדף/ה אחרי הצעצוע!', 'קפץ/ה על הכדור בשמחה', 'התגלגל/ה על הרצפה מרוב כיף', 'שיחק/ה מחבואים וצחק/ה', 'הביא/ה את הצעצוע בחזרה בגאווה'];
const pickFlavor = (arr) => arr[Math.floor(Math.random() * arr.length)];

function petView(p) {
  const bar = (v) => '▰'.repeat(Math.round((v || 0) / 10)) + '▱'.repeat(10 - Math.round((v || 0) / 10));
  return [
    `${petLabel(p)}`,
    `⭐ רמה ${p.level || 1} · XP ${p.xp || 0}/${PET_PER_LEVEL * (p.level || 1)}`,
    `🍖 שובע: ${bar(p.hunger)} ${Math.round(p.hunger || 0)}%`,
    `🎾 שמחה: ${bar(p.joy)} ${Math.round(p.joy || 0)}%`,
    `💪 כוח: ${petPower(p)}`,
  ].join('\n');
}

/* ================= דו-קרב טריוויה ================= */

const DUEL_BANK = [
  { q: 'מהי עיר הבירה של צרפת?', o: ['ליון', 'פריז', 'מרסיי', 'ניס'], c: 1 },
  { q: 'כמה ימים יש בשנה מעוברת?', o: ['365', '366', '364', '367'], c: 1 },
  { q: 'מהו היסוד הכימי שמסומן Fe?', o: ['זהב', 'כסף', 'ברזל', 'נחושת'], c: 2 },
  { q: 'מי צייר את המונה ליזה?', o: ['מיכלאנג׳לו', 'דה וינצ׳י', 'ואן גוך', 'פיקאסו'], c: 1 },
  { q: 'מהי המדינה הגדולה בעולם בשטח?', o: ['סין', 'קנדה', 'רוסיה', 'ארה״ב'], c: 2 },
  { q: 'כמה שחקנים בקבוצת כדורגל על המגרש?', o: ['10', '11', '12', '9'], c: 1 },
  { q: 'מהו האוקיינוס הגדול בעולם?', o: ['האטלנטי', 'ההודי', 'השקט', 'הצפוני'], c: 2 },
  { q: 'באיזו שנה הוקמה מדינת ישראל?', o: ['1945', '1948', '1950', '1947'], c: 1 },
  { q: 'מהו התחילית של מים?', o: ['H2O', 'CO2', 'O2', 'NaCl'], c: 0 },
  { q: 'מי כתב את ״התקווה״?', o: ['ביאליק', 'נפתלי הרץ אימבר', 'ז׳בוטינסקי', 'טשרניחובסקי'], c: 1 },
];

const LETTERS = ['א', 'ב', 'ג', 'ד'];
const invites = new Map();
const duels = new Map();
const inviteKey = (jid, id) => `${jid}|${canonId(id)}`;

function makeQuestion() {
  const b = DUEL_BANK[Math.floor(Math.random() * DUEL_BANK.length)];
  return { q: b.q, o: b.o.slice(), c: b.c };
}

function endDuel(jid, winner, reason) {
  const d = duels.get(jid);
  if (!d || d.done) return;
  d.done = true;
  clearTimeout(d.timer);
  duels.delete(jid);

  const a = W(d.p1), b = W(d.p2);
  const pot = d.amount;
  const isPlayer = winner && [d.p1, d.p2].some((p) => canonId(p) === canonId(winner));
  if (isPlayer) {
    const ww = W(winner);
    const fee = Math.round(pot * DUEL_FEE * 2);
    addCoins(ww, pot * 2 - fee);
    addTreasury(jid, fee);
    d.sock.sendMessage(jid, {
      text: `🏆 *${tag(ww)} ניצח/ה בדו-קרב!* +${fmt(pot * 2 - fee)} 🪙 (${fmt(fee)} 🪙 לקופת הקבוצה)`,
    }).catch(() => {});
  } else {
    if (a) addCoins(a, pot);
    if (b) addCoins(b, pot);
    d.sock.sendMessage(jid, { text: '⏱️ הזמן נגמר בלי תשובה נכונה — הכסף הוחזר לשני השחקנים.' }).catch(() => {});
  }
}

function duelText(d) {
  return [
    `⚔️ *דו-קרב טריוויה* — ${fmt(d.amount)} 🪙 כל אחד`,
    ``,
    `❓ ${d.q}`,
    ...d.o.map((o, i) => `${i + 1}. ${o}`),
    ``,
    `ענו כאן עם המספר (*1-4*) — ${Math.round(DUEL_QUESTION_MS / 1000)} שניות!`,
  ].join('\n');
}

/* ================= בורסה קבוצתית ================= */

function stockPrice(jid, dig) {
  const msgs = weeklyMsgs(jid, dig);
  const w = load().users[dig] || {};
  const lvl = Object.values(w.levels || {}).sort((a, b) => b - a)[0] || 1;
  const base = 100 + msgs * 15 + lvl * 20;
  const noise = (Number(dig.slice(-2)) || 7) % 11;
  return Math.round(base + noise);
}

function stockMeta(jid, dig) {
  const s = load();
  const k = `${jid}|${dig}`;
  const today = dayStr();
  const price = stockPrice(jid, dig);
  const meta = (s.stocks[k] = s.stocks[k] || { day: today, prevClose: price });
  if (meta.day !== today) { meta.day = today; meta.prevClose = meta.lastPrice || price; }
  meta.lastPrice = price;
  persist();
  return { price, prevClose: meta.prevClose || price };
}

function groupStocks(jid) {
  const s = load();
  const gd = gdata(jid);
  const digs = new Set(Object.keys(s.groups[jid]?.counts || {}));
  for (const id of Object.keys(gd.points || {})) digs.add(canonId(id));
  const list = [...digs].filter(Boolean).map((dig) => {
    const { price, prevClose } = stockMeta(jid, dig);
    const w = s.users[dig];
    return { dig, name: w?.name || gd.names?.[`${dig}@s.whatsapp.net`] || dig, price, prevClose, msgs: weeklyMsgs(jid, dig) };
  });
  return list.sort((a, b) => b.price - a.price);
}

/* ================= רכיבי תצוגה ================= */

const tag = (w, fallback) => {
  const nm = fallback || w?.name || 'משתמש';
  return `${w?.emoji ? `${w.emoji} ` : ''}${nm}${w?.title ? ` · ${w.title}` : ''}`;
};

function walletText(w, { jid, userId, extra = '' } = {}) {
  const lvl = jid ? levelFromPoints(pointsFor(jid, userId)) : 1;
  const next = (lvl + 1) * 15;
  const lines = [
    `👛 *הארנק של ${tag(w)}*`,
    `🪙 יתרה: *${fmt(w.coins)}*`,
    `📈 היום: ${fmt(w.earnedToday)}/${DAILY_COIN_CAP}`,
    `🏅 רמה ${lvl} · 🔜 עלייה לרמה ${lvl + 1} = +${next} 🪙`,
    `🔥 רצף יומי: ${w.streak || 0}${w.shieldCharges ? ` 🛡️×${w.shieldCharges}` : ''}`,
  ];
  if (w.pet) lines.push(`🐾 ${PET_EMOJI[w.pet.kind] || '🐾'} ${w.pet.name} · רמה ${w.pet.level || 1}`);
  if (w.holdings && Object.keys(w.holdings).length) lines.push(`📈 מניות: ${Object.keys(w.holdings).length} אחזקות`);
  if (extra) lines.push(extra);
  lines.push('', `➕ *יומי* · *עבודה* · *גלגל* · *חנות* · *החיה שלי* · *בורסה* · *הגרלה* · *עשירים*`);
  return lines.join('\n');
}

/** שולח טבלה כתמונה; מחזיר false אם לא הצליח (ואז נופלים לטקסט). */
async function sendTableImage(sock, jid, spec, caption) {
  try {
    const { renderTablePng } = await import('./assistant.js');
    const png = await renderTablePng(spec);
    await sock.sendMessage(jid, { image: png, caption });
    return true;
  } catch {
    return false;
  }
}

/* ================= הפקודה המרכזית ================= */

/**
 * מטפל בכל פקודות הארנק. מחזיר true אם הפקודה טופלה.
 * ctx: { sock, msg, jid, text, prefix, usedPrefix, isGroup, sender, name, isAdmin, isOwner }
 */
export async function handleWallet(ctx) {
  const { sock, msg, jid, prefix = '!', usedPrefix, isGroup } = ctx;
  const sender = ctx.sender || msg?.key?.participant || jid;
  const senderDig = canonId(sender);
  let text = String(ctx.text || '').trim();
  if (!text) return false;

  const w = W(sender, ctx.name || '');
  if (!w) return false;

  const send = async (t, mentions = []) => {
    try { await sock.sendMessage(jid, { text: t, mentions }, { quoted: msg }); } catch {}
    return true;
  };

  /* --- מענה לדו-קרב פעיל (גם בלי !) --- */
  const liveDuel = duels.get(jid);
  if (liveDuel && !usedPrefix) {
    const isPlayer = [liveDuel.p1, liveDuel.p2].some((p) => canonId(p) === senderDig);
    if (!isPlayer) return false;
    const picked = (/^[1-4]$/.test(text) && +text) || (LETTERS.includes(text) ? LETTERS.indexOf(text) + 1 : 0);
    if (picked) {
      if (liveDuel.answers.has(senderDig)) return send('⚔️ כבר ענית בדו-קרב הזה.');
      liveDuel.answers.set(senderDig, picked);
      if (picked === liveDuel.c + 1) { endDuel(jid, sender); return send('✅ ענית נכון!'); }
      if (liveDuel.answers.size >= 2) {
        endDuel(jid, null);
        return send('❌ לא נכון — ושניכם טעיתם, הכסף חזר אליכם.');
      }
      return send('❌ לא נכון — היריב עוד יכול לענות.');
    }
    return false;
  }

  /* --- קבלת/דחיית הזמנה (בלי !) --- */
  if (!usedPrefix && /^(מקבל|מאשר|מסכים)$/.test(text)) {
    const inv = invites.get(inviteKey(jid, sender));
    if (!inv) return false;
    invites.delete(inviteKey(jid, sender));
    if (Date.now() - inv.at > INVITE_TTL) return send('⚔️ ההזמנה פגה (2 דקות).');
    const a = W(inv.from), b = W(sender);
    if (!a || !b) return send('⚔️ שחקן לא נמצא.');
    if (a.coins < inv.amount) return send(`⚔️ ל-${tag(a)} כבר אין ${fmt(inv.amount)} 🪙.`);
    if (b.coins < inv.amount) return send(`⚔️ אין לך ${fmt(inv.amount)} 🪙.`);
    spend(a, inv.amount);
    spend(b, inv.amount);
    const q = makeQuestion();
    const d = { p1: inv.from, p2: sender, amount: inv.amount, ...q, answers: new Map(), sock, done: false };
    d.timer = setTimeout(() => endDuel(jid, null), DUEL_QUESTION_MS);
    if (d.timer?.unref) d.timer.unref();
    duels.set(jid, d);
    return send(`⚔️ *הדו-קרב מתחיל!* ${tag(a)} נגד ${tag(b)}\n\n${duelText(d)}`, [inv.from, sender]);
  }
  if (!usedPrefix && /^(מסרב|לא מקבל|נסיגה)$/.test(text)) {
    const inv = invites.get(inviteKey(jid, sender));
    if (!inv) return false;
    invites.delete(inviteKey(jid, sender));
    return send('🙅 ההזמנה נדחתה.');
  }

  if (!usedPrefix) return false;
  text = text.replace(/^[!/]+\s*/, '');
  const cmd = text.split(/\s+/)[0];
  const rest = text.slice(cmd.length).trim();
  const full = text;
  const argNum = (s = rest) => Number((s.replace(/@\d+/g, '').match(/\d+/) || [])[0] || 0);

  /* --- 👛 ארנק / פרופיל / עשירים --- */
  if (/^(ארנק|wallet|יתרה|כסף)$/i.test(cmd)) {
    return send(walletText(w, { jid, userId: sender }));
  }

  if (/^(פרופיל|profile|כרטיס)$/i.test(cmd)) {
    const targetRaw = extractTarget(msg);
    const target = targetRaw || sender;
    const tw = W(target);
    if (!tw) return send('👤 לא זיהיתי את המשתמש.');
    const lvl = levelFromPoints(pointsFor(jid, target));
    const lines = [
      `👤 *${tag(tw, ctx.name || tw.name)}*`,
      tw.title ? `🏷️ תואר: *${tw.title}*` : '🏷️ אין תואר עדיין — *חנות*',
      `🪙 ${fmt(tw.coins)} · 🏅 רמה ${lvl} · 🔥 רצף ${tw.streak || 0}`,
    ];
    if (tw.pet) lines.push(petView(tw.pet));
    return send(lines.join('\n'), target ? [target] : []);
  }

  /* --- 📊 רמה — סטטיסטיקות מלאות שלי ושל החיה --- */
  if (/^(רמה|רמות|level|סטטיסטיקות|סטטיסטיקה)$/i.test(cmd)) {
    const targetRaw = extractTarget(msg);
    const targetId = targetRaw || sender;
    const tw = W(targetId);
    if (!tw) return send('לא זיהיתי את המשתמש.');
    const pts = Number(pointsFor(jid, targetId) || 0);
    const lvl = levelFromPoints(pts);
    const intoLevel = pts % XP_PER_LEVEL;
    const need = XP_PER_LEVEL - intoLevel;
    const msgs = weeklyMsgs(jid, canonId(targetId));
    const rank = Object.entries(gdata(jid).points || {})
      .map(([id, p]) => [canonId(id), Number(p) || 0])
      .sort((a, b) => b[1] - a[1])
      .findIndex(([id]) => id === canonId(targetId)) + 1;

    const lines = [
      `📊 *${tag(tw, tw.name)}*`,
      '',
      '*השחקן*',
      `🏅 רמה *${lvl}* · ${fmt(pts)} XP`,
      `📈 התקדמות: ${intoLevel}/${XP_PER_LEVEL} לרמה ${lvl + 1} (עוד ${need} XP)`,
      `🪙 יתרה: ${fmt(tw.coins)} · הרווחת היום: ${fmt(tw.earnedToday)}/${DAILY_COIN_CAP}`,
      `🔥 רצף יומי: ${tw.streak || 0}${tw.shieldCharges ? ` · 🛡️ מגנים: ${tw.shieldCharges}` : ''}`,
      `💬 הודעות השבוע בקבוצה: ${msgs}${rank > 0 ? ` · מקום ${rank} בטבלה` : ''}`,
      `🎯 אתגר שבועי: ${tw.weeks?.[jid]?.week === weekStr() ? tw.weeks[jid].n : 0}/50`,
      tw.title || tw.emoji ? `🏷️ ${tw.title ? `תואר: ${tw.title}` : ''}${tw.emoji ? ` · ${tw.emoji}` : ''}` : '🏷️ אין תואר עדיין',
    ];

    if (tw.pet) {
      const p = tw.pet;
      const perLevel = PET_PER_LEVEL * (p.level || 1);
      lines.push(
        '',
        '*החיה*',
        `${PET_EMOJI[p.kind] || '🐾'} ${p.name} · רמה *${p.level || 1}*`,
        `⭐ XP: ${p.xp || 0}/${perLevel} (עוד ${Math.max(0, perLevel - (p.xp || 0))} לרמה הבאה)`,
        `🍖 שובע: ${Math.round(p.hunger || 0)}% · 🎾 שמחה: ${Math.round(p.joy || 0)}%`,
        `💪 כוח בקרב: ${petPower(p)}`,
        `🍽️ האכלות: ${p.feeds || 0}${p.lastFeed ? ` · האכלה אחרונה: ${dayStr(new Date(p.lastFeed))}` : ''}`,
      );
    } else {
      lines.push('', '*החיה*', '🐾 אין חיה — אמץ עם *אמץ חתול מיצי* (300 🪙)');
    }

    return send(lines.join('\n'), targetRaw ? [targetRaw] : []);
  }

  /* --- 🎒 תיק — מה יש לי בפנים --- */
  if (/^(תיק|inventory|bag)$/i.test(cmd)) {
    const lines = [`🎒 *התיק של ${tag(w)}*`, ''];
    lines.push(`🍖 אוכל לחיה: *${w.petFood || 0}*`);
    lines.push(`🧸 צעצוע לחיה: *${w.petToy || 0}*`);
    lines.push(`🎟️ כרטיסי הגרלה: *${w.tickets || 0}*`);
    lines.push(`🛡️ מגני רצף (יום חסד): *${w.shieldCharges || 0}*`);
    if (w.doubleUntil > Date.now()) {
      const mins = Math.ceil((w.doubleUntil - Date.now()) / 60000);
      lines.push(`⚡ מכפיל XP פעיל: עוד ${mins} דק׳`);
    } else {
      lines.push('⚡ מכפיל XP: אין');
    }
    if (w.title) lines.push(`🏷️ תואר: *${w.title}*`);
    if (w.emoji) lines.push(`😀 אימוג׳י: ${w.emoji}`);
    if (w.pet) {
      lines.push('', petView(w.pet));
    } else {
      lines.push('', '🐾 אין חיה — אמץ עם *אמץ חתול מיצי* (300 🪙)');
    }
    const holds = Object.entries(w.holdings || {}).filter(([k, v]) => k.startsWith(`${jid}|`) && v > 0);
    if (holds.length) {
      const list = groupStocks(jid);
      const rows = holds.map(([k, shares]) => {
        const dig = k.split('|')[1];
        const st = list.find((x) => x.dig === dig);
        const px = st?.price || stockPrice(jid, dig);
        return `• ${st?.name || dig}: ${shares.toFixed(2)} מניות (${fmt(Math.round(shares * px))} 🪙)`;
      });
      lines.push('', '📈 *אחזקות בבורסה:*', ...rows);
    }
    lines.push('', `💰 יתרה: *${fmt(w.coins)}* 🪙`);
    return send(lines.join('\n'));
  }

  if (/^(עשירים|rich|טבלת-מטבעות)(?:\s+(תמונה|image|כתמונה|טקסט|text))?$/i.test(full.trim())) {
    const s = load();
    const top = Object.entries(s.users).sort((a, b) => (b[1].coins || 0) - (a[1].coins || 0)).slice(0, 10);
    if (!top.length) return send('💰 עוד אין מטבעות לאף אחד — דברו בקבוצה כדי להרוויח!');
    if (/(תמונה|image|כתמונה)/i.test(full)) {
      const rows = top.map(([dig, u], i) => [String(i + 1), String(u.name || dig.split('@')[0]), `🪙 ${fmt(u.coins)}`]);
      const ok = await sendTableImage(sock, jid, { title: '', headers: ['#', 'שם', 'מטבעות'], rows }, '🏆 *עשירי הבוט* (כל הקבוצות)');
      if (ok) return true;
    }
    const lines = top.map(([dig, u], i) => {
      const medal = ['🥇', '🥈', '🥉'][i] || `${i + 1}.`;
      return `${medal} ${tag(u, u.name || dig)} — ${fmt(u.coins)} 🪙`;
    });
    return send(`🏆 *עשירי הבוט* (כל הקבוצות)\n\n${lines.join('\n')}`);
  }

  /* --- 🏆 היכל התהילה --- */
  if (/^(שיאים|היכל-תהילה|records|hall-of-fame)$/i.test(cmd)) {
    const st = load();
    const users = Object.entries(st.users || {});
    if (!users.length) return send('🏆 עוד אין נתונים — התחילו לכתוב בקבוצה כדי לצבור.');
    const nm = (dig, u) => String(u.name || dig.split('@')[0]);
    const best = (field) => users.slice().sort((a, b) => (Number(b[1][field]) || 0) - (Number(a[1][field]) || 0))[0];
    const richest = best('coins');
    const earner = best('totalEarned');
    const streak = best('streak');
    let levelTop = null;
    for (const [dig, u] of users) {
      const lv = Math.max(0, ...Object.values(u.levels || {}).map((v) => Number(v) || 0));
      if (!levelTop || lv > levelTop[1]) levelTop = [dig, lv, u];
    }
    const lines = [
      '🏆 *היכל התהילה של הבוט*',
      '',
      `💰 העשיר ביותר: *${nm(richest[0], richest[1])}* — ${fmt(richest[1].coins || 0)} 🪙`,
      `📈 הרוויח הכי הרבה: *${nm(earner[0], earner[1])}* — ${fmt(earner[1].totalEarned || 0)} 🪙`,
      `🔥 הרצף הארוך: *${nm(streak[0], streak[1])}* — ${streak[1].streak || 0} ימים`,
    ];
    if (levelTop) lines.push(`⭐ הרמה הגבוהה: *${nm(levelTop[0], levelTop[2])}* — רמה ${levelTop[1]}`);
    lines.push('', `👥 סה״כ ${users.length} שחקנים בארנק`);
    return send(lines.join('\n'));
  }

  /* --- 🎲 הימור מהיר --- */
  {
    const m = full.trim().match(/^(הימור|הימורים|bet)\s+([\d.,]+)$/i);
    if (m) {
      const amount = argNum(m[2]);
      if (!amount || amount < 10) return send(`🎲 הימור מינימלי 10 🪙. דוגמה: ${prefix}הימור 50`);
      if (amount > 500) return send('🎲 הימור מקסימלי 500 🪙.');
      const last = w.lastBet || 0;
      if (Date.now() - last < 60000) return send(`⏳ הימור אחד בדקה — נסו בעוד ${Math.ceil((60000 - (Date.now() - last)) / 1000)} שניות.`);
      if (!spend(w, amount, 'הימור')) return send(`😕 אין לך מספיק מטבעות (יש ${fmt(w.coins)} 🪙).`);
      w.lastBet = Date.now();
      const win = Math.random() < 0.47;
      if (win) {
        const prize = Math.round(amount * 1.9);
        addCoins(w, prize, 'זכייה בהימור');
        return send(`🎲 *זכייה!* +${fmt(prize)} 🪙 (הימור ${fmt(amount)})\n🪙 יתרה: ${fmt(w.coins)}`);
      }
      return send(`🎲 *הפסדת* ${fmt(amount)} 🪙.\n🪙 יתרה: ${fmt(w.coins)}\nנסו שוב בעוד דקה.`);
    }
  }

  /* --- 📜 היסטוריית תנועות --- */
  if (/^(היסטוריה|תנועות|היסטוריה-ארנק|history)$/i.test(cmd)) {
    const log = Array.isArray(w.log) ? w.log.slice(-10).reverse() : [];
    if (!log.length) return send('📜 עוד אין תנועות בארנק. נסה *יומי* או *עבודה*.');
    const lines = log.map((e) => {
      const t = new Date(e.at).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
      const sign = e.d > 0 ? '+' : '';
      return `${e.d > 0 ? '🟢' : '🔴'} ${t} · ${sign}${fmt(e.d)} 🪙${e.why ? ` — ${e.why}` : ''}`;
    });
    return send(`📜 *10 התנועות האחרונות*\n\n${lines.join('\n')}\n\n🪙 יתרה: ${fmt(w.coins)}`);
  }

  /* --- 🎁 יומי --- */
  if (/^(יומי|יומית|daily)$/i.test(cmd)) {
    const now = Date.now();
    const today = dayStr();
    if (w.lastDaily && dayStr(new Date(w.lastDaily)) === today) {
      return send('🎁 כבר לקחת את המתנה היומית היום — נסו שוב מחר 🙂');
    }
    const last = w.lastDaily ? dayStr(new Date(w.lastDaily)) : '';
    const yest = dayStr(new Date(now - 86400000));
    const before = dayStr(new Date(now - 2 * 86400000));
    let note = '';
    if (last === yest) w.streak = (w.streak || 0) + 1;
    else if (last === before && (w.shieldCharges || 0) > 0) {
      w.shieldCharges -= 1;
      w.streak = (w.streak || 0) + 1;
      note = '\n🛡️ מגן הרצף נשרף — הרצף נשמר!';
    } else w.streak = 1;

    const gift = Math.min(DAILY_MAX, DAILY_BASE + (w.streak - 1) * DAILY_STEP);
    w.lastDaily = now;
    addCoins(w, gift, 'מתנה יומית');
    import('./missions.js').then((m) => m.bumpMission(jid, sender, 'daily')).catch(() => {});
    return send(`🎁 *מתנה יומית:* +${fmt(gift)} 🪙\n🔥 רצף: ${w.streak} (מחר: +${Math.min(DAILY_MAX, DAILY_BASE + w.streak * DAILY_STEP)})${note}\n🪙 יתרה: ${fmt(w.coins)}`);
  }

  /* --- 💼 עבודה --- */
  if (/^(עבודה|work)$/i.test(cmd)) {
    const now = Date.now();
    if (now - (w.lastWork || 0) < WORK_EVERY_MS) {
      const left = Math.ceil((WORK_EVERY_MS - (now - w.lastWork)) / 60000);
      return send(`💼 עוד ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} שעות ותוכל לעבוד שוב.`);
    }
    const jobs = [
      ['די-ג׳יי באירוע 🎧', 1.4], ['שליחויות 📦', 1], ['בריסטה ☕', 1.1], ['תיקון אופניים 🚲', 1.2],
      ['צילום חתולים 📸', 1.3], ['גינון 🌿', 0.9], ['מכירת לימונדה 🍋', 0.8], ['מורה פרטי 📚', 1.25],
    ];
    const [job, mult] = jobs[Math.floor(Math.random() * jobs.length)];
    const pay = Math.round((WORK_MIN + Math.random() * (WORK_MAX - WORK_MIN)) * mult);
    w.lastWork = now;
    addCoins(w, pay, 'עבודה');
    return send(`💼 עבדת כ${job} והרווחת *+${fmt(pay)}* 🪙\n🪙 יתרה: ${fmt(w.coins)}`);
  }

  /* --- 🎡 גלגל --- */
  if (/^(גלגל|wheel|מזל)$/i.test(cmd)) {
    if (w.lastWheel && dayStr(new Date(w.lastWheel)) === dayStr()) {
      return send('🎡 סיבוב אחד ביום — נסו שוב מחר 🙂');
    }
    w.lastWheel = Date.now();
    const r = Math.random();
    if (r < 0.4) { const v = 20 + Math.floor(Math.random() * 80); addCoins(w, v, 'גלגל'); return send(`🎡 הגלגל נעצר על *${fmt(v)} 🪙*! 🎉\n🪙 יתרה: ${fmt(w.coins)}`); }
    if (r < 0.6) { addCoins(w, 150, 'גלגל'); return send(`🎡 *+150 🪙!* סיבוב מוצלח 🎉\n🪙 יתרה: ${fmt(w.coins)}`); }
    if (r < 0.75) { w.tickets += 1; persist(); return send(`🎡 זכית ב*כרטיס הגרלה* 🎟️ (יש ${w.tickets})`); }
    if (r < 0.85) { w.petFood += 1; persist(); return send(`🎡 זכית ב*אוכל לחיה* 🍖 (יש ${w.petFood})`); }
    if (r < 0.93) { w.shieldCharges += 1; persist(); return send(`🎡 זכית ב*מגן רצף* 🛡️ (יש ${w.shieldCharges})`); }
    return send('🎡 הגלגל נעצר על... כלום 😅 מחר יש עוד סיבוב.');
  }

  /* --- 🛒 חנות / 💳 קנה --- */
  if (/^(חנות|shop)$/i.test(cmd)) return send(shopText(w));

  if (/^(קנה-מניה|קנה מניה|buy-stock)(?:\s|$)/i.test(full)) {
    const targetRaw = extractTarget(msg);
    const amount = argNum();
    if (!targetRaw || !amount) return send(`📈 שימוש: ${prefix}קנה-מניה @חבר 100`);
    if (amount < 20) return send('📈 מינימום 20 🪙.');
    if (w.coins < amount) return send(`🪙 אין לך ${fmt(amount)}.`);
    const dig = canonId(targetRaw);
    const price = stockPrice(jid, dig);
    const shares = amount / price;
    spend(w, amount);
    w.holdings = w.holdings || {};
    const key = `${jid}|${dig}`;
    w.holdings[key] = (w.holdings[key] || 0) + shares;
    persist();
    return send(`📈 קנית *${shares.toFixed(2)}* מניות של @${dig} במחיר ${fmt(price)} (${fmt(amount)} 🪙)\n🪙 יתרה: ${fmt(w.coins)}`, [targetRaw]);
  }
  if (/^(קנה|buy)$/i.test(cmd)) {
    const parts = rest.split(/\s+/).filter(Boolean);
    const idx = Number(parts[0]) - 1;
    const qty = Number(parts[1]) || 1;
    if (!Number.isInteger(idx) || idx < 0) return send('🛒 מה לקנות? כתוב מספר מהחנות — למשל *קנה 10*');
    const extra = parts.slice(2).join(' ') || parts.slice(1).join(' ');
    const res = buy(w, idx, qty, extra);
    return send(res.text);
  }

  /* --- 🐾 חיות --- */
  if (/^(אמץ|adopt)$/i.test(cmd)) {
    if (w.pet) {
      return send(
        `🐾 כבר יש לך ${petLabel(w.pet)} — ${prefix}החיה שלי\n\n` +
        `רוצה להחליף לחיה אחרת?\n1️⃣ ${prefix}הסר חיה — משחרר את החיה הנוכחית\n2️⃣ ${prefix}אמץ <סוג> <שם> — מאמץ חדשה (${ADOPT_COST} 🪙)\n\n` +
        `שים לב: האימוץ עולה ${ADOPT_COST} 🪙 והרמה והניסיון של החיה הישנה לא עוברים.`,
      );
    }
    const parts = rest.split(/\s+/).filter(Boolean);
    const kindRaw = parts[0] || '';
    const kind = PETS.find((p) => p === kindRaw || kindRaw.includes(p));
    if (!kind) return send(`🐾 איזה חיה לאמץ? ${PETS.join(' · ')}\nלמשל: *אמץ חתול מיצי* (${ADOPT_COST} 🪙)`);
    if (w.coins < ADOPT_COST) return send(`🪙 אימוץ עולה ${ADOPT_COST} 🪙 (יש ${fmt(w.coins)}).`);
    spend(w, ADOPT_COST);
    const name = parts.slice(1).join(' ').replace(kindRaw, '').trim() || kind;
    w.pet = { kind, name: name.slice(0, 20), level: 1, xp: 0, hunger: 60, joy: 60, born: Date.now() };
    persist();
    return send(`🎉 אימצת ${PET_EMOJI[kind]} *${w.pet.name}*!\nהאכל עם *האכל*, שחק עם *שחק עם החיה*, ואתגר אחרים ב-*קרב חיות*.\n\n${petView(w.pet)}`);
  }

  if (/^(הסר חיה|הסרת חיה|שחרר חיה|release-pet)$/i.test(full.trim())) {
    if (!w.pet) return send(`🐾 אין לך חיה עכשיו — ${prefix}אמץ חתול מיצי (${ADOPT_COST} 🪙)`);
    const was = petLabel(w.pet);
    delete w.pet;
    persist();
    return send(`👋 שחררת את ${was}.\nאפשר לאמץ חדשה: ${prefix}אמץ כלב רוקי (${ADOPT_COST} 🪙)`);
  }

  if (/^(החיה שלי|החיה|חיה|my-pet)$/i.test(full)) {
    if (!w.pet) return send(`🐾 אין לך חיה עדיין — *אמץ חתול מיצי* (${ADOPT_COST} 🪙)`);
    return send(`${petView(w.pet)}\n\n🍖 אוכל: ${w.petFood} · 🧸 צעצוע: ${w.petToy}`);
  }

  if (/^(האכל|feed)$/i.test(cmd)) {
    if (!w.pet) return send(`🐾 אין לך חיה — *אמץ* קודם.`);
    if (!(w.petFood > 0)) return send('🍖 אין אוכל — קונים *קנה 11* (30 🪙) או זוכים בגלגל.');
    const now = Date.now();
    const last = w.pet.lastFeed || 0;
    if (now - last < FEED_EVERY_MS) {
      const left = Math.ceil((FEED_EVERY_MS - (now - last)) / 60000);
      return send(`🍖 ${w.pet.name} שבעה — עוד ${left} דקות.`);
    }
    w.petFood -= 1;
    w.pet.lastFeed = now;
    w.pet.feeds = (w.pet.feeds || 0) + 1;
    w.pet.hunger = Math.min(100, (w.pet.hunger || 0) + 30);
    import('./missions.js').then((m) => m.bumpMission(jid, sender, 'feed')).catch(() => {});
    const up = petAddXp(w.pet, 12);
    persist();
    return send(`🍖 ${w.pet.name} ${pickFlavor(FEED_FLAVOR)}${up ? `\n⭐ עלייה לרמה ${w.pet.level}!` : ''}\n\n${petView(w.pet)}`);
  }

  if (/^(שחק עם החיה|שחק|play)$/i.test(full)) {
    if (!w.pet) return send('🐾 אין לך חיה — *אמץ* קודם.');
    if (!(w.petToy > 0)) return send('🧸 אין צעצוע — קונים *קנה 12* (60 🪙).');
    const now = Date.now();
    const last = w.pet.lastPlay || 0;
    if (now - last < PLAY_EVERY_MS) {
      const left = Math.ceil((PLAY_EVERY_MS - (now - last)) / 60000);
      return send(`🎾 ${w.pet.name} עייפה — עוד ${left} דקות.`);
    }
    w.petToy -= 1;
    w.pet.lastPlay = now;
    w.pet.joy = Math.min(100, (w.pet.joy || 0) + 30);
    w.pet.hunger = Math.max(0, (w.pet.hunger || 0) - 10);
    const up = petAddXp(w.pet, 12);
    persist();
    return send(`🎾 ${w.pet.name} ${pickFlavor(PLAY_FLAVOR)}${up ? `\n⭐ עלייה לרמה ${w.pet.level}!` : ''}\n\n${petView(w.pet)}`);
  }

  if (/^(קרב חיות|pet-fight)$/i.test(full)) {
    if (!w.pet) return send('אין לך חיה — אמץ קודם.');
    const targetRaw = extractTarget(msg);
    if (!targetRaw) return send(`שימוש: ${prefix}קרב חיות @חבר`);
    const tw = W(targetRaw);
    if (!tw?.pet) return send('ליריב אין חיה.');
    const now = Date.now();
    if (now - (w.lastPetFight || 0) < PET_FIGHT_MS) return send('הקרב הבא שלך בעוד כמה דקות.');
    w.lastPetFight = now;

    const p1 = petPower(w.pet) + Math.random() * 15;
    const p2 = petPower(tw.pet) + Math.random() * 15;
    const iWin = p1 >= p2;
    const champ = iWin ? w : tw;
    const loser = iWin ? tw : w;
    const reward = 20;

    addCoins(champ, reward);
    const fee = Math.max(5, Math.min(PET_FIGHT_FEE_MAX, Math.round(reward * 0.1)));
    if (champ.coins >= fee) {
      spend(champ, fee, 'עמלת קופה מקרב חיות');
      addTreasury(jid, fee);
    }
    petAddXp(champ.pet, 25);
    if (champ === w) import('./missions.js').then((m) => m.bumpMission(jid, sender, 'petfight')).catch(() => {});
    petAddXp(loser.pet, 8);
    w.pet.hunger = Math.max(0, (w.pet.hunger || 0) - 10);
    tw.pet.hunger = Math.max(0, (tw.pet.hunger || 0) - 10);
    persist();

    const pickMove = () => PET_MOVES[Math.floor(Math.random() * PET_MOVES.length)];
    let first = pickMove();
    let second = pickMove();
    for (let i = 0; i < 6 && second === first; i++) second = pickMove();
    const ownerName = (champ === w ? (w.name || 'אתה') : (tw.name || `@${canonId(targetRaw)}`));
    const lines = [
      '🥊 *קרב חיות!*',
      `${PET_EMOJI[w.pet.kind] || '🐾'} ${w.pet.name} (רמה ${w.pet.level || 1}) נגד ${PET_EMOJI[tw.pet.kind] || '🐾'} ${tw.pet.name} (רמה ${tw.pet.level || 1})`,
      '',
      `⚡ ${champ.pet.name} פותח ב${first}`,
      `💨 ${loser.pet.name} מנסה ${second} אבל מפספס`,
      '',
      `🏆 *${champ.pet.name} ניצח!* ${ownerName} קיבל +${reward} 🪙`,
    ];
    return send(lines.join('\n'), [targetRaw]);
  }

  /* --- ⚔️ דו-קרב טריוויה --- */
  if (/^(דו-קרב|דו קרב|duel)$/i.test(cmd)) {
    const targetRaw = extractTarget(msg);
    const amount = argNum();
    if (!targetRaw) return send(`⚔️ שימוש: ${prefix}דו-קרב @חבר 100\nהחבר עונה *מקבל* או *מסרב*.`);
    if (canonId(targetRaw) === senderDig) return send('⚔️ אי אפשר דו-קרב עם עצמך 🙂');
    if (amount < 10) return send('⚔️ מינימום 10 🪙.');
    const tw = W(targetRaw);
    if (!tw) return send('⚔️ לא זיהיתי את היריב.');
    if (w.coins < amount) return send(`🪙 אין לך ${fmt(amount)} (יש ${fmt(w.coins)}).`);
    if (tw.coins < amount) return send(`⚔️ ל-${tag(tw)} אין ${fmt(amount)} 🪙.`);
    invites.set(inviteKey(jid, targetRaw), { from: sender, amount, at: Date.now() });
    setTimeout(() => invites.delete(inviteKey(jid, targetRaw)), INVITE_TTL);
    return send(`⚔️ @${senderDig} מזמין את @${canonId(targetRaw)} לדו-קרב טריוויה על *${fmt(amount)} 🪙*!\nלהשלמה: *מקבל* · לדחייה: *מסרב* (2 דקות)`, [sender, targetRaw]);
  }

  /* --- 📈 בורסה / מניות --- */
  if (/^(בורסה|מניות|market)(?:\s+(תמונה|image|כתמונה|טקסט|text))?$/i.test(full.trim())) {
    const list = groupStocks(jid).slice(0, 8);
    if (!list.length) return send('📈 עוד אין מניות בקבוצה — דברו קצת ואז נסו שוב.');
    if (/(תמונה|image|כתמונה)/i.test(full)) {
      const rows = list.map((st) => {
        const diff = st.price - st.prevClose;
        const arrow = diff > 0 ? `+${fmt(diff)}` : diff < 0 ? `-${fmt(Math.abs(diff))}` : '0';
        return [String(st.name), `🪙 ${fmt(st.price)}`, arrow];
      });
      const ok = await sendTableImage(sock, jid, { title: '', headers: ['חבר', 'שער', 'שינוי'], rows },
        `📈 *הבורסה של הקבוצה*\nלקנייה: ${prefix}קנה מניה @חבר <סכום> · אחזקות: ${prefix}המניות שלי`);
      if (ok) return true;
    }
    const lines = list.map((s, i) => {
      const diff = s.price - s.prevClose;
      const arrow = diff > 0 ? `📈 +${fmt(diff)}` : diff < 0 ? `📉 ${fmt(diff)}` : '➖ 0';
      return `${i + 1}. ${s.name} — *${fmt(s.price)}* 🪙 (${arrow})`;
    });
    return send(`📈 *הבורסה של הקבוצה*\n\n${lines.join('\n')}\n\nלקנייה: ${prefix}קנה מניה @חבר <סכום> · אחזקות: ${prefix}המניות שלי`);
  }

  if (/^(המניות שלי|מניות שלי|my-stocks)$/i.test(full.trim())) {
    const list = groupStocks(jid);
    const rows = [];
    let total = 0;
    for (const [key, shares] of Object.entries(w.holdings || {})) {
      const [kjid, dig] = key.split('|');
      if (kjid !== jid || !shares) continue;
      const st = list.find((x) => x.dig === dig);
      const price = st ? st.price : stockPrice(jid, dig);
      const val = Math.round(shares * price);
      total += val;
      rows.push(`• ${st?.name || dig}: ${shares.toFixed(2)} מניות = ${fmt(val)} 🪙`);
    }
    if (!rows.length) return send('📈 אין לך אחזקות בקבוצה הזו — *בורסה* ואז *קנה מניה @חבר 100*');
    return send(`📈 *המניות שלי*\n\n${rows.join('\n')}\n\n💰 שווי כולל: ${fmt(total)} 🪙`);
  }



  if (/^(מכור-מניה|מכור מניה|sell-stock)(?:\s|$)/i.test(full)) {
    const targetRaw = extractTarget(msg);
    const amount = argNum();
    if (!targetRaw || !amount) return send(`📈 שימוש: ${prefix}מכור-מניה @חבר 100`);
    const dig = canonId(targetRaw);
    const key = `${jid}|${dig}`;
    const shares = w.holdings?.[key] || 0;
    if (!shares) return send('📈 אין לך מניות כאלה.');
    const price = stockPrice(jid, dig);
    const sellShares = Math.min(shares, amount / price);
    const value = Math.round(sellShares * price);
    w.holdings[key] = Math.max(0, shares - sellShares);
    addCoins(w, value);
    persist();
    return send(`📉 מכרת *${sellShares.toFixed(2)}* מניות של @${dig} ב-${fmt(value)} 🪙\n🪙 יתרה: ${fmt(w.coins)}`, [targetRaw]);
  }

  /* --- 📈 השקעה מהירה (בורסה כללית) --- */
  if (/^(השקעה|invest)$/i.test(cmd)) {
    const amount = argNum();
    if (!amount) return send(`📈 שימוש: ${prefix}השקעה <סכום>`);
    if (amount < 50) return send('📈 מינימום 50 🪙.');
    if (w.coins < amount) return send(`🪙 אין לך ${fmt(amount)}.`);
    const r = Math.random();
    const pct = r < 0.45 ? -(0.15 + Math.random() * 0.5) : r < 0.75 ? (0.05 + Math.random() * 0.2) : (0.3 + Math.random() * 0.7);
    const back = Math.max(0, Math.round(amount * (1 + pct)));
    spend(w, amount);
    if (back) addCoins(w, back);
    return send(`${back >= amount ? '📈' : '📉'} השקעת ${fmt(amount)} 🪙 ויצאת עם *${fmt(back)}* (${pct > 0 ? '+' : ''}${Math.round(pct * 100)}%)\n🪙 יתרה: ${fmt(w.coins)}`);
  }

  /* --- 🎟️ הגרלה --- */
  if (/^(הגרלה|raffle)$/i.test(cmd)) {
    const s = load();
    const r = (s.raffles[jid] = s.raffles[jid] || { entries: [], pot: 0, week: '' });
    if (r.week !== weekStr()) { r.week = weekStr(); r.entries = []; }
    if (/^(בצע|הגרל|draw)$/i.test(rest)) {
      if (!(ctx.isAdmin || ctx.isOwner)) return send('🎟️ רק מנהל/בעלים יכול לבצע את ההגרלה.');
      if (r.entries.length < 2) return send(`🎟️ צריך לפחות 2 משתתפים (יש ${r.entries.length}).`);
      const count = r.entries.length;
      const winner = r.entries[Math.floor(Math.random() * count)];
      const ww = W(`${winner}@s.whatsapp.net`);
      const pot = Math.max(100, r.pot || 0);
      if (ww) addCoins(ww, pot);
      r.entries = []; r.pot = 0;
      persist();
      return send(`🎟️ *ההגרלה!* בין ${count} משתתפים...\n🏆 הזוכה: *${ww ? tag(ww) : winner}* — לוקח/ת *${fmt(pot)} 🪙*!`, [`${winner}@s.whatsapp.net`]);
    }
    if (r.entries.includes(senderDig)) return send(`🎟️ אתה כבר בהגרלה (${r.entries.length} משתתפים, קופה ${fmt(r.pot)} 🪙).`);
    let used;
    if (w.tickets > 0) { w.tickets -= 1; used = 'כרטיס 🎟️'; }
    else if (spend(w, 50)) { used = '50 🪙'; }
    else return send(`🎟️ צריך כרטיס או 50 🪙 — *קנה 10* לכרטיס.`);
    r.entries.push(senderDig);
    r.pot = (r.pot || 0) + 50;
    persist();
    return send(`🎟️ נכנסת להגרלה (${used}) — ${r.entries.length} משתתפים, קופה *${fmt(r.pot)} 🪙*\nהכרזה: ${prefix}הגרלה בצע (מנהל)`);
  }

  /* --- 🏁 ליגה / אתגר --- */
  if (/^(ליגה|league)$/i.test(cmd)) {
    const s = load();
    const wk = weekStr();
    const g = s.groups[jid];
    const counts = g && g.week === wk ? g.counts : {};
    const mine = counts[senderDig] || 0;
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const board = top.length
      ? top.map(([dig, n], i) => {
        const uw = s.users[dig];
        return `${['🥇', '🥈', '🥉'][i] || `${i + 1}.`} ${uw ? tag(uw, uw.name || dig) : dig} — ${n === 1 ? 'הודעה אחת' : `${n} הודעות`}`;
      }).join('\n')
      : 'עוד אין פעילות השבוע.';
    let out = `🏁 *ליגת השבוע*\n\n${board}\n\nההודעות שלך: ${mine}`;
    if (mine >= 10 && w.leaguePaid !== wk) {
      w.leaguePaid = wk;
      addCoins(w, 100);
      out += `\n\n🎉 בונוס ליגה: *+100 🪙*!`;
    } else if (mine < 10) out += `\nעוד ${10 - mine} הודעות ל-*+100 🪙*.`;
    return send(out);
  }

  if (/^(ליגה-חלוקה|חלוקת-ליגה|ליגה חלוקה|league-pay)$/i.test(full)) {
    if (!(ctx.isAdmin || ctx.isOwner)) return send('🏁 רק מנהל/בעלים מחלק את בונוס הליגה.');
    const s = load();
    const wk = weekStr();
    const g = s.groups[jid];
    if (!g || g.week !== wk || !Object.keys(g.counts || {}).length) return send('🏁 אין פעילות השבוע.');
    const paid = [];
    for (const [dig, n] of Object.entries(g.counts)) {
      if (n < 10) continue;
      const uw = W(`${dig}@s.whatsapp.net`);
      if (!uw || uw.leaguePaid === wk) continue;
      uw.leaguePaid = wk;
      addCoins(uw, 100);
      paid.push(uw.name || dig);
    }
    persist();
    if (!paid.length) return send('🏁 כולם כבר קיבלו השבוע.');
    return send(`🏁 *בונוס ליגה חולק!* +100 🪙 לכל פעיל:\n${paid.map((n) => `• ${n}`).join('\n')}`);
  }

  if (/^(אתגר|challenge)$/i.test(cmd)) {
    const wk = weekStr();
    const cur = w.weeks?.[jid];
    const n = cur && cur.week === wk ? cur.n : 0;
    let out = `🎯 *האתגר השבועי:* 50 הודעות\nהתקדמות: ${n}/50`;
    if (n >= 50 && w.challengePaid !== wk) {
      w.challengePaid = wk;
      addCoins(w, 150);
      out += `\n\n🏆 השלמת! *+150 🪙*`;
    } else if (n < 50) out += `\nעוד ${50 - n} הודעות ל-*+150 🪙*`;
    return send(out);
  }

  /* --- 🧪 הוספת XP (בעלים/מנהל) — לבדיקת עליית רמה --- */
  if (/^(הוסף-xp|add-xp)$/i.test(cmd)) {
    if (!(ctx.isAdmin || ctx.isOwner)) return send('רק מנהל/בעלים.');
    const amount = Math.max(1, Math.min(2000, argNum() || 50));
    const targetRaw = extractTarget(msg);
    const targetId = targetRaw || sender;
    const before = levelFromPoints(pointsFor(jid, targetId));
    const gave = xpGain(jid, targetId, (W(targetId)?.name) || ctx.name || '', amount);
    const after = levelFromPoints(pointsFor(jid, targetId));
    persist();
    return send(`הוספתי ${gave} XP ל-${targetRaw ? `@${digitsOf(targetRaw)}` : 'ך'} — רמה ${before} → ${after}`, targetRaw ? [targetRaw] : []);
  }

  /* --- 👑 הענקת מטבעות (בעלים) --- */
  if (/^(תן-מטבעות|הוסף-מטבעות|grant)$/i.test(cmd)) {
    if (!ctx.isOwner) return send('רק הבעלים יכול להעניק מטבעות.');
    const targetRaw = extractTarget(msg);
    const amount = argNum();
    if (!targetRaw || !amount) return send(`שימוש: ${prefix}תן-מטבעות @חבר 1000`);
    const tw = W(targetRaw);
    if (!tw) return send('לא זיהיתי את המשתמש.');
    addCoins(tw, amount);
    return send(`העברת ${fmt(amount)} 🪙 ל-@${canonId(targetRaw)}. יתרה חדשה: ${fmt(tw.coins)} 🪙`, [targetRaw]);
  }

  /* --- 🤝 העברה / 🥷 שוד / 🏦 קופה --- */
  if (/^(העבר|שלח-כסף|pay)$/i.test(cmd)) {
    const targetRaw = extractTarget(msg);
    const amount = argNum();
    if (!targetRaw || !amount) return send(`🤝 שימוש: ${prefix}העבר @חבר 100 (בין ${TRANSFER_MIN} ל-${TRANSFER_MAX} 🪙)`);
    if (amount < TRANSFER_MIN) return send(`🤝 מינימום העברה ${TRANSFER_MIN} 🪙.`);
    if (amount > TRANSFER_MAX) return send(`🤝 מקסימום העברה ${TRANSFER_MAX} 🪙 בשליחה אחת.`);
    if (canonId(targetRaw) === senderDig) return send('🤝 אי אפשר להעביר לעצמך.');
    const tw = W(targetRaw);
    if (!tw) return send('🤝 לא זיהיתי את המקבל.');
    if (!spend(w, amount, 'קנייה')) return send(`🪙 אין לך ${fmt(amount)} (יש ${fmt(w.coins)}).`);
    addCoins(tw, amount);
    return send(`🤝 העברת *${fmt(amount)} 🪙* ל-@${canonId(targetRaw)}\n🪙 יתרה: ${fmt(w.coins)}`, [targetRaw]);
  }

  if (/^(שוד|rob)$/i.test(cmd)) {
    const targetRaw = extractTarget(msg);
    if (!targetRaw) return send(`🥷 שימוש: ${prefix}שוד @חבר`);
    if (canonId(targetRaw) === senderDig) return send('🥷 אי אפשר לשדוד את עצמך.');
    const now = Date.now();
    if (now - (w.lastRob || 0) < 30 * 60 * 1000) return send('🥷 כבר ניסית שוד לאחרונה — חכה חצי שעה.');
    w.lastRob = now;
    const tw = W(targetRaw);
    if (!tw || tw.coins < 20) return send(`🥷 ל-@${canonId(targetRaw)} אין מה לגנוב 😅`, [targetRaw]);
    if (Math.random() < 0.45) {
      const loot = Math.min(ROB_MAX, Math.max(5, Math.round(tw.coins * (0.1 + Math.random() * 0.2))));
      spend(tw, loot);
      addCoins(w, loot);
      return send(`🥷 השוד הצליח! *${fmt(loot)} 🪙* מ-@${canonId(targetRaw)} 💰`, [targetRaw]);
    }
    const fine = Math.min(w.coins, Math.max(5, Math.round(w.coins * 0.1)));
    spend(w, fine);
    addCoins(tw, fine);
    return send(`🚨 נתפסת! שילמת *${fmt(fine)} 🪙* פיצוי ל-@${canonId(targetRaw)}`, [targetRaw]);
  }

  if (/^(קופה|treasury)$/i.test(cmd)) {
    return send(`🏦 *קופת הקבוצה:* ${fmt(treasury(jid))} 🪙\nמתמלאת מעמלות של קרבות חיות ודו-קרב.`);
  }

  return false;
}
