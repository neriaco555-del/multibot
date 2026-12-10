// 📝 רישום לסטטוס: מי שכותב לבוט בפרטי הודעה עם המילה "סטטוס" — הבוט שואל את שמו, שומר אותו אוטומטית,
// שולח הודעת אישור עם אפשרויות (הסרה / משוב → מספר ההפניה) + סטיקר "שלחתי עכשיו לבוט בפרטי".
// מובנה נגד ספאם:
//  • הבוט לא פותח שיחה לבד — רק עונה למי שכתב "סטטוס", וכל שיחה כזו נענית במספר הודעות קבוע וקטן
//  • בקשת שם: פעם ב-30 דקות לכל היותר למספר, פג תוקף אחרי 10 דקות, ושם לא תקין פעמיים מבטל
//  • מי שכבר רשום ושוב כותב "סטטוס": התפריט והסטיקר נשלחים לכל היותר פעם ב-10 דקות
//  • תור שליחה אחד: השהיה אקראית כמו אדם, רווח מינימלי בין הודעות, ותקרה גלובלית בשעה
//  • הגנת הצפה: יותר מ-6 הודעות בדקה — מתעלמים שעה; תקרת מנויים; רק צ'אט פרטי אמיתי (לא קבוצות/ערוצים/סטטוסים/עצמי/היסטוריה)
//  • הסרה בכל רגע ("הסר") — לא נרשם מחדש אלא אם יבקש בעצמו ("סטטוס")
import fs from 'node:fs';
import { downloadMediaMessage } from '@whiskeysockets/baileys';
import { loadStatusCfg, loadSubs, saveSubs } from './status-config.js';

const LIDMAP = new URL('./lid-map.json', import.meta.url);
const STICKER = new URL('./assets/status-sticker.webp', import.meta.url);
const CONTACT = String(process.env.STATUS_CONTACT || '972555655217').replace(/\D/g, '');   // מספר לשאלות / משוב / עזרה
const OWNER = '972555655217';   // הבעלים: סטיקר שהוא שולח לבוט בפרטי הופך לסטיקר הרישום
const MAX_SUBS = 3000;
const OUT_PER_HOUR = 60, OUT_GAP_MS = 3000;
const FLOOD_MSGS = 6, FLOOD_MS = 60_000, FLOOD_BAN_MS = 60 * 60_000;
const NAME_TTL = 10 * 60_000, NAME_COOLDOWN = 30 * 60_000, MENU_COOLDOWN = 10 * 60_000;

const recent = new Map();    // jid -> [זמנים] (הגנת הצפה)
const banned = new Map();    // jid -> עד מתי
const pending = new Map();   // jid -> { at, bad }  ממתין לשם
const cooldown = new Map();  // jid -> עד מתי לא שואלים שוב שם
const menuAt = new Map();    // jid -> מתי נשלח תפריט
let chain = Promise.resolve(); let outHour = { at: 0, n: 0 };

const loadLidMap = () => { try { return JSON.parse(fs.readFileSync(LIDMAP, 'utf-8')) || {}; } catch { return {}; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** תור שליחה גלובלי: מקביל לאדם — השהיה אקראית, רווח בין הודעות, ותקרה בשעה (מעבר לה — מוותרים) */
function say(sock, jid, content) {
  chain = chain.then(async () => {
    const now = Date.now();
    if (!outHour.at || now - outHour.at > 3600_000) outHour = { at: now, n: 0 };
    if (outHour.n >= OUT_PER_HOUR) return;
    outHour.n++;
    await sleep(OUT_GAP_MS + 2000 + Math.random() * 4000);
    // הבוט חוסם כל שליחה בפרטי (עטיפת sendMessage) — הרישום לסטטוס עונה דרך השליחה הגולמית, ורק לפי הכללים כאן
    await (sock.sendPrivateRaw || sock.sendMessage.bind(sock))(jid, content);
    console.log(`📝 נשלח ${content.sticker ? 'סטיקר' : 'הודעה'} ל-${String(jid).split('@')[0].slice(-4)}`);
  }).catch((e) => console.warn('📝 status-signup send:', String(e?.message || '').slice(0, 100)));
  return chain;
}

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
const TRIGGER = /סטטוס|\bstatus\b/i;

/** שם תקין: 1–4 מילים של אותיות (עברית/אנגלית/ספרות/גרש/מקף), עד 30 תווים, בלי קישורים ובלי מילות פקודה */
function cleanName(t) {
  const n = String(t || '').replace(/\s+/g, ' ').trim();
  if (!n || n.length > 30 || n.split(' ').length > 4) return null;
  if (/https?:|www\.|@|\d{5,}/i.test(n) || TRIGGER.test(n) || OPT_OUT.test(n)) return null;
  if (!/^[\p{L}\p{N} '"׳״.\-]+$/u.test(n)) return null;
  return n;
}

const menuText = (name, perDay) => `נרשמת, ${name}! 📲\nמעכשיו תראה את הסטטוסים של הבוט (עד ${perDay} ביום).\n\nאפשרויות:\n• לצאת מהרשימה — כתוב כאן: הסר\n• שאלה או משוב — פנה ל-${CONTACT.replace(/^972/, '0')}: https://wa.me/${CONTACT}`;

/** הודעת פתיחה — נשלחת פעם אחת לכל מספר חדש שכותב לבוט בפרטי */
const introText = () => `היי! 👋 הגעת ל*מולטי בוט*.\n\nיש שתי אפשרויות:\n1️⃣ להשתמש בבוט בקבוצה — צריך להוסיף אותו לקבוצה, ולכל שאלה לפנות לבעלים: *${CONTACT.replace(/^972/, '0')}*\n2️⃣ לקבל את הסטטוסים של הבוט — פשוט כתוב לי כאן כל הודעה, ואשאל אותך איך קוראים לך\n\nלפנייה ישירה: https://wa.me/${CONTACT}`;
const groupText = () => `לשימוש בבוט בקבוצה:\n• הוסף את הבוט כחבר בקבוצה (ולפעולות ניהול — גם כמנהל)\n• לכל שאלה או בעיה פנה לבעלים: *${CONTACT.replace(/^972/, '0')}*\nhttps://wa.me/${CONTACT}\n\nרוצה לקבל את הסטטוסים של הבוט? פשוט כתוב לי כאן כל הודעה 🙂`;


export async function handleStatusSignup(sock, msg) {
  const cfg = loadStatusCfg();
  if (!cfg.signup || !msg?.key || msg.key.fromMe) return;
  const rj = String(msg.key.remoteJid || '');
  if (!/@(s\.whatsapp\.net|lid)$/.test(rj)) return;                       // רק צ'אט פרטי (לא קבוצה/סטטוס/ערוץ)
  const m = msg.message;
  if (!m || m.protocolMessage || m.reactionMessage) return;
  const ts = Number(msg.messageTimestamp || 0);
  if (ts && ts < Math.floor(Date.now() / 1000) - 120) return;             // היסטוריה ישנה

  const now = Date.now();
  if ((banned.get(rj) || 0) > now) return;                                  // 🛡️ הגנת הצפה
  const arr = (recent.get(rj) || []).filter((t) => now - t < FLOOD_MS);
  arr.push(now); recent.set(rj, arr);
  if (arr.length > FLOOD_MSGS) { banned.set(rj, now + FLOOD_BAN_MS); pending.delete(rj); console.log(`📝 סטטוס-רישום: הצפה מ-${rj} — מתעלמים שעה`); return; }
  if (recent.size > 5000) for (const [k, v] of recent) if (!v.some((t) => now - t < FLOOD_MS)) recent.delete(k);

  // 🎨 הבעלים שולח סטיקר לבוט בפרטי → נשמר כסטיקר שנשלח אחרי רישום לסטטוס
  if (m.stickerMessage) {
    const own = phoneJid(msg);
    if (own && own.split('@')[0] === OWNER) {
      try {
        const buf = await downloadMediaMessage(msg, 'buffer', {}, { reuploadRequest: sock.updateMediaMessage });
        if (!buf?.length || buf.length > 500 * 1024) throw new Error('size');
        const tmp = new URL('./assets/status-sticker.tmp', import.meta.url);
        fs.writeFileSync(tmp, buf); fs.renameSync(tmp, STICKER);
        console.log(`📝 סטיקר הרישום עודכן (${buf.length}B)`);
        say(sock, rj, { sticker: buf });
        say(sock, rj, { text: 'הסטיקר נשמר ✅ מעכשיו הוא יישלח אחרי כל רישום לסטטוס' });
      } catch (e) { console.warn('📝 סטיקר: שמירה נכשלה:', String(e?.message || '').slice(0, 80)); say(sock, rj, { text: 'לא הצלחתי לשמור את הסטיקר, נסה לשלוח שוב' }); }
    }
    return;
  }

  const text = textOf(msg);
  const waiting = pending.get(rj);
  const isOptOut = OPT_OUT.test(text);
  const pn = phoneJid(msg);
  if (!pn) return;                                                          // אין מספר טלפון — אי אפשר לשלוח לו סטטוס
  const isOwnerPn = pn.split('@')[0] === OWNER;
  const d = loadSubs();

  // 👋 פתיחה חד-פעמית לכל מספר חדש (לא לבעלים) — שתי אפשרויות
  d.welcomed = d.welcomed || {};
  if (!isOwnerPn && !isOptOut && !waiting && !d.subs[pn] && !d.welcomed[pn]) {
    d.welcomed[pn] = now;
    saveSubs(d);
    console.log(`📝 פתיחה נשלחה ל-${pn}`);
    say(sock, rj, { text: introText() });
    return;
  }

  // 1️⃣ בחר "להוסיף לקבוצה" — הסבר קצר
  if (!isOwnerPn && !waiting && /^(1|1️⃣|קבוצה|לצרף|צרף|הוסף|הוספה)$/i.test(text)) {
    say(sock, rj, { text: groupText() });
    return;
  }

  // כל הודעה בפרטי (ממי שאינו הבעלים) מתחילה את זרימת הסטטוסים
  const isTrigger = TRIGGER.test(text) || !isOwnerPn;
  if (!isTrigger && !isOptOut && !(waiting && now - waiting.at < NAME_TTL)) return;   // לא קשור לסטטוס — לא עונים בכלל

  if (isOptOut) {                                                           // 🚪 הסרה
    pending.delete(rj);
    if (d.subs[pn]) {
      delete d.subs[pn]; d.blocked[pn] = now; saveSubs(d);
      say(sock, rj, { text: `הוסרת מעדכוני הסטטוס ✅\nלהצטרף שוב כתוב: סטטוס\nשאלה או משוב: https://wa.me/${CONTACT}` });
    }
    return;
  }

  if (waiting && now - waiting.at < NAME_TTL && !TRIGGER.test(text)) {     // ✍️ זו התשובה עם השם (כל טקסט — גם בלי מילת סטטוס)
    const name = cleanName(text);
    if (!name) {
      if (++waiting.bad >= 2) { pending.delete(rj); cooldown.set(rj, now + NAME_COOLDOWN); return; }
      say(sock, rj, { text: 'לא הצלחתי להבין את השם 🙂 כתוב רק את השם שלך (עד 4 מילים)' });
      return;
    }
    pending.delete(rj);
    if (!d.subs[pn] && Object.keys(d.subs).length >= MAX_SUBS) return;
    delete d.blocked[pn]; d.subs[pn] = { at: now, name }; saveSubs(d);
    console.log(`📝 נרשם לסטטוס: ${name} ${pn}`);
    say(sock, rj, { sticker: fs.readFileSync(STICKER) });                   // קודם הסטיקר, ואחריו התפריט (בלי הודעה לפני הסטיקר)
    say(sock, rj, { text: menuText(name, cfg.perDay) });                   // סטיקר "שלחתי עכשיו לבוט בפרטי"
    return;
  }

  // כתבו "סטטוס"
  pending.delete(rj);
  if (d.subs[pn]) {                                                         // כבר רשום — תפריט, לכל היותר פעם ב-6 שעות
    if (now - (menuAt.get(rj) || 0) < MENU_COOLDOWN) return;
    menuAt.set(rj, now);
    say(sock, rj, { sticker: fs.readFileSync(STICKER) });
    say(sock, rj, { text: menuText(d.subs[pn].name || 'חבר', cfg.perDay) });
    return;
  }
  if ((cooldown.get(rj) || 0) > now) return;                                // כבר שאלנו לאחרונה
  if (Object.keys(d.subs).length >= MAX_SUBS) return;
  cooldown.set(rj, now + NAME_COOLDOWN);
  pending.set(rj, { at: now, bad: 0 });
  say(sock, rj, { text: 'היי! 👋 כדי להירשם לסטטוסים של הבוט — איך קוראים לך? (כתוב רק את השם)' });
}
