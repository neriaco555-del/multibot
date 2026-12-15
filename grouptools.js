/**
 * 🧰 כלי ניהול קבוצה — מה שקבוצה צריכה כדי להתנהל לבד:
 *  • 💰 קופה והוצאות: מי שילם על מה, מי חייב למי
 *  • 🛒 רשימת קניות משותפת
 *  • ✅ משימות עם אחראים
 *  • 📅 אירועים + אישורי הגעה (RSVP) + תזכורת יום לפני
 *  • ⏰ הודעות מתוזמנות ("תזמן מחר 08:00 ...")
 *  • 📝 סיכום יומי אוטומטי ("מה פספסתי")
 *  • 🎓 מבחן אמריקאי / כרטיסיות מהחומר
 *  • 📋 פרוטוקול פגישה מהשיחה
 *  • 🔖 שמירת הודעות חשובות + חיפוש בהיסטוריה
 *
 * כל הנתונים נשמרים ב-grouptools.json (לכל קבוצה), בלי שרת ובלי DB.
 */
import fs from 'node:fs';
import { gdata, addReminder, recentChat } from './advanced.js';
import { chatAI } from './ai-chat.js';
import { config } from './config.js';
import { W, coinsOf, spend, saveWalletNow } from './wallet.js';

const DB = new URL('./grouptools.json', import.meta.url);

let db = null;
let saveTimer = null;
function load() {
  if (db) return db;
  try {
    db = JSON.parse(fs.readFileSync(DB, 'utf-8')) || {};
  } catch {
    db = {};
  }
  return db;
}
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.writeFileSync(DB, JSON.stringify(db));
    } catch {}
  }, 800);
}

function g(jid) {
  const d = load();
  d.groups = d.groups || {};
  const x = (d.groups[jid] = d.groups[jid] || {});
  if (!Array.isArray(x.expenses)) x.expenses = [];
  if (!Array.isArray(x.debts)) x.debts = [];
  if (!Array.isArray(x.shopping)) x.shopping = [];
  if (!Array.isArray(x.tasks)) x.tasks = [];
  if (!Array.isArray(x.events)) x.events = [];
  if (!Array.isArray(x.scheduled)) x.scheduled = [];
  if (!Array.isArray(x.saved)) x.saved = [];
  if (!x.rsvp || typeof x.rsvp !== 'object') x.rsvp = {};
  if (!x.digest || typeof x.digest !== 'object') x.digest = { on: false, at: '21:00', last: '' };
  if (!x.moderate || typeof x.moderate !== 'object') x.moderate = { phishing: false };
  if (!x.quiet || typeof x.quiet !== 'object') x.quiet = { on: false, from: '23:00', to: '07:00' };
  return x;
}

/* ---------- עזרים ---------- */

const digits = (s) => String(s || '').replace(/\D/g, '');
const short = (jid) => digits(jid).slice(-4);

function nameOf(jid, gd) {
  try {
    const n = (gd.names || {})[jid];
    if (n) return String(n).split(' ')[0];
  } catch {}
  return `+${short(jid)}`;
}

function parseAmount(s) {
  const m = String(s || '').replace(/[,\s]/g, ' ').match(/(\d+(?:\.\d+)?)/);
  return m ? Math.round(Number(m[1]) * 100) / 100 : 0;
}

const fmt = (n) => `₪${Number(n || 0).toLocaleString('he-IL', { maximumFractionDigits: 2 })}`;

function mentionsOf(msg) {
  const c = msg?.message?.extendedTextMessage?.contextInfo || msg?.message?.imageMessage?.contextInfo || {};
  return (c.mentionedJid || []).filter(Boolean);
}

function repliedSender(msg) {
  const c = msg?.message?.extendedTextMessage?.contextInfo || {};
  return c.participant || null;
}

function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** dd.mm[.yy] או dd/mm → {d,m,y} (null אם לא תקין) */
function parseDate(s) {
  const m = String(s || '').match(/(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?/);
  if (!m) return null;
  const d = +m[1], mo = +m[2];
  let y = m[3] ? +m[3] : new Date().getFullYear();
  if (y < 100) y += 2000;
  if (d < 1 || d > 31 || mo < 1 || mo > 12) return null;
  return { d, m: mo, y };
}

/** HH:MM → {h,mi} */
function parseTime(s) {
  const m = String(s || '').match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  if (h > 23 || mi > 59) return null;
  return { h, mi };
}

/** שליחת טקסט בטוחה */
async function say(sock, jid, text, extra = {}) {
  try {
    await sock.sendMessage(jid, { text, ...extra });
  } catch (e) {
    console.warn('grouptools send:', String(e?.message || e).slice(0, 120));
  }
}

const groupSubjectFallback = (jid) => String(jid).split('@')[0];

/* ---------- 💰 קופה והוצאות ---------- */

function kupaReport(x, gd) {
  const total = x.expenses.reduce((a, e) => a + e.amount, 0);
  const paid = {};
  for (const e of x.expenses) paid[e.by] = (paid[e.by] || 0) + e.amount;

  // נטו בין חברים: חוב פתוח מקוזז
  const net = new Map(); // "a|b" -> {from,to,amount}
  const key = (a, b) => `${a}|${b}`;
  for (const dbt of x.debts) {
    if (!dbt.amount) continue;
    const k = key(dbt.from, dbt.to);
    const cur = net.get(k) || { from: dbt.from, to: dbt.to, amount: 0 };
    cur.amount += dbt.amount;
    net.set(k, cur);
  }
  const lines = [];
  if (x.goal && x.goal.amount > 0) {
    const deposits = Array.isArray(x.deposits) ? x.deposits : [];
    const got = deposits.reduce((a, d) => a + d.amount, 0);
    const pct = Math.min(100, Math.round((got / x.goal.amount) * 100));
    const filled = Math.round(pct / 10);
    lines.push(`🎯 *${x.goal.what || 'קופה משותפת'}* — ${fmt(got)} מתוך ${fmt(x.goal.amount)}`);
    lines.push(`${'█'.repeat(filled)}${'░'.repeat(10 - filled)} ${pct}%`);
    const byWho = {};
    for (const d of deposits) byWho[d.by] = (byWho[d.by] || 0) + d.amount;
    const tops = Object.entries(byWho).sort((a, b) => b[1] - a[1]).slice(0, 5);
    for (const [jid, amt] of tops) lines.push(`• ${nameOf(jid, gd)} — ${fmt(amt)}`);
    if (pct < 100) lines.push(`להפקדה: ${config.BOT_PREFIX}הפקד 50`);
    lines.push('');
  }
  if (!x.expenses.length && !net.size && !x.goal) {
    return `💰 *קופה הקבוצה* — ריקה בינתיים.\nרשום הוצאה: ${config.BOT_PREFIX}הוצאה 120 דלק\nורישום חוב: ${config.BOT_PREFIX}חוב @דני 50`;
  }
  if (x.expenses.length) {
    lines.push(`💸 *סה״כ הוצאות:* ${fmt(total)} (${x.expenses.length === 1 ? 'רשומה אחת' : `${x.expenses.length} רשומות`})`);
    lines.push('');
    lines.push('*מי שילם:*');
    for (const [jid, amt] of Object.entries(paid).sort((a, b) => b[1] - a[1])) {
      lines.push(`• ${nameOf(jid, gd)} — ${fmt(amt)}`);
    }
    lines.push('');
    const last = x.expenses.slice(-5);
    if (last.length) {
      lines.push('*5 ההוצאות האחרונות:*');
      for (const e of last) lines.push(`• ${nameOf(e.by, gd)}: ${fmt(e.amount)} — ${e.what || '—'}`);
      lines.push('');
    }
  }
  if (net.size) {
    lines.push('*חובות פתוחים:*');
    for (const dbt of [...net.values()]) {
      if (dbt.amount > 0.009) lines.push(`• ${nameOf(dbt.from, gd)} חייב ${nameOf(dbt.to, gd)} — ${fmt(dbt.amount)}`);
    }
    lines.push('');
    lines.push(`לסגירת חוב: ${config.BOT_PREFIX}שולם @שם <סכום>`);
  }
  return `💰 *קופה הקבוצה*\n\n${lines.join('\n')}`.trim();
}

function addDebt(x, from, to, amount, what) {
  if (from === to || amount <= 0) return;
  x.debts.push({ at: Date.now(), from, to, amount, what: String(what || '').slice(0, 80) });
  if (x.debts.length > 500) x.debts = x.debts.slice(-400);
}

function settleDebt(x, from, to, amount) {
  let left = amount;
  for (const dbt of x.debts) {
    if (left <= 0.009) break;
    if (dbt.from !== from || dbt.to !== to || !dbt.amount) continue;
    const take = Math.min(dbt.amount, left);
    dbt.amount -= take;
    left -= take;
  }
  x.debts = x.debts.filter((d) => d.amount > 0.009);
  return Math.round((amount - left) * 100) / 100;
}

/* ---------- 🛒 קניות / ✅ משימות ---------- */

const shopList = (x) =>
  x.shopping.length
    ? `🛒 *רשימת קניות*\n\n${x.shopping.map((it, i) => `${i + 1}. ${it.text}${it.by ? ` (${it.by})` : ''}`).join('\n')}\n\nסימון: ${config.BOT_PREFIX}בוצע <מספר>`
    : `🛒 הרשימה ריקה.\nלהוספה: ${config.BOT_PREFIX}קניות חלב`;

const taskList = (x, gd) =>
  x.tasks.length
    ? `✅ *משימות הקבוצה*\n\n${x.tasks
        .map((t, i) => `${i + 1}. ${t.text}${t.assignee ? ` — ${nameOf(t.assignee, gd)}` : ''}${t.by ? ` (${t.by})` : ''}`)
        .join('\n')}\n\nסימון כבוצע: ${config.BOT_PREFIX}משימה בוצע <מספר>`
    : `✅ אין משימות פתוחות.\nלהוספה: ${config.BOT_PREFIX}משימה להזמין אולם @דני`;

/* ---------- 📅 אירועים ו-RSVP ---------- */

function upcomingEvents(x) {
  const now = new Date();
  const today = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
  return x.events
    .map((e, i) => ({ ...e, idx: i }))
    .filter((e) => e.y * 10000 + e.m * 100 + e.d >= today)
    .sort((a, b) => a.y - b.y || a.m - b.m || a.d - b.d);
}

function rsvpOf(x, keyStr) {
  x.rsvp[keyStr] = x.rsvp[keyStr] || { yes: {}, no: {}, maybe: {} };
  return x.rsvp[keyStr];
}

function eventLabel(e) {
  return `${String(e.d).padStart(2, '0')}.${String(e.m).padStart(2, '0')} — ${e.text}`;
}

function rsvpSummary(x, e, gd) {
  const r = x.rsvp[e.key] || { yes: {}, no: {}, maybe: {} };
  const part = (obj) => Object.keys(obj).map((j) => nameOf(j, gd));
  const yes = part(r.yes), no = part(r.no), maybe = part(r.maybe);
  return (
    `📅 *${eventLabel(e)}*\n\n` +
    `✅ מגיעים (${yes.length}): ${yes.join(', ') || '—'}\n` +
    `❔ אולי (${maybe.length}): ${maybe.join(', ') || '—'}\n` +
    `❌ לא מגיעים (${no.length}): ${no.join(', ') || '—'}\n\n` +
    `סימון: ${config.BOT_PREFIX}מגיע · ${config.BOT_PREFIX}לא מגיע · ${config.BOT_PREFIX}אולי`
  );
}

/* ---------- 🎓 מבחן / כרטיסיות ---------- */

function spoiler(s) {
  return `||${s}||`;
}

async function buildQuiz(topic, n = 5) {
  const { text } = await chatAI(
    `צור מבחן אמריקאי בעברית על הנושא: "${topic}". ${n} שאלות, 4 אפשרויות לכל שאלה, תשובה נכונה אחת. ` +
      'החזר JSON בלבד: {"questions":[{"q":"...","options":["א","ב","ג","ד"],"answer":0}]}',
    [],
    { json: true, quality: 'smart', maxTokens: 1200 },
  );
  const m = String(text || '').match(/\{[\s\S]*\}/);
  if (!m) throw new Error('no-json');
  const j = JSON.parse(m[0]);
  if (!Array.isArray(j.questions) || !j.questions.length) throw new Error('empty');
  return j.questions.slice(0, 8);
}

async function buildCards(text, n = 6) {
  const { text: out } = await chatAI(
    `מתוך הטקסט הבא, הכן ${n} כרטיסיות לימוד (שאלה קצרה + תשובה קצרה). ` +
      'החזר JSON בלבד: {"cards":[{"q":"...","a":"..."}]}\n\n' +
      String(text || '').slice(0, 4000),
    [],
    { json: true, quality: 'smart', maxTokens: 1100 },
  );
  const m = String(out || '').match(/\{[\s\S]*\}/);
  if (!m) throw new Error('no-json');
  const j = JSON.parse(m[0]);
  if (!Array.isArray(j.cards) || !j.cards.length) throw new Error('empty');
  return j.cards.slice(0, 10);
}

/* ---------- 📋 פרוטוקול ---------- */

async function buildProtocol(jid, gd) {
  const logs = recentChat(jid, 200).filter((l) => l.text && Date.now() - (l.time || 0) < 12 * 3600_000);
  if (logs.length < 4) return null;
  const transcript = logs
    .slice(-120)
    .map((l) => `${(gd.names[l.sender] || l.name || 'חבר').split(' ')[0]}: ${l.text}`)
    .join('\n')
    .slice(0, 6000);
  const { text } = await chatAI(
    'הפק פרוטוקול פגישה בעברית מתוך שיחת הקבוצה. מבנה קבוע: ' +
      '1) סיכום במשפט. 2) החלטות. 3) משימות — עם אחראי אם מוזכר. 4) תאריכים ואירועים. ' +
      'אם סעיף ריק — כתוב "אין". בלי להמציא.\n\n' +
      transcript,
    [],
    { system: 'אתה מפיק פרוטוקולים תמציתיים ומדויקים בעברית.', quality: 'smart', maxTokens: 900 },
  );
  return String(text || '').trim() || null;
}

/* ---------- ⏰ תזמון ---------- */

function parseSchedule(arg) {
  const t = String(arg || '').trim();
  // 25.12 08:00 טקסט / מחר 08:00 טקסט / 08:00 טקסט
  let dateStr = null;
  let timeStr = null;
  let rest = t;
  const dm = rest.match(/^(\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?)\s+/);
  if (dm) {
    dateStr = dm[1];
    rest = rest.slice(dm[0].length);
  } else {
    const tmrw = rest.match(/^(מחר|מחרתיים)\s+/);
    if (tmrw) {
      const off = tmrw[1] === 'מחר' ? 1 : 2;
      const d = new Date();
      d.setDate(d.getDate() + off);
      dateStr = `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
      rest = rest.slice(tmrw[0].length);
    }
  }
  const tm = rest.match(/^(\d{1,2}:\d{2})\s+([\s\S]+)$/);
  if (!tm) return null;
  timeStr = tm[1];
  rest = tm[2].trim();
  const time = parseTime(timeStr);
  if (!time || !rest) return null;
  const at = new Date();
  if (dateStr) {
    const dt = parseDate(dateStr);
    if (!dt) return null;
    at.setFullYear(dt.y, dt.m - 1, dt.d);
  }
  at.setHours(time.h, time.mi, 0, 0);
  if (!dateStr && at.getTime() <= Date.now()) at.setDate(at.getDate() + 1);
  if (at.getTime() <= Date.now()) return null;
  return { at: at.getTime(), text: rest.slice(0, 800) };
}

const schedLabel = (ts) => {
  const d = new Date(ts);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/* ---------- 🎣 מודרציה: פישינג ושקט לילה ---------- */

const SHORT_HOSTS = new Set(['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'cutt.ly', 'rb.gy', 'rebrand.ly', 'tiny.one', 'ow.ly', 'clck.ru', 'surl.li', 'shorte.st', 'shorturl.at', 't.ly', 'bl.ink', 'tinyurl.is']);
const BAD_TLD = /\.(?:zip|mov|top|xyz|click|link|cf|gq|tk|ml|work|rest|buzz|loan|country|kim|men|date|racing|win)\b/i;
const IP_LINK = /https?:\/\/\d{1,3}(?:\.\d{1,3}){3}/;

/** האם הטקסט מכיל קישור חשוד (פישינג/הטעיה) */
export function isSuspiciousLink(text) {
  const t = String(text || '');
  const links = t.match(/https?:\/\/\S+|www\.\S+/gi) || [];
  for (const l of links) {
    if (IP_LINK.test(l)) return true;
    if (/xn--/i.test(l)) return true;
    let host = '';
    try {
      host = new URL(l.startsWith('http') ? l : `http://${l}`).hostname.toLowerCase();
    } catch {
      continue;
    }
    const bare = host.replace(/^www\./, '');
    if (SHORT_HOSTS.has(bare)) return true;
    if (BAD_TLD.test(host)) return true;
    if ((host.match(/\./g) || []).length >= 4) return true;
  }
  return false;
}

export const phishingEnabled = (jid) => !!g(jid).moderate?.phishing;

/** האם עכשיו בחלון השקט (הבוט לא שולח הודעות אוטומטיות) */
export function inQuietHours(jid) {
  const q = g(jid).quiet;
  if (!q?.on) return false;
  const cur = new Date();
  const mins = cur.getHours() * 60 + cur.getMinutes();
  const toMin = (s) => {
    const [h, m] = String(s || '0:0').split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const a = toMin(q.from), b = toMin(q.to);
  return a <= b ? mins >= a && mins < b : mins >= a || mins < b;
}

/* ---------- 🧠 הפקודה הראשית ---------- */

/**
 * מטפל בכל פקודות הקבוצה החדשות. מחזיר true אם הפקודה טופלה.
 * ctx: { sock, msg, jid, text, prefix, isGroup, isAdmin, sender, gd }
 */
export async function handleGroupTools(ctx) {
  const { sock, msg, jid, prefix, isGroup, isAdmin } = ctx;
  const text = String(ctx.text || '').trim();
  if (!text) return false;
  const gd = gdata(jid);
  const x = g(jid);
  const sender = ctx.sender || msg.key.participant || jid;
  const senderName = nameOf(sender, gd);
  const P = prefix;

  /* 💰 קופה */
  {
    const m = text.match(/^(הוצאה|הוצאתי|שילמתי)\s+(.+)$/is);
    if (m) {
      const amount = parseAmount(m[2]);
      const what = m[2].replace(/[\d.,]+\s*(₪|שח|ש"ח|שקל)?/, '').replace(/^(על|ב)\s+/, '').trim().slice(0, 80);
      if (!amount) {
        await say(sock, jid, `💰 כתוב: ${P}הוצאה 120 דלק`);
        return true;
      }
      x.expenses.push({ at: Date.now(), by: sender, amount, what });
      save();
      const total = x.expenses.reduce((a, e) => a + e.amount, 0);
      await say(sock, jid, `💰 נרשם: *${fmt(amount)}*${what ? ` — ${what}` : ''} (${senderName})\nסה״כ קופה: ${fmt(total)}`);
      return true;
    }
    if (/^(קופה|הוצאות)$/i.test(text)) {
      await say(sock, jid, kupaReport(x, gd));
      return true;
    }
    const goalM = text.match(/^קופה-יעד\s+(.+)$/is);
    if (goalM) {
      if (!isAdmin) {
        await say(sock, jid, '⛔ פתיחת קופה ליעד — למנהלים בלבד.');
        return true;
      }
      const amount = parseAmount(goalM[1]);
      const what = goalM[1].replace(/^[\d.,]+\s*/, '').trim().slice(0, 80);
      if (!amount || amount < 10) {
        await say(sock, jid, `🎯 כתוב: ${P}קופה-יעד 300 מתנה לדני`);
        return true;
      }
      x.goal = { amount, what: what || 'קופה משותפת', at: Date.now() };
      x.deposits = [];
      save();
      await say(sock, jid, `🎯 פתחתי קופה: *${x.goal.what}*\nיעד: ${fmt(amount)}\nלהפקדה: ${P}הפקד 50 (מהארנק שלך)`);
      return true;
    }
    const depM = text.match(/^(?:הפקד|הפקדה)\s+([\d.,]+)$/i);
    if (depM) {
      if (!x.goal) {
        await say(sock, jid, `אין קופה פעילה כרגע. פתיחת קופה: ${P}קופה-יעד 300 מתנה`);
        return true;
      }
      const amount = parseAmount(depM[1]);
      if (!amount || amount < 1) {
        await say(sock, jid, `💰 כתוב: ${P}הפקד 50`);
        return true;
      }
      const w = W(sender);
      if (!spend(w, amount)) {
        await say(sock, jid, `😕 אין לך מספיק מטבעות. יש לך ${fmt(coinsOf(sender))} 🪙`);
        return true;
      }
      x.deposits = Array.isArray(x.deposits) ? x.deposits : [];
      x.deposits.push({ at: Date.now(), by: sender, amount });
      x.expenses.push({ at: Date.now(), by: sender, amount, what: `הפקדה לקופה — ${x.goal.what}` });
      save();
      const got = x.deposits.reduce((a, d) => a + d.amount, 0);
      if (got >= x.goal.amount) {
        const left = got - x.goal.amount;
        if (left > 0) {
          const shares = x.deposits.map((d) => ({ d, exact: (d.amount / got) * left }));
          let assigned = 0;
          for (const sh of shares) { sh.base = Math.floor(sh.exact); assigned += sh.base; }
          shares.sort((a, b) => (b.exact - b.base) - (a.exact - a.base));
          let i = 0;
          while (assigned < left && shares.length) {
            shares[i % shares.length].base += 1;
            assigned += 1;
            i += 1;
          }
          for (const sh of shares) if (sh.base > 0) W(sh.d.by).coins = coinsOf(sh.d.by) + sh.base;
          saveWalletNow();
          x.expenses.push({ at: Date.now(), by: sender, amount: -left, what: `עודף שהוחזר לחברים (${x.goal.what})` });
        }
        await say(sock, jid, `🎉 *היעד הושג!* ${x.goal.what} — נאספו ${fmt(got)} 🪙\n${left > 0 ? `העודף (${fmt(left)}) הוחזר לחברים.` : 'בול ביעד.'}`);
        x.goal = { ...x.goal, done: true, doneAt: Date.now(), collected: got };
        save();
        return true;
      }
      const pct = Math.round((got / x.goal.amount) * 100);
      await say(sock, jid, `💰 ${senderName} הפקיד ${fmt(amount)} 🪙\n${x.goal.what}: ${fmt(got)} מתוך ${fmt(x.goal.amount)} (${pct}%)`);
      return true;
    }
    if (/^קופה-סגור$/i.test(text)) {
      if (!isAdmin) {
        await say(sock, jid, '⛔ סגירת קופה — למנהלים בלבד.');
        return true;
      }
      if (!x.goal || x.goal.done) {
        await say(sock, jid, 'אין קופה פתוחה לסגירה.');
        return true;
      }
      const deposits = Array.isArray(x.deposits) ? x.deposits : [];
      let refunded = 0;
      for (const d of deposits) {
        W(d.by).coins = coinsOf(d.by) + d.amount;
        refunded += d.amount;
      }
      if (refunded) { saveWalletNow(); x.expenses.push({ at: Date.now(), by: sender, amount: -refunded, what: 'החזר הפקדות — הקופה נסגרה' }); }
      x.goal = null;
      x.deposits = [];
      save();
      await say(sock, jid, `🔒 הקופה נסגרה${refunded ? ` והפקדות בוטלו (${fmt(refunded)} הוחזרו לחברים)` : ''}.`);
      return true;
    }
    if (/^קופה-נקה$/i.test(text)) {
      if (!isAdmin) {
        await say(sock, jid, '⛔ איפוס הקופה — למנהלים בלבד.');
        return true;
      }
      x.expenses = [];
      x.debts = [];
      save();
      await say(sock, jid, '💰 הקופה אופסה.');
      return true;
    }
    // חוב: @דני 50 [על מה] = דני חייב לי
    const dbt = text.match(/^(?:חוב|חייב)\s+(.+)$/is);
    if (dbt) {
      const target = mentionsOf(msg)[0] || repliedSender(msg);
      const amount = parseAmount(dbt[1]);
      if (!target || !amount) {
        await say(sock, jid, `💰 לתיוג החייב: ${P}חוב @דני 50 (דני חייב לי)`);
        return true;
      }
      const tagged = mentionsOf(msg).length > 0;
      const what = dbt[1].replace(/@\d+/g, '').replace(tagged ? /@\S+/g : /$^/, '').replace(/[\d.,]+\s*(₪|שח|ש"ח|שקל)?/, '').trim().slice(0, 60);
      addDebt(x, target, sender, amount, what);
      save();
      await say(sock, jid, `💰 נרשם חוב: ${nameOf(target, gd)} חייב ${senderName} ${fmt(amount)}${what ? ` — ${what}` : ''}`);
      return true;
    }
    const paid = text.match(/^(שולם|החזרתי|סגרנו)\s+(.+)$/is);
    if (paid) {
      const target = mentionsOf(msg)[0] || repliedSender(msg);
      const amount = parseAmount(paid[2]);
      if (!target || !amount) {
        await say(sock, jid, `💰 לסגירת חוב: ${P}שולם @דני 50`);
        return true;
      }
      const closed = settleDebt(x, sender, target, amount) || settleDebt(x, target, sender, amount);
      save();
      await say(sock, jid, closed ? `✅ נסגר חוב של ${fmt(closed)} בין ${senderName} ל${nameOf(target, gd)}` : '🤔 לא נמצא חוב פתוח כזה.');
      return true;
    }
  }

  /* 🛒 קניות */
  {
    if (/^קניות$/i.test(text)) {
      await say(sock, jid, shopList(x));
      return true;
    }
    const add = text.match(/^קניות\s+(?:הוסף|תוסיף|להוסיף)\s+(.+)$/is) || text.match(/^קניות\s+(.+)$/is);
    if (add && !/^(נקה|מחק|בוצע)$/i.test(add[1].trim())) {
      const items = add[1].split(/[,،\n]+/).map((s) => s.trim()).filter(Boolean).slice(0, 8);
      for (const it of items) x.shopping.push({ text: it.slice(0, 60), by: senderName });
      save();
      await say(sock, jid, `🛒 נוסף לרשימה: ${items.join(', ')}\nסה״כ ${x.shopping.length} פריטים — ${P}קניות לרשימה`);
      return true;
    }
    const done = text.match(/^בוצע\s+(\d+)$/);
    if (done) {
      const n = +done[1] - 1;
      if (n >= 0 && n < x.shopping.length) {
        const it = x.shopping.splice(n, 1)[0];
        save();
        await say(sock, jid, `✅ הוסר: ${it.text}${x.shopping.length ? `\nנשארו ${x.shopping.length}` : '\nהרשימה התרוקנה 🎉'}`);
      } else {
        await say(sock, jid, `🤔 אין פריט ${done[1]} ברשימה. ${P}קניות לרשימה`);
      }
      return true;
    }
    if (/^קניות\s+נקה$/i.test(text)) {
      if (!isAdmin) {
        await say(sock, jid, '⛔ ניקוי הרשימה — למנהלים בלבד.');
        return true;
      }
      x.shopping = [];
      save();
      await say(sock, jid, '🛒 הרשימה נוקתה.');
      return true;
    }
  }

  /* ✅ משימות */
  {
    if (/^משימות$/i.test(text)) {
      await say(sock, jid, taskList(x, gd));
      return true;
    }
    const add = text.match(/^משימה\s+(.+)$/is);
    if (add && !/^(בוצע|נקה)(\s|$)/i.test(add[1].trim())) {
      const assignee = mentionsOf(msg)[0] || null;
      const t = add[1].replace(/@\d+/g, '').trim().slice(0, 120);
      if (!t) {
        await say(sock, jid, `✅ כתוב: ${P}משימה להזמין אולם @דני`);
        return true;
      }
      x.tasks.push({ at: Date.now(), text: t, by: senderName, assignee });
      save();
      await say(sock, jid, `✅ נוסף: ${t}${assignee ? ` — ${nameOf(assignee, gd)}` : ''}`);
      return true;
    }
    const done = text.match(/^משימה\s+בוצע\s+(\d+)$/i) || text.match(/^בוצע-משימה\s+(\d+)$/i);
    if (done) {
      const n = +done[1] - 1;
      if (n >= 0 && n < x.tasks.length) {
        const t = x.tasks.splice(n, 1)[0];
        save();
        await say(sock, jid, `🎉 הושלם: ${t.text}`);
      } else {
        await say(sock, jid, `🤔 אין משימה ${done[1]}. ${P}משימות לרשימה`);
      }
      return true;
    }
    if (/^משימות?\s+נקה$/i.test(text)) {
      if (!isAdmin) {
        await say(sock, jid, '⛔ ניקוי משימות — למנהלים בלבד.');
        return true;
      }
      x.tasks = [];
      save();
      await say(sock, jid, '✅ כל המשימות נוקו.');
      return true;
    }
  }

  /* 📅 אירועים + הגעות */
  {
    const add = text.match(/^אירוע\s+(\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?)\s+([\s\S]+)$/is);
    if (add) {
      const dt = parseDate(add[1]);
      if (!dt) {
        await say(sock, jid, `📅 כתוב: ${P}אירוע 25.12 מסיבת חנוכה`);
        return true;
      }
      const what = add[2].trim().slice(0, 120);
      const key = `${dt.d}.${dt.m}.${dt.y}`;
      x.events.push({ d: dt.d, m: dt.m, y: dt.y, text: what, by: senderName, key, at: Date.now() });
      save();
      // תזכורת יום לפני ב-09:00
      try {
        const when = new Date(dt.y, dt.m - 1, dt.d, 9, 0, 0, 0);
        when.setDate(when.getDate() - 1);
        if (when.getTime() > Date.now()) {
          addReminder(jid, { at: when.getTime(), text: `מחר האירוע: ${what}`, by: sender });
        }
      } catch {}
      const e = x.events[x.events.length - 1];
      await say(sock, jid, `📅 נרשם: *${eventLabel(e)}*\n\nמי מגיע? ${P}מגיע / ${P}לא מגיע / ${P}אולי\nתזכורת תישלח יום לפני ב-09:00 ⏰`);
      return true;
    }
    if (/^אירועים$/i.test(text)) {
      const list = upcomingEvents(x);
      if (!list.length) {
        await say(sock, jid, `📅 אין אירועים קרובים.\nלהוספה: ${P}אירוע 25.12 מסיבת חנוכה`);
        return true;
      }
      const lines = list.slice(0, 10).map((e, i) => {
        const r = x.rsvp[e.key] || { yes: {}, no: {}, maybe: {} };
        return `${i + 1}. ${eventLabel(e)} — ✅${Object.keys(r.yes).length} ❔${Object.keys(r.maybe).length} ❌${Object.keys(r.no).length}`;
      });
      await say(sock, jid, `📅 *אירועים קרובים*\n\n${lines.join('\n')}\n\n${P}הגעות <מספר> לפרטים`);
      return true;
    }
    const rsvp = text.match(/^(מגיע|מגיעה|לא מגיע|לא מגיעה|אולי)\s*(\d+)?$/i);
    if (rsvp) {
      const list = upcomingEvents(x);
      if (!list.length) {
        await say(sock, jid, `📅 אין אירוע לסמן עליו. ${P}אירוע 25.12 מסיבה`);
        return true;
      }
      const e = list[Math.max(0, (+rsvp[2] || 1) - 1)] || list[0];
      const r = rsvpOf(x, e.key);
      for (const k of ['yes', 'no', 'maybe']) delete r[k][sender];
      const kind = /^לא/.test(rsvp[1]) ? 'no' : /^אולי/.test(rsvp[1]) ? 'maybe' : 'yes';
      r[kind][sender] = Date.now();
      save();
      await say(sock, jid, rsvpSummary(x, e, gd));
      return true;
    }
    const rq = text.match(/^הגעות\s*(\d+)?$/i);
    if (rq) {
      const list = upcomingEvents(x);
      if (!list.length) {
        await say(sock, jid, '📅 אין אירועים.');
        return true;
      }
      const e = list[Math.max(0, (+rq[1] || 1) - 1)] || list[0];
      await say(sock, jid, rsvpSummary(x, e, gd));
      return true;
    }
  }

  /* ⏰ תזמון */
  {
    const add = text.match(/^תזמן\s+([\s\S]+)$/is);
    if (add) {
      const s = parseSchedule(add[1]);
      if (!s) {
        await say(sock, jid, `⏰ כתוב: ${P}תזמן 08:00 מחר בבוקר תזכורת לכולם\nאו: ${P}תזמן מחר 20:00 מסיבת חנוכה\nאו: ${P}תזמן 25.12 09:00 בוקר טוב`);
        return true;
      }
      x.scheduled.push({ id: `${Date.now()}`, at: s.at, text: s.text, by: senderName, jid });
      if (x.scheduled.length > 50) x.scheduled = x.scheduled.slice(-50);
      save();
      await say(sock, jid, `⏰ נקבע ל־*${schedLabel(s.at)}*:\n"${s.text}"`);
      return true;
    }
    if (/^תזמונים$/i.test(text)) {
      const list = x.scheduled.filter((s) => s.at > Date.now()).sort((a, b) => a.at - b.at);
      await say(
        sock,
        jid,
        list.length
          ? `⏰ *הודעות מתוזמנות*\n\n${list.map((s, i) => `${i + 1}. ${schedLabel(s.at)} — ${s.text.slice(0, 60)}`).join('\n')}\n\nלביטול: ${P}תזמן-בטל <מספר>`
          : `⏰ אין הודעות מתוזמנות.\n${P}תזמן 08:00 בוקר טוב לכולם`,
      );
      return true;
    }
    const cancel = text.match(/^תזמן-בטל\s+(\d+)$/i);
    if (cancel) {
      const list = x.scheduled.filter((s) => s.at > Date.now()).sort((a, b) => a.at - b.at);
      const it = list[+cancel[1] - 1];
      if (!it) {
        await say(sock, jid, '🤔 אין הודעה מתוזמנת כזו.');
        return true;
      }
      x.scheduled = x.scheduled.filter((s) => s !== it);
      save();
      await say(sock, jid, `🗑️ בוטל: ${it.text.slice(0, 60)}`);
      return true;
    }
  }

  /* 📝 סיכום יומי */
  {
    const m = text.match(/^סיכום-יומי(?:\s+(on|off|הפעל|כבה))?(?:\s+(\d{1,2}:\d{2}))?$/i);
    if (m) {
      if (!m[1]) {
        await say(
          sock,
          jid,
          `📝 סיכום יומי אוטומטי: *${x.digest.on ? 'פעיל ✅' : 'כבוי'}* בשעה ${x.digest.at}\nלהפעלה: ${P}סיכום-יומי on 21:00\nלכיבוי: ${P}סיכום-יומי off`,
        );
        return true;
      }
      const on = /^(on|הפעל)$/i.test(m[1]);
      if (on && !(x.digest.on)) {
        const _t = m[2] ? parseTime(m[2]) : null;
        if (_t) x.digest.at = `${String(_t.h).padStart(2, '0')}:${String(_t.mi).padStart(2, '0')}`;
      } else if (m[2]) {
        const _t = parseTime(m[2]);
        if (_t) x.digest.at = `${String(_t.h).padStart(2, '0')}:${String(_t.mi).padStart(2, '0')}`;
      }
      x.digest.on = on;
      save();
      await say(sock, jid, on ? `📝 סיכום יומי הופעל — כל יום ב-${x.digest.at}` : '📝 סיכום יומי כובה.');
      return true;
    }
    if (/^(מה פספסתי|סיכום)$/i.test(text)) {
      const ans = await buildProtocol(jid, gd).catch(() => null);
      await say(sock, jid, ans ? `📝 *מה קרה כאן (12 שעות אחרונות)*\n\n${ans}` : '🤔 אין מספיק הודעות בסיכום.');
      return true;
    }
  }

  /* 🎣 מודרציה ושקט לילה */
  {
    const ph = text.match(/^פישינג(?:\s+(on|off|הפעל|כבה))?$/i);
    if (ph) {
      if (!ph[1]) {
        await say(sock, jid, `🎣 סינון קישורי פישינג: *${x.moderate.phishing ? 'פעיל ✅' : 'כבוי'}*\nלהפעלה: ${P}פישינג on`);
        return true;
      }
      if (!isAdmin) {
        await say(sock, jid, '⛔ רק מנהלים.');
        return true;
      }
      x.moderate.phishing = /^(on|הפעל)$/i.test(ph[1]);
      save();
      await say(sock, jid, x.moderate.phishing ? '🎣 סינון פישינג הופעל — קישורים חשודים יימחקו אוטומטית.' : '🎣 סינון פישינג כובה.');
      return true;
    }
    const qm = text.match(/^שקט-לילה(?:\s+(on|off|הפעל|כבה))?(?:\s+(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2}))?$/i);
    if (qm) {
      if (!qm[1]) {
        await say(sock, jid, `🌙 שקט לילה: *${x.quiet.on ? 'פעיל ✅' : 'כבוי'}* (${x.quiet.from}–${x.quiet.to})\nלהפעלה: ${P}שקט-לילה on 23:00-07:00`);
        return true;
      }
      if (!isAdmin) {
        await say(sock, jid, '⛔ רק מנהלים.');
        return true;
      }
      x.quiet.on = /^(on|הפעל)$/i.test(qm[1]);
      if (qm[2] && qm[3]) {
        const f = parseTime(qm[2]), t2 = parseTime(qm[3]);
        if (f && t2) x.quiet = { ...x.quiet, from: qm[2], to: qm[3] };
      }
      save();
      await say(sock, jid, x.quiet.on ? `🌙 שקט לילה הופעל (${x.quiet.from}–${x.quiet.to}) — הבוט לא שולח הודעות אוטומטיות בשעות האלה.` : '🌙 שקט לילה כובה.');
      return true;
    }
  }

  /* 🎓 מבחן / כרטיסיות */
  {
    const q = text.match(/^מבחן\s+([\s\S]+)$/is);
    if (q) {
      const topic = q[1].trim();
      if (!topic) {
        await say(sock, jid, `🎓 כתוב: ${P}מבחן היסטוריה של ארץ ישראל`);
        return true;
      }
      try {
        const qs = await buildQuiz(topic);
        const letters = ['א', 'ב', 'ג', 'ד'];
        const body = qs
          .map((it, i) => {
            const opts = (it.options || []).map((o, k) => `${letters[k] || k + 1}. ${String(o).slice(0, 80)}`).join('\n');
            return `*${i + 1}. ${String(it.q || '').slice(0, 160)}*\n${opts}`;
          })
          .join('\n\n');
        const answers = qs.map((it, i) => `${i + 1}. ${letters[it.answer] || it.answer}`).join(' · ');
        await say(sock, jid, `🎓 *מבחן: ${topic}*\n\n${body}\n\nתשובות: ${spoiler(answers)}`);
      } catch (e) {
        await say(sock, jid, '😢 לא הצלחתי להכין מבחן כרגע, נסה שוב.');
      }
      return true;
    }
    const c = text.match(/^כרטיסיות\s+([\s\S]+)$/is);
    if (c) {
      const src = c[1].trim();
      if (src.length < 20) {
        await say(sock, jid, `🎓 הדבק טקסט ללמוד: ${P}כרטיסיות <טקסט>`);
        return true;
      }
      try {
        const cards = await buildCards(src);
        const body = cards.map((it, i) => `${i + 1}. ${String(it.q).slice(0, 120)}\n   ${spoiler(String(it.a).slice(0, 200))}`).join('\n\n');
        await say(sock, jid, `🎓 *כרטיסיות*\n\n${body}\n\n(הקש על הטקסט המוסתר כדי לחשוף את התשובה)`);
      } catch {
        await say(sock, jid, '😢 לא הצלחתי להכין כרטיסיות כרגע.');
      }
      return true;
    }
  }

  /* 🏷️ פרופיל הקבוצה */
  {
    if (/^(פרופיל-קבוצה|מידע-קבוצה|group-info)$/i.test(text)) {
      const meta = await sock.groupMetadata(jid).catch(() => null);
      const parts = meta?.participants || [];
      const admins = parts.filter((x2) => x2.admin).length;
      const created = meta?.creation ? new Date(meta.creation * 1000).toLocaleDateString('he-IL') : '—';
      const toggles = gd.toggles || {};
      const on = (v) => (v ? '✅' : '⬜');
      const lines = [
        `🏷️ *${meta?.subject || groupSubjectFallback(jid)}*`,
        meta?.desc ? `📝 ${String(meta.desc).slice(0, 200)}` : '',
        '',
        `👥 ${parts.length || '—'} חברים · 👑 ${admins || '—'} מנהלים · 📅 נוצרה ${created}`,
        '',
        '*הגנות:*',
        `${on(toggles.antilink)} אנטי-קישורים · ${on(toggles.anticurse)} אנטי-קללות · ${on(toggles.antispam)} אנטי-ספאם`,
        `${on(toggles.welcome)} ברוכים-הבאים · ${on(toggles.joinBonus)} מענק הצטרפות · ${on(gd.locks?.night?.on)} נעילת לילה`,
        '',
        `⚠️ מוזהרים: ${Object.keys(gd.warns || {}).length} · 🔇 מושתקים: ${(gd.muted || []).length}`,
        `💡 ${P}מדריך-ניהול לכל הפקודות`,
      ].filter(Boolean);
      await say(sock, jid, lines.join('\n'));
      return true;
    }
  }

  /* 🪪 כרטיס חבר */
  {
    const m = text.match(/^(כרטיס|כרטיס-חבר|member-card)(?:\s+(.+))?$/is);
    if (m) {
      const target = mentionsOf(msg)[0] || repliedSender(msg) || sender;
      const { W } = await import('./wallet.js');
      const w = W(target, gd.names[target] || '');
      const nm = nameOf(target, gd);
      const pts = Number(gd.points?.[target] || 0);
      const warns = Array.isArray(gd.warns?.[target]) ? gd.warns[target].length : 0;
      const joined = gd.joinedAt?.[target] ? new Date(gd.joinedAt[target]).toLocaleDateString('he-IL') : '—';
      const lines = [
        `🪪 *${nm}*`,
        '',
        `🪙 מטבעות: ${Number(w?.coins || 0).toLocaleString('he-IL')}`,
        `⭐ נקודות פעילות: ${pts.toLocaleString('he-IL')}`,
        `🏅 הישגים: ${(w?.achievements || []).length ? w.achievements.slice(0, 5).join(', ') : '—'}`,
        `⚠️ אזהרות: ${warns}`,
        `📅 בקבוצה מאז: ${joined}`,
      ];
      await say(sock, jid, lines.join('\n'));
      return true;
    }
  }

  /* 📋 פרוטוקול */
  if (/^(פרוטוקול|פרוטוקול פגישה)$/i.test(text)) {
    const ans = await buildProtocol(jid, gd).catch(() => null);
    await say(sock, jid, ans ? `📋 *פרוטוקול*\n\n${ans}` : '🤔 אין מספיק הודעות להפקת פרוטוקול (צריך לפחות 4 ב-12 שעות).');
    return true;
  }

  /* 🔖 שמירה וחיפוש */
  {
    if (/^שמור$/i.test(text)) {
      const c = msg?.message?.extendedTextMessage?.contextInfo || {};
      const qm = c.quotedMessage;
      const qt = qm?.conversation || qm?.extendedTextMessage?.text || qm?.imageMessage?.caption || '';
      if (!qt) {
        await say(sock, jid, `🔖 הגב להודעה וכתוב ${P}שמור כדי לשמור אותה.`);
        return true;
      }
      const by = nameOf(c.participant || sender, gd);
      x.saved.push({ at: Date.now(), text: String(qt).slice(0, 800), by });
      if (x.saved.length > 300) x.saved = x.saved.slice(-250);
      save();
      await say(sock, jid, `🔖 נשמר (${by}). ${P}שמורים לרשימה · ${P}חפש <מילה>`);
      return true;
    }
    if (/^שמורים$/i.test(text)) {
      const last = x.saved.slice(-10).reverse();
      await say(
        sock,
        jid,
        last.length
          ? `🔖 *הודעות שמורות (${x.saved.length})*\n\n${last.map((s, i) => `${i + 1}. ${s.text.slice(0, 90)} — ${s.by}`).join('\n')}`
          : `🔖 אין הודעות שמורות. הגב להודעה וכתוב ${P}שמור`,
      );
      return true;
    }
    const q = text.match(/^חפש\s+([\s\S]+)$/is);
    if (q) {
      const needle = q[1].trim().toLowerCase();
      if (needle.length < 2) {
        await say(sock, jid, `🔍 כתוב: ${P}חפש <מילה>`);
        return true;
      }
      const hits = [];
      for (const s of x.saved.slice().reverse()) {
        if (String(s.text).toLowerCase().includes(needle)) hits.push(`🔖 ${s.text.slice(0, 90)} — ${s.by}`);
        if (hits.length >= 6) break;
      }
      for (const l of recentChat(jid, 300).slice().reverse()) {
        if (hits.length >= 10) break;
        if (l.text && String(l.text).toLowerCase().includes(needle)) {
          hits.push(`💬 ${String(l.text).slice(0, 90)} — ${(gd.names[l.sender] || l.name || 'חבר').split(' ')[0]}`);
        }
      }
      await say(sock, jid, hits.length ? `🔍 *תוצאות ל־"${needle}"*\n\n${hits.join('\n')}` : `🔍 לא מצאתי "${needle}".`);
      return true;
    }
  }

  return false;
}

/* ---------- ⏱️ טיק: תזמונים + סיכום יומי ---------- */

export async function tickGroupTools(sock) {
  if (!sock) return;
  const d = load();
  const jids = Object.keys(d.groups || {});
  if (!jids.length) return;
  const now = Date.now();
  const today = dayKey();
  const hhmm = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;

  for (const jid of jids) {
    const x = g(jid);
    const quiet = inQuietHours(jid);
    // ⏰ הודעות שהגיע זמנן
    const due = x.scheduled.filter((s) => s.at <= now && s.at > now - 6 * 3600_000);
    if (due.length && !quiet) {
      x.scheduled = x.scheduled.filter((s) => !due.includes(s));
      save();
      for (const s of due) {
        try {
          await sock.sendMessage(jid, { text: String(s.text).slice(0, 900) });
          console.log(`⏰ scheduled sent -> ${jid}`);
        } catch (e) {
          console.warn('scheduled send:', String(e?.message || e).slice(0, 100));
        }
      }
    }
    // 📝 סיכום יומי
    if (x.digest?.on && x.digest.at === hhmm && x.digest.last !== today && !quiet) {
      x.digest.last = today;
      save();
      try {
        const { recapChat } = await import('./assistant.js');
        const gd = gdata(jid);
        const txt = await recapChat(jid, { hours: 24, min: 5, title: '📝 *סיכום יומי*' });
        if (txt) await sock.sendMessage(jid, { text: txt });
      } catch (e) {
        console.warn('digest:', String(e?.message || e).slice(0, 100));
      }
    }
  }
}

/** קבוצות עם נתונים — לפאנל/דיבוג */
export function groupToolJids() {
  return Object.keys(load().groups || {});
}
