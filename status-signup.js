// 📝 רישום לסטטוס: מי שכותב לבוט בפרטי נרשם לצפייה בסטטוסים שלו. מובנה נגד ספאם:
//  • הודעת ברוך-הבא נשלחת פעם אחת בלבד לכל מספר, אף פעם לא שוב (גם אם כותב הרבה)
//  • הגבלה גלובלית על כמות הודעות ברוך-הבא בשעה + השהיה אקראית כמו אדם (לא פרץ הודעות)
//  • הגנת הצפה: מי ששולח הרבה הודעות בדקה לא נרשם ולא מקבל תשובה, ונחסם זמנית
//  • הסרה בכל רגע ("הסר") — לא נרשם שוב אוטומטית, רק אם יבקש בעצמו ("סטטוס")
//  • תקרת מנויים, ורק משתמשי אמת (לא קבוצות/ערוצים/סטטוסים/הודעות עצמיות/היסטוריה ישנה)
import fs from 'node:fs';
import { loadStatusCfg, loadSubs, saveSubs } from './status-config.js';

const LIDMAP = new URL('./lid-map.json', import.meta.url);
const MAX_SUBS = 3000;
const WELCOME_PER_HOUR = 15;
const FLOOD_MSGS = 6, FLOOD_MS = 60_000, FLOOD_BAN_MS = 60 * 60_000;
const recent = new Map();   // jid -> [זמנים]
const banned = new Map();   // jid -> עד מתי
let lastWelcomeAt = 0;

const loadLidMap = () => { try { return JSON.parse(fs.readFileSync(LIDMAP, 'utf-8')) || {}; } catch { return {}; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** מספר טלפון (JID) של השולח: ישיר, או מזהה lid → ממירים (remoteJidAlt של Baileys או lid-map.json) */
function phoneJid(msg) {
  const rj = String(msg.key?.remoteJid || '');
  if (/@s\.whatsapp\.net$/.test(rj)) return `${rj.split('@')[0].split(':')[0]}@s.whatsapp.net`;
  if (/@lid$/.test(rj)) {
    const alt = String(msg.key?.remoteJidAlt || '');
    if (/@s\.whatsapp\.net$/.test(alt)) return `${alt.split('@')[0].split(':')[0]}@s.whatsapp.net`;
    const pn = loadLidMap()[rj.split('@')[0].split(':')[0]];
    if (pn) return `${pn}@s.whatsapp.net`;
  }
  return null;
}

const textOf = (m) => {
  const x = m.message || {};
  return String(x.conversation || x.extendedTextMessage?.text || x.imageMessage?.caption || x.videoMessage?.caption || '').trim();
};
const OPT_OUT = /^(הסר|הסרה|הסר אותי|הסר סטטוס|בטל|בטל סטטוס|stop|unsubscribe|remove)$/i;
const OPT_IN = /^(סטטוס|הרשמה|הרשם|הירשם|subscribe|status)$/i;

export async function handleStatusSignup(sock, msg) {
  const cfg = loadStatusCfg();
  if (!cfg.signup || !msg?.key || msg.key.fromMe) return;
  const rj = String(msg.key.remoteJid || '');
  if (!/@(s\.whatsapp\.net|lid)$/.test(rj)) return;                       // רק צ'אט פרטי (לא קבוצה/סטטוס/ערוץ)
  if (!msg.message || msg.message.protocolMessage || msg.message.reactionMessage || msg.message.senderKeyDistributionMessage && Object.keys(msg.message).length === 1) return;
  const ts = Number(msg.messageTimestamp || 0);
  if (ts && ts < Math.floor(Date.now() / 1000) - 120) return;             // היסטוריה ישנה — לא נרשמים

  const now = Date.now();
  // 🛡️ הגנת הצפה
  if ((banned.get(rj) || 0) > now) return;
  const arr = (recent.get(rj) || []).filter((t) => now - t < FLOOD_MS);
  arr.push(now); recent.set(rj, arr);
  if (arr.length > FLOOD_MSGS) { banned.set(rj, now + FLOOD_BAN_MS); console.log(`📝 סטטוס-רישום: הצפה מ-${rj} — מתעלמים שעה`); return; }
  if (recent.size > 5000) for (const [k, v] of recent) if (!v.some((t) => now - t < FLOOD_MS)) recent.delete(k);

  const pn = phoneJid(msg);
  if (!pn) return;                                                          // אין מספר טלפון — אי אפשר לשלוח לו סטטוס
  const d = loadSubs();
  const text = textOf(msg);
  const reply = async (t) => { await sleep(3000 + Math.random() * 5000); await sock.sendMessage(rj, { text: t }); };

  if (OPT_OUT.test(text)) {
    if (d.subs[pn] || !d.blocked[pn]) {
      delete d.subs[pn]; d.blocked[pn] = now; saveSubs(d);
      await reply('הוסרת מעדכוני הסטטוס ✅\nלהצטרף שוב אפשר לכתוב: סטטוס').catch(() => {});
    }
    return;
  }
  if (OPT_IN.test(text) && !d.subs[pn]) {                                   // בקשה מפורשת — גם מי שהוסר חוזר
    delete d.blocked[pn]; d.subs[pn] = { at: now }; saveSubs(d);
    await reply('נרשמת לעדכוני הסטטוס 📲\nלהסרה כתוב: הסר').catch(() => {});
    return;
  }
  if (d.subs[pn] || d.blocked[pn]) return;                                  // כבר רשום / ביקש הסרה — שום דבר
  if (Object.keys(d.subs).length >= MAX_SUBS) return;                       // תקרת מנויים

  d.subs[pn] = { at: now };
  const first = !d.welcomed[pn];
  // ברוך-הבא: פעם אחת למספר, מוגבל בשעה, ובמרווח מינימלי בין הודעות
  const h = d.hourly.at && now - d.hourly.at < 3600_000 ? d.hourly : { at: now, n: 0 };
  const canWelcome = first && h.n < WELCOME_PER_HOUR && now - lastWelcomeAt > 4000;
  if (canWelcome) { d.welcomed[pn] = now; h.n++; d.hourly = h; lastWelcomeAt = now; }
  saveSubs(d);
  console.log(`📝 נרשם לסטטוס: ${pn}${canWelcome ? ' (נשלח ברוך-הבא)' : ''}`);
  if (canWelcome) await reply(`נרשמת לעדכוני הסטטוס של הבוט 📲 (עד ${cfg.perDay} ביום)\nלהסרה כתוב: הסר`).catch(() => {});
}
