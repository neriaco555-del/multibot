/**
 * 👛 ארנק — מטבעות 🪙 גלובליים לכל המשתמשים בכל הקבוצות.
 *
 * XP (נקודות) ורמות נשארים פר-קבוצה כמו שהיו; המטבעות הם אותו ארנק בכל מקום.
 *   • כל 5 XP = 🪙 1 (עד 250 ביום)
 *   • עלייה ברמה = רמה × 15 🪙
 *   • יומי / עבודה / גלגל / ליגה / אתגר שבועי
 *   • חנות: תואר, XP כפול, מגן רצף, אימוג׳י, כרטיס הגרלה, אוכל לחיה
 *   • העבר לחבר, בורסה, דו-קרב, שוד
 */
import fs from 'node:fs';
import { gdata, save as saveStore, addPoints } from './advanced.js';
import { extractTarget } from './admin.js';

const DB = new URL('./wallet.json', import.meta.url);

export const XP_PER_COIN = 5;
export const DAILY_COIN_CAP = 250;
export const XP_PER_LEVEL = 50;

const DAILY_BASE = 50;
const DAILY_STREAK_STEP = 25;
const DAILY_MAX = 300;
const WORK_MIN = 20;
const WORK_MAX = 120;
const WORK_EVERY_MS = 4 * 60 * 60 * 1000;

const SHOP = {
  'תואר': { price: 1500, label: '🏷️ תואר ליד השם', need: 'text' },
  'כפול': { price: 800, label: '⚡ XP כפול לשעה', need: 'none' },
  'מגן': { price: 600, label: '🛡️ מגן רצף (יום חסר לא שובר רצף)', need: 'none' },
  'אימוג׳י': { price: 1000, label: '😀 אימוג׳י אישי ליד השם', need: 'emoji' },
  'כרטיס': { price: 250, label: '🎟️ כרטיס הגרלה', need: 'none' },
  'אוכל': { price: 300, label: '🍖 אוכל לחיה', need: 'none' },
};
const SHOP_ALIAS = {
  'תואר': 'תואר', 'title': 'תואר',
  'כפול': 'כפול', 'xp': 'כפול', 'double': 'כפול', 'כפול-xp': 'כפול',
  'מגן': 'מגן', 'shield': 'מגן', 'מגן-רצף': 'מגן',
  'אימוג׳י': 'אימוג׳י', 'אימוגי': 'אימוג׳י', "אימוג'י": 'אימוג׳י', 'emoji': 'אימוג׳י',
  'כרטיס': 'כרטיס', 'ticket': 'כרטיס', 'הגרלה': 'כרטיס',
  'אוכל': 'אוכל', 'petfood': 'אוכל', 'חיה': 'אוכל',
};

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
  if (!db.users || typeof db.users !== 'object') db.users = {};
  if (!db.groups || typeof db.groups !== 'object') db.groups = {};
  if (!db.raffles || typeof db.raffles !== 'object') db.raffles = {};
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

const digitsOf = (id) => String(id || '').split('@')[0].split(':')[0].replace(/\D/g, '');

// שמירה סופית לפני יציאה מהתהליך (השמירה הרגילה מושהית ב-600ms)
process.on('beforeExit', () => { try { saveWalletNow(); } catch {} });

function dayStr(d = new Date()) {
  const x = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return x.toISOString().slice(0, 10);
}
function weekStr(d = new Date()) {
  const x = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  x.setDate(x.getDate() - x.getDay());
  return x.toISOString().slice(0, 10);
}

/** רשומת ארנק של משתמש (נוצרת לפי הצורך) */
export function W(userId, name) {
  const key = digitsOf(userId);
  if (!key) return null;
  const s = load();
  const w = (s.users[key] = s.users[key] || {
    coins: 0, totalEarned: 0, earnedToday: 0, dayKey: '',
    streak: 0, lastDaily: 0, lastWork: 0, lastWheel: 0,
    xpCarry: 0, doubleUntil: 0, shieldUntil: 0,
    title: '', emoji: '', tickets: 0, petFood: 0, pet: null,
    levels: {}, weeks: {}, leaguePaid: '', challengePaid: '',
  });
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

function addCoins(w, n, { toDaily = false } = {}) {
  const v = Math.max(0, Math.round(n));
  w.coins += v;
  w.totalEarned = (w.totalEarned || 0) + v;
  if (toDaily) w.earnedToday = Math.min(DAILY_COIN_CAP, (w.earnedToday || 0) + v);
  persist();
  return v;
}

export function levelFromPoints(p) {
  return 1 + Math.floor(Math.max(0, p) / XP_PER_LEVEL);
}
function pointsFor(jid, userId) {
  const gd = gdata(jid);
  return gd.points?.[userId] || 0;
}

export function spend(w, n) {
  if (!w || w.coins < n) return false;
  w.coins -= n;
  persist();
  return true;
}

/* ---------- XP → מטבעות + רמות ---------- */

export function xpGain(jid, userId, name, xp = 1) {
  const w = W(userId, name);
  if (!w) return 0;
  const mult = w.doubleUntil > Date.now() ? 2 : 1;
  const gave = Math.max(1, Math.round(xp * mult));

  addPoints(jid, userId, gave); // XP עצמו — נשאר פר-קבוצה כמו שהיה
  const pts = pointsFor(jid, userId);
  const lvl = levelFromPoints(pts);
  w.levels = w.levels || {};
  if (w.levels[jid] == null) {
    w.levels[jid] = lvl; // בסיס ראשון — בלי בונוס רטרואקטיבי
  } else if (lvl > w.levels[jid]) {
    for (let L = w.levels[jid] + 1; L <= lvl; L++) addCoins(w, L * 15);
    w.levels[jid] = lvl;
  }

  // כל 5 XP = מטבע, עם תקרה יומית
  w.xpCarry = (w.xpCarry || 0) + gave;
  let coins = Math.floor(w.xpCarry / XP_PER_COIN);
  if (coins > 0) {
    const room = Math.max(0, DAILY_COIN_CAP - (w.earnedToday || 0));
    const give = Math.min(coins, room);
    w.xpCarry -= coins * XP_PER_COIN;
    if (give > 0) addCoins(w, give, { toDaily: true });
  }
  persist();
  return gave;
}

const lastMsgPoint = {};
export function xpMessage(jid, userId, name) {
  const key = `${jid}|${userId}`;
  if (Date.now() - (lastMsgPoint[key] || 0) < 60000) return;
  lastMsgPoint[key] = Date.now();
  // ספירה שבועית לקבוצה — לליגה ולאתגר
  const s = load();
  const g = (s.groups[jid] = s.groups[jid] || { week: '', counts: {} });
  const wk = weekStr();
  if (g.week !== wk) { g.week = wk; g.counts = {}; }
  const k = digitsOf(userId);
  g.counts[k] = (g.counts[k] || 0) + 1;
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

/* ---------- פקודות ---------- */

const fmt = (n) => Number(n || 0).toLocaleString('he-IL');
const tag = (w, fallback) => {
  const nm = fallback || w?.name || 'משתמש';
  const emo = w?.emoji ? `${w.emoji} ` : '';
  const ttl = w?.title ? ` · ${w.title}` : '';
  return `${emo}${nm}${ttl}`;
};

function pendingDuelKey(jid, target) {
  return `${jid}|${digitsOf(target)}`;
}
const duels = new Map(); // `${jid}|${digits}` -> { from, amount, at }

const investAt = new Map(); // digits -> at
const robAt = new Map();

function walletText(w, extra = '', lvl = null) {
  const curLevel = lvl || (w.levels ? Object.values(w.levels).sort((a, b) => b - a)[0] || 1 : 1);
  const nextBonus = (curLevel + 1) * 15;
  return [
    `👛 *הארנק של ${tag(w)}*`,
    `🪙 יתרה: *${fmt(w.coins)}*`,
    `📈 היום: ${fmt(w.earnedToday)}/${DAILY_COIN_CAP}`,
    `🏅 רמה: ${curLevel} · 🔜 עלייה לרמה ${curLevel + 1} = +${nextBonus} 🪙`,
    `🔥 רצף יומי: ${w.streak || 0}${w.shieldUntil > Date.now() ? ' 🛡️' : ''}`.trim(),
    w.tickets ? `🎟️ כרטיסי הגרלה: ${w.tickets}` : '',
    w.petFood ? `🍖 אוכל לחיה: ${w.petFood}` : '',
    extra,
    `\n➕ *יומי* · *עבודה* · *גלגל* · *חנות* · *הגרלה* · *חיה* · *העבר @חבר סכום* · *עשירים*`,
  ].filter(Boolean).join('\n');
}

/**
 * מטפל בפקודות הארנק. מחזיר true אם הפקודה טופלה.
 */
export async function handleWallet(ctx) {
  const { sock, msg, jid, prefix = '!', usedPrefix, isGroup } = ctx;
  const sender = ctx.sender || msg.key.participant || jid;
  const name = ctx.name || '';
  let text = String(ctx.text || '').trim();
  if (!text) return false;
  if (!usedPrefix && !/^(ארנק|עשירים)$/i.test(text)) return false;
  text = text.replace(/^[!/]+\s*/, '');

  const send = async (t, mentions = []) => {
    try { await sock.sendMessage(jid, { text: t, mentions }, { quoted: msg }); } catch {}
    return true;
  };
  const w = W(sender, name);
  if (!w) return false;

  const cmd = text.split(/\s+/)[0];
  const rest = text.slice(cmd.length).trim();
  const arg = (s = rest) => s.replace(/@\d+/g, '').trim();

  // 👛 ארנק
  if (/^(ארנק|wallet|יתרה|כסף)$/i.test(cmd)) {
    const lvl = levelFromPoints(pointsFor(jid, sender));
    return send(walletText(w, '', lvl));
  }

  // 🏆 עשירים — טבלה גלובלית
  if (/^(עשירים|rich|טבלת-מטבעות)$/i.test(cmd)) {
    const s = load();
    const top = Object.entries(s.users)
      .sort((a, b) => (b[1].coins || 0) - (a[1].coins || 0))
      .slice(0, 10);
    if (!top.length) return send('💰 עוד אין מטבעות לאף אחד — כתבו הודעות, שחקו ופתחו ארנק עם !ארנק');
    const lines = top.map(([dig, u], i) => {
      const medal = ['🥇', '🥈', '🥉'][i] || `${i + 1}.`;
      return `${medal} ${tag(u, u.name || dig)} — ${fmt(u.coins)} 🪙`;
    });
    return send(`🏆 *עשירי הבוט* (כל הקבוצות)\n\n${lines.join('\n')}`);
  }

  // 🎁 יומי
  if (/^(יומי|יומית|daily)$/i.test(cmd)) {
    const now = Date.now();
    const today = dayStr();
    if (w.lastDaily && dayStr(new Date(w.lastDaily)) === today) {
      return send('🎁 כבר לקחת את המתנה היומית היום — נסו שוב מחר 🙂');
    }
    const yesterday = dayStr(new Date(now - 24 * 60 * 60 * 1000));
    const dayBefore = dayStr(new Date(now - 48 * 60 * 60 * 1000));
    const lastDay = w.lastDaily ? dayStr(new Date(w.lastDaily)) : '';
    if (lastDay === yesterday) w.streak = (w.streak || 0) + 1;
    else if (lastDay === dayBefore && w.shieldUntil > now) { w.streak = (w.streak || 0) + 1; w.shieldUntil = 0; }
    else w.streak = 1;
    const gift = Math.min(DAILY_MAX, DAILY_BASE + (w.streak - 1) * DAILY_STREAK_STEP);
    w.lastDaily = now;
    addCoins(w, gift);
    return send(`🎁 *מתנה יומית:* +${fmt(gift)} 🪙\n🔥 רצף: ${w.streak} ${w.streak > 1 ? `(מחר: +${Math.min(DAILY_MAX, DAILY_BASE + w.streak * DAILY_STREAK_STEP)})` : ''}\n🪙 יתרה: ${fmt(w.coins)}`);
  }

  // 💼 עבודה
  if (/^(עבודה|work)$/i.test(cmd)) {
    const now = Date.now();
    if (now - (w.lastWork || 0) < WORK_EVERY_MS) {
      const left = Math.ceil((WORK_EVERY_MS - (now - w.lastWork)) / 60000);
      return send(`💼 עוד ${Math.ceil(left / 60)} שעות (${left} דק׳) ותוכל לעבוד שוב.`);
    }
    const pay = WORK_MIN + Math.floor(Math.random() * (WORK_MAX - WORK_MIN + 1));
    w.lastWork = now;
    addCoins(w, pay);
    const jobs = ['שליחויות 📦', 'שטיפת כלים 🧽', 'תיקון אופניים 🚲', 'מכירת לימונדה 🍋', 'צילום חתולים 📸', 'עבודות גינון 🌿'];
    return send(`💼 עבדת ב${jobs[Math.floor(Math.random() * jobs.length)]} והרווחת *+${fmt(pay)}* 🪙\n🪙 יתרה: ${fmt(w.coins)}`);
  }

  // 🎡 גלגל
  if (/^(גלגל|wheel|מזל)$/i.test(cmd)) {
    const today = dayStr();
    if (w.lastWheel && dayStr(new Date(w.lastWheel)) === today) {
      return send('🎡 סיבוב אחד ביום — נסו שוב מחר 🙂');
    }
    w.lastWheel = Date.now();
    const roll = Math.random();
    if (roll < 0.42) {
      const v = 20 + Math.floor(Math.random() * 80);
      addCoins(w, v);
      return send(`🎡 הגלגל נעצר על *${fmt(v)} 🪙*! 🎉\n🪙 יתרה: ${fmt(w.coins)}`);
    }
    if (roll < 0.62) { addCoins(w, 150); return send(`🎡 *+150 🪙!* סיבוב מוצלח 🎉\n🪙 יתרה: ${fmt(w.coins)}`); }
    if (roll < 0.76) { w.tickets = (w.tickets || 0) + 1; persist(); return send(`🎡 זכית ב*כרטיס הגרלה* 🎟️ (יש לך ${w.tickets})`); }
    if (roll < 0.86) { w.petFood = (w.petFood || 0) + 1; persist(); return send(`🎡 זכית ב*אוכל לחיה* 🍖 (יש לך ${w.petFood})`); }
    if (roll < 0.93) {
      const pick = Object.keys(SHOP)[Math.floor(Math.random() * Object.keys(SHOP).length)];
      if (pick === 'כפול') { w.doubleUntil = Date.now() + 60 * 60 * 1000; persist(); return send('🎡 זכית ב*⚡ XP כפול לשעה!*'); }
      if (pick === 'מגן') { w.shieldUntil = Date.now() + 2 * 24 * 60 * 60 * 1000; persist(); return send('🎡 זכית ב*🛡️ מגן רצף!*'); }
      addCoins(w, 60);
      return send('🎡 כמעט — קיבלת ניחום של *60 🪙*');
    }
    return send('🎡 הגלגל נעצר על... כלום 😅 מחר יש עוד סיבוב.');
  }

  // 🛒 חנות
  if (/^(חנות|shop)$/i.test(cmd)) {
    const lines = Object.entries(SHOP).map(([k, v]) => `• *${k}* — ${fmt(v.price)} 🪙 · ${v.label}`);
    return send(`🛒 *החנות*\n\n${lines.join('\n')}\n\nלקנייה: ${prefix}קנה <שם> [טקסט/אימוג׳י]\n🪙 יש לך: ${fmt(w.coins)}`);
  }

  // 💳 קנה
  if (/^(קנה|buy)$/i.test(cmd)) {
    const parts = rest.split(/\s+/).filter(Boolean);
    const rawKey = parts.shift() || '';
    const key = SHOP_ALIAS[rawKey];
    if (!key) return send(`🛒 מה לקנות? ${prefix}חנות כדי לראות מחירים`);
    const item = SHOP[key];
    const extraArg = parts.join(' ').trim();
    if (item.need === 'text' && !extraArg) return send(`🏷️ כתוב מה התואר: ${prefix}קנה תואר <טקסט>`);
    if (item.need === 'emoji' && !extraArg) return send(`😀 כתוב איזה אימוג׳י: ${prefix}קנה אימוג׳י <אימוג׳י>`);
    if (w.coins < item.price) return send(`🪙 אין לך מספיק — חסרים ${fmt(item.price - w.coins)} (יש ${fmt(w.coins)})`);
    if (!spend(w, item.price)) return send('🪙 אין לך מספיק.');
    if (key === 'תואר') { w.title = extraArg.slice(0, 24); persist(); return send(`🏷️ קנית תואר: *${w.title}* — יופיע ליד השם שלך ✅`); }
    if (key === 'אימוג׳י') { w.emoji = [...extraArg].slice(0, 3).join(''); persist(); return send(`😀 האימוג׳י שלך: ${w.emoji} ✅`); }
    if (key === 'כפול') { w.doubleUntil = Date.now() + 60 * 60 * 1000; persist(); return send('⚡ XP כפול לשעה הקרובה — כל נקודה שווה כפול מטבעות ✅'); }
    if (key === 'מגן') { w.shieldUntil = Date.now() + 2 * 24 * 60 * 60 * 1000; persist(); return send('🛡️ מגן רצף פעיל — יום חסר לא ישבור את הרצף ✅'); }
    if (key === 'כרטיס') { w.tickets = (w.tickets || 0) + 1; persist(); return send(`🎟️ יש לך ${w.tickets} כרטיסי הגרלה ✅`); }
    if (key === 'אוכל') { w.petFood = (w.petFood || 0) + 1; persist(); return send(`🍖 יש לך ${w.petFood} אוכל לחיה ✅`); }
    return send('✅ קנוי.');
  }

  // 🤝 העבר
  if (/^(העבר|שלח-כסף|pay|transfer)$/i.test(cmd)) {
    const target = extractTarget(msg);
    const amount = Number((arg().match(/\d+/) || [])[0] || 0);
    if (!target || !amount) return send(`🤝 שימוש: כתבו בתגובה או תייגו — ${prefix}העבר @חבר 100`);
    const tw = W(target);
    if (!tw) return send('🤝 לא הצלחתי לזהות את המקבל.');
    if (digitsOf(target) === digitsOf(sender)) return send('🤝 אי אפשר להעביר לעצמך 🙂');
    if (amount < 1) return send('🤝 סכום לא תקין.');
    if (w.coins < amount) return send(`🪙 אין לך ${fmt(amount)} (יש ${fmt(w.coins)})`);
    spend(w, amount);
    addCoins(tw, amount);
    return send(`🤝 העברת *${fmt(amount)} 🪙* ל-@${digitsOf(target)} ✅\n🪙 יתרה: ${fmt(w.coins)}`, [target]);
  }

  // 📈 בורסה
  if (/^(בורסה|השקעה|invest)$/i.test(cmd)) {
    const amount = Number((arg().match(/\d+/) || [])[0] || 0);
    if (!amount) return send(`📈 שימוש: ${prefix}בורסה <סכום>`);
    if (amount < 50) return send('📈 מינימום 50 🪙 לבורסה.');
    if (w.coins < amount) return send(`🪙 אין לך ${fmt(amount)} (יש ${fmt(w.coins)})`);
    const now = Date.now();
    if (now - (investAt.get(digitsOf(sender)) || 0) < 30 * 60 * 1000) return send('📈 הבורסה סגורה לך לחצי שעה — נסה אחר כך.');
    investAt.set(digitsOf(sender), now);
    spend(w, amount);
    const r = Math.random();
    const pct = r < 0.42 ? -(0.15 + Math.random() * 0.5) : r < 0.72 ? (0.04 + Math.random() * 0.2) : (0.3 + Math.random() * 0.6);
    const back = Math.max(0, Math.round(amount * (1 + pct)));
    if (back > 0) addCoins(w, back);
    const sign = back >= amount ? '📈' : '📉';
    return send(`${sign} שמת *${fmt(amount)} 🪙* בבורסה ויצאת עם *${fmt(back)}* (${pct > 0 ? '+' : ''}${Math.round(pct * 100)}%)\n🪙 יתרה: ${fmt(w.coins)}`);
  }

  // ⚔️ דו קרב
  if (/^(דו-קרב|דו קרב|duel)$/i.test(cmd)) {
    const target = extractTarget(msg);
    const amount = Number((arg().match(/\d+/) || [])[0] || 0);
    if (!target) {
      return send(`⚔️ שימוש: ${prefix}דו-קרב @חבר <סכום>\nהחבר מקבל את ההזמנה ועונה ${prefix}קבל`);
    }
    if (digitsOf(target) === digitsOf(sender)) return send('⚔️ אי אפשר דו-קרב עם עצמך 🙂');
    const tw = W(target);
    if (!tw) return send('⚔️ לא הצלחתי לזהות את היריב.');
    if (!amount || amount < 10) return send('⚔️ מינימום 10 🪙.');
    if (w.coins < amount) return send(`🪙 אין לך ${fmt(amount)}.`);
    if (tw.coins < amount) return send(`⚔️ ל-@${digitsOf(target)} אין ${fmt(amount)} 🪙`, [target]);
    duels.set(pendingDuelKey(jid, target), { from: sender, amount, at: Date.now(), jid });
    return send(`⚔️ @${digitsOf(sender)} מזמין את @${digitsOf(target)} לדו-קרב על *${fmt(amount)} 🪙*!\nלהשלמה: ${prefix}קבל (בתגובה להודעה הזו)`, [sender, target]);
  }

  // ✅ קבל דו קרב
  if (/^(קבל|accept)$/i.test(cmd)) {
    const me = pendingDuelKey(jid, sender);
    let d = duels.get(me);
    if (!d) {
      // מי שהזמין יכול גם לענות מהצד השני? לא — מחפשים הזמנה שיצאה ממני
      for (const [k, v] of duels) {
        if (v.from && digitsOf(v.from) === digitsOf(sender) && k.startsWith(`${jid}|`)) { d = v; duels.delete(k); break; }
      }
    } else duels.delete(me);
    if (!d) return send('⚔️ אין לך הזמנת דו-קרב פתוחה.');
    if (Date.now() - d.at > 10 * 60 * 1000) return send('⚔️ ההזמנה פגה (10 דקות).');
    const a = W(d.from), b = W(sender);
    if (!a || !b) return send('⚔️ שחקן לא נמצא.');
    if (a.coins < d.amount || b.coins < d.amount) return send('⚔️ לאחד הצדדים אין כבר את הסכום.');
    spend(a, d.amount); spend(b, d.amount);
    const winnerFirst = Math.random() < 0.5;
    const winner = winnerFirst ? a : b;
    addCoins(winner, d.amount * 2);
    return send(`⚔️ *דו-קרב!* ${tag(a)} נגד ${tag(b)} על ${fmt(d.amount)} 🪙\n🏆 המנצח: *${tag(winner)}* — לוקח ${fmt(d.amount * 2)} 🪙!`, [d.from, sender]);
  }

  // 🥷 שוד
  if (/^(שוד|rob)$/i.test(cmd)) {
    const target = extractTarget(msg);
    if (!target) return send(`🥷 שימוש: ${prefix}שוד @חבר`);
    if (digitsOf(target) === digitsOf(sender)) return send('🥷 אי אפשר לשדוד את עצמך 🙂');
    const now = Date.now();
    if (now - (robAt.get(digitsOf(sender)) || 0) < 30 * 60 * 1000) return send('🥷 כבר ניסית שוד לאחרונה — חכה חצי שעה.');
    robAt.set(digitsOf(sender), now);
    const tw = W(target);
    if (!tw || tw.coins < 20) return send(`🥷 ל-@${digitsOf(target)} אין מה לגנוב 😅`, [target]);
    if (Math.random() < 0.45) {
      const loot = Math.max(5, Math.round(tw.coins * (0.1 + Math.random() * 0.2)));
      spend(tw, loot);
      addCoins(w, loot);
      return send(`🥷 השוד הצליח! גנבת *${fmt(loot)} 🪙* מ-@${digitsOf(target)} 💰`, [target]);
    }
    const fine = Math.max(5, Math.round(w.coins * 0.1));
    if (fine > 0 && w.coins > 0) { spend(w, Math.min(fine, w.coins)); addCoins(tw, Math.min(fine, w.coins)); }
    return send(`🚨 השוד נכשל — תפסו אותך ושילמת *${fmt(Math.min(fine, w.coins))} 🪙* פיצוי ל-@${digitsOf(target)}`, [target]);
  }

  // 🎟️ הגרלה קבוצתית — קופה שמתמלא מהכרטיסים
  if (/^(הגרלה|raffle)$/i.test(cmd)) {
    const s2 = load();
    const r = (s2.raffles[jid] = s2.raffles[jid] || { entries: [], pot: 0, at: 0 });
    const wk = weekStr();
    if (r.week !== wk) { r.week = wk; r.entries = []; }
    if (/^(בצע|הגרל|draw|בצוע)$/i.test(arg())) {
      const isBoss = ctx.isAdmin || ctx.isOwner;
      if (!isBoss) return send('🎟️ רק מנהל/בעלים יכול לבצע את ההגרלה.');
      if (r.entries.length < 2) return send(`🎟️ צריך לפחות 2 משתתפים (יש ${r.entries.length}).`);
      const count = r.entries.length;
      const winner = r.entries[Math.floor(Math.random() * count)];
      const ww = W(`${winner}@s.whatsapp.net`);
      const pot = Math.max(100, r.pot || 0);
      if (ww) addCoins(ww, pot);
      r.entries = []; r.pot = 0; r.at = Date.now();
      persist();
      return send(`🎟️ *ההגרלה!* בין ${count} משתתפים...
🏆 הזוכה: *${ww ? tag(ww) : winner}* — לוקח/ת *${fmt(pot)} 🪙*!`, [`${winner}@s.whatsapp.net`]);
    }
    const dig = digitsOf(sender);
    if (r.entries.includes(dig)) return send(`🎟️ אתה כבר בהגרלה (${r.entries.length} משתתפים, קופה ${fmt(r.pot)} 🪙).`);
    let used = 'כרטיס';
    if ((w.tickets || 0) > 0) { w.tickets -= 1; }
    else if (w.coins >= 200) { spend(w, 200); used = '200 🪙'; r.pot = (r.pot || 0) + 200; }
    else return send(`🎟️ צריך כרטיס הגרלה או 200 🪙 (יש ${fmt(w.coins)}). קונים כרטיס ב-${prefix}קנה כרטיס`);
    r.entries.push(dig);
    r.pot = (r.pot || 0) + 50;
    persist();
    return send(`🎟️ נכנסת להגרלה (${used}) — ${r.entries.length} משתתפים, קופה *${fmt(r.pot)} 🪙*\nההכרזה: ${prefix}הגרלה בצע (מנהל)`);
  }

  // 🏁 חלוקת ליגה לכל הפעילים (מנהל/בעלים)
  if (/^(ליגה-חלוקה|חלוקת-ליגה|league-pay)$/i.test(cmd)) {
    if (!(ctx.isAdmin || ctx.isOwner)) return send('🏁 רק מנהל/בעלים יכול לחלק את בונוס הליגה.');
    const s3 = load();
    const wk = weekStr();
    const g3 = s3.groups[jid];
    if (!g3 || g3.week !== wk || !Object.keys(g3.counts || {}).length) return send('🏁 אין פעילות השבוע עדיין.');
    const paid = [];
    for (const [dig, n] of Object.entries(g3.counts)) {
      if (n < 10) continue;
      const uw = W(`${dig}@s.whatsapp.net`);
      if (!uw || uw.leaguePaid === wk) continue;
      uw.leaguePaid = wk;
      addCoins(uw, 100);
      paid.push(uw.name || dig);
    }
    persist();
    if (!paid.length) return send('🏁 כולם כבר קיבלו את הבונוס השבוע.');
    return send(`🏁 *בונוס ליגה חולק!* +100 🪙 לכל פעיל (10+ הודעות):\n${paid.map((n) => `• ${n}`).join('\n')}`);
  }

  // 🐾 חיה — מאמצים, מאכילים, מרוויחים
  if (/^(חיה|pet)$/i.test(cmd)) {
    if (!w.pet) {
      if (w.coins < 400) return send(`🐾 אימוץ חיה עולה 400 🪙 (יש ${fmt(w.coins)}).`);
      spend(w, 400);
      const kinds = ['🐶 כלב', '🐱 חתול', '🦜 תוכי', '🐢 צב', '🐹 אוגר'];
      w.pet = { kind: kinds[Math.floor(Math.random() * kinds.length)], born: Date.now(), lastFeed: 0, feeds: 0 };
      persist();
      return send(`🐾 אימצת ${w.pet.kind}! האכל אותה עם ${prefix}האכל (צריך אוכל 🍖 מהחנות) והיא תביא לך מטבעות כל יום.`);
    }
    const fed = w.pet.lastFeed ? dayStr(new Date(w.pet.lastFeed)) === dayStr() : false;
    return send(`🐾 *${w.pet.kind}*\n🍖 אוכל: ${w.petFood} · האכלות: ${w.pet.feeds}\n${fed ? 'האכלת היום ✅' : `עוד לא האכלת היום — ${prefix}האכל`}`);
  }

  if (/^(האכל|feed)$/i.test(cmd)) {
    if (!w.pet) return send(`🐾 אין לך חיה עדיין — ${prefix}חיה (400 🪙)`);
    if (!(w.petFood > 0)) return send(`🍖 אין אוכל — קונים ב-${prefix}קנה אוכל (300 🪙) או זוכים בגלגל.`);
    if (w.pet.lastFeed && dayStr(new Date(w.pet.lastFeed)) === dayStr()) return send('🐾 כבר האכלת היום — היא שבעה 😴');
    w.petFood -= 1;
    w.pet.lastFeed = Date.now();
    w.pet.feeds = (w.pet.feeds || 0) + 1;
    const gain = 15 + Math.floor(Math.random() * 36);
    addCoins(w, gain);
    persist();
    return send(`${w.pet.kind} אכל בשמחה! 🍖 והביא לך *+${fmt(gain)} 🪙*\n🪙 יתרה: ${fmt(w.coins)}`);
  }

  // 🏁 ליגה שבועית — בונוס לכל הפעילים
  if (/^(ליגה|league)$/i.test(cmd)) {
    const s = load();
    const wk = weekStr();
    const g = s.groups[jid] || { week: wk, counts: {} };
    if (!g.counts || g.week !== wk) g.counts = {};
    const mine = g.counts[digitsOf(sender)] || 0;
    const top = Object.entries(g.counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const board = top.length
      ? top.map(([dig, n], i) => {
        const uw = s.users[dig];
        return `${['🥇', '🥈', '🥉'][i] || `${i + 1}.`} ${uw ? tag(uw, uw.name || dig) : dig} — ${n === 1 ? 'הודעה אחת' : `${n} הודעות`}`;
      }).join('\n')
      : 'עוד אין פעילות השבוע.';
    let msgOut = `🏁 *ליגת השבוע בקבוצה*\n\n${board}\n\nההודעות שלך השבוע: ${mine}`;
    if (mine >= 10 && w.leaguePaid !== wk) {
      w.leaguePaid = wk;
      addCoins(w, 100);
      msgOut += `\n\n🎉 בונוס ליגה: *+100 🪙* על הפעילות השבוע!`;
    } else if (mine < 10) {
      msgOut += `\nעוד ${10 - mine} הודעות ותקבל *+100 🪙* בונוס ליגה.`;
    }
    return send(msgOut);
  }

  // 🎯 אתגר שבועי אישי
  if (/^(אתגר|challenge)$/i.test(cmd)) {
    const wk = weekStr();
    const w2 = w.weeks?.[jid];
    const n = w2 && w2.week === wk ? w2.n : 0;
    let out = `🎯 *האתגר השבועי:* 50 הודעות בקבוצה\nהתקדמות: ${n}/50`;
    if (n >= 50 && w.challengePaid !== wk) {
      w.challengePaid = wk;
      addCoins(w, 150);
      out += `\n\n🏆 השלמת את האתגר! *+150 🪙*`;
    } else if (n < 50) out += `\nעוד ${50 - n} הודעות ל-*+150 🪙*`;
    return send(out);
  }

  return false;
}
