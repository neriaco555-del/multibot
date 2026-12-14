/**
 * 🛡️ שומר חכם — מודרציה חכמה לקבוצות.
 *
 * שכבה אחת שמרכזת את כל מה שהבעלים רוצה להסיר, עם שיקול דעת של AI:
 *  • קישורים (כולל קישורי קבוצות/הזמנה) — סינון לפי דומיין מותר
 *  • ברקודים (QR בתמונות) — מזוהה מקומית עם jsqr, לא מבזבז AI
 *  • קללות ומילים אסורות שהבעלים הגדיר (משתמש באותה רשימה של !מילה-אסורה)
 *  • כללים חופשיים בשפה טבעית: "פרסומות של הימורים", "קישורים לקבוצות אחרות",
 *    "מכירת מספרי טלפון" — נבדקים גם כמילות מפתח וגם על ידי AI סמנטי
 *
 * פעולות: מחיקה + אזהרה, ו־3 אזהרות = הרחקה (בדיוק כמו שאר המודרציה).
 * הבעלים והמנהלים פטורים; פקודות (עם קידומת) לא נבדקות.
 */
import fs from 'node:fs';
import { downloadMediaMessage } from '@whiskeysockets/baileys';
import { chatAI } from './ai-chat.js';
import { config } from './config.js';
import { gdata } from './advanced.js';
import { hasCurse, isSenderAdmin, isMuted, deleteMsg, addWarn, clearWarns, muteUser } from './admin.js';

const DB = new URL('./smartguard.json', import.meta.url);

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
  }, 600);
}

/** הגדרות השומר לקבוצה (ברירת מחדל: כבוי) */
export function guardCfg(jid) {
  const d = load();
  d.groups = d.groups || {};
  const g = (d.groups[jid] = d.groups[jid] || {});
  if (typeof g.on !== 'boolean') g.on = false;
  if (!['off', 'smart', 'full'].includes(g.ai)) g.ai = 'smart';
  if (typeof g.links !== 'boolean') g.links = true;
  if (typeof g.curses !== 'boolean') g.curses = true;
  if (typeof g.qr !== 'boolean') g.qr = true;
  if (!Array.isArray(g.rules)) g.rules = [];
  if (!Array.isArray(g.allow)) g.allow = [];
  return g;
}

/* ---------- זיהוי מקומי (בלי AI) ---------- */

const LINK_RE = /(?:https?:\/\/|www\.|wa\.me\/|chat\.whatsapp\.com\/|t\.me\/)/i;

function linkHosts(text) {
  const out = [];
  const re = /(?:https?:\/\/|www\.)([^\s/]+)/gi;
  let m;
  while ((m = re.exec(String(text || '')))) out.push(String(m[1]).toLowerCase().replace(/^www\./, ''));
  return out;
}

/** האם ההודעה מכילה קישור שאסור (לפי רשימת ההיתר של השומר) */
export function hasForbiddenLink(text, allow = []) {
  if (!LINK_RE.test(String(text || ''))) return false;
  const hosts = linkHosts(text);
  if (!hosts.length) return true; // קישור בלי דומיין ברור (wa.me, chat.whatsapp...) — אסור
  const ok = (hosts2, a) => a.some((d) => hosts2 === d || hosts2.endsWith(`.${d}`));
  return hosts.some((h) => !ok(h, (allow || []).map((x) => String(x).toLowerCase().replace(/^www\./, ''))));
}

/** פענוח QR מתמונה — מחזיר את הטקסט שבתוך הברקוד או null */
export async function readQrFromImage(buf) {
  try {
    const sharp = (await import('sharp')).default;
    const jsQR = (await import('jsqr')).default;
    const { data, info } = await sharp(buf).resize(720, 720, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const code = jsQR(new Uint8ClampedArray(data), info.width, info.height);
    return code?.data || null;
  } catch {
    return null;
  }
}

/* ---------- AI ---------- */

const verdictCache = new Map(); // text -> { at, remove, why }
const VERDICT_TTL = 6 * 3600_000;

const GUARD_SYSTEM =
  'אתה שומר קבוצת וואטסאפ. אתה מקבל הודעה אחת והחלטה אם להסיר אותה מהקבוצה.\n' +
  'הסר אם ההודעה היא: ספאם/פרסומת, הזמנה לקבוצה אחרת, הימורים, תוכן מיני או פוגעני, קללות או העלבות,\n' +
  'הונאה/פישינג, מכירת מוצרים אסורים, או הפרה של כללי הבעלים שיינתנו לך.\n' +
  'אל תסיר: שיחה רגילה, שאלות, בדיחות תמימות, ברכות, תזכורות, פקודות של הבוט, או הודעות של מנהלים.\n' +
  'החזר JSON בלבד: {"remove":true|false,"why":"עד 5 מילים"}\n';

/** כללי ברירת מחדל לכל קבוצה עם השומר דלוק (בנוסף לכללי הבעלים) */
const BASE_RULES = [
  'ספאם ופרסומות (כולל "רווח מובטח", השקעות, הלוואות, קורסים)',
  'הזמנות לקבוצות או ערוצים אחרים',
  'הימורים וקזינו',
  'תוכן מיני או פוגעני',
  'הונאה, פישינג וגניבת זהות',
];

function buildPrompt(text, rules) {
  const all = [...BASE_RULES, ...(rules || [])];
  const head =
    GUARD_SYSTEM + '\nכללי הקבוצה (הסר אם ההודעה מפרה אחד מהם):\n' +
    all.map((r, i) => (i + 1) + '. ' + r).join('\n');
  const examples =
    '\n\nדוגמאות:\n' +
    '"מכירת זהב, רווח מובטח 30% בחודש" → {"remove":true,"why":"פרסומת והבטחת רווח"}\n' +
    '"מתי נפגשים מחר?" → {"remove":false,"why":"שיחה רגילה"}\n\n';
  return head + examples + 'ההודעה לבדיקה:\n<<<' + String(text).slice(0, 1200) + '>>>';
}

function parseVerdict(out) {
  const m = String(out || '').match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    const raw = j.remove;
    const remove = raw === true || raw === 'true' || raw === 1 || raw === '1';
    return { remove, why: String(j.why || '').slice(0, 60) };
  } catch {
    return null;
  }
}

async function aiVerdict(text, rules, allowLinks) {
  const key = (allowLinks ? 'a' : 'b') + '|' + rules.join('|') + '|' + text.slice(0, 400);
  const c = verdictCache.get(key);
  if (c && Date.now() - c.at < VERDICT_TTL) return c;
  const prompt = buildPrompt(text, rules);
  for (const quality of ['fast', 'smart']) {
    try {
      const { text: out } = await chatAI(prompt, [], { json: true, quality, maxTokens: 200, temperature: 0 });
      const v = parseVerdict(out);
      if (!v) {
        console.warn('guard ai: no-json from', quality, String(out || '').slice(0, 60));
        continue;
      }
      const res = { at: Date.now(), ...v };
      verdictCache.set(key, res);
      if (verdictCache.size > 500) verdictCache.clear();
      return res;
    } catch (e) {
      console.warn('guard ai fail:', quality, String(e?.message || e).slice(0, 80));
    }
  }
  return { at: Date.now(), remove: false, why: '' };
}

/* ---------- פעולה: מחיקה + אזהרה ---------- */

async function punish(sock, jid, msg, sender, icon, reason) {
  const gd = gdata(jid);
  const dig = String(sender).split('@')[0].split(':')[0];
  const who = `@${dig}`;
  try {
    await deleteMsg(sock, jid, msg);
  } catch {}
  const n = addWarn(gd, sender);
  try {
    (await import('./advanced.js')).save();
  } catch {}
  console.log(`🛡️ ${icon} guard ${jid} ${dig}: ${reason} (אזהרה ${n}/3)`);
  let text = `${icon} ${reason} (אזהרה ${n}/3) (${who})`;
  if (n >= 3) {
    muteUser(gd, sender);
    try { (await import('./advanced.js')).save(); } catch {}
    clearWarns(gd, sender);
    try { (await import('./advanced.js')).save(); } catch {}
    text = `${icon} ${reason}\n🔇 ${who} הושתק אחרי 3 אזהרות — הודעותיו יימחקו עד שהבעלים יחליט מה לעשות איתו.\nלשחרור: ${config.BOT_PREFIX}שחרר · להרחקה: ${config.BOT_PREFIX}קיק`;
  }
  try {
    await sock.sendMessage(jid, { text, mentions: [sender] });
  } catch {}
}

/* ---------- הפקודה הראשית ---------- */

/**
 * בדיקת הודעה בקבוצה. מחזיר true אם ההודעה הוסרה (ואז קוראים return).
 * ctx: { sock, msg, jid, text, isGroup, isAdmin }
 */
export async function smartGuard(ctx) {
  const { sock, msg, jid, isGroup, isAdmin } = ctx;
  if (!isGroup || isAdmin || msg.key?.fromMe) return false;
  const cfg = guardCfg(jid);
  if (!cfg.on) return false;
  const text = String(ctx.text || '').trim();
  if (text.startsWith(config.BOT_PREFIX)) return false; // פקודה — לא נוגעים
  const sender = msg.key.participant || jid;

  const gd = gdata(jid);

  // מושתק — מוחקים בשקט, בלי אזהרות ובלי הודעות
  if (isMuted(gd, sender)) {
    await deleteMsg(sock, jid, msg);
    return true;
  }

  // 1) קללות ומילים אסורות
  if (cfg.curses && text && hasCurse(text, gd.curseExtra)) {
    await punish(sock, jid, msg, sender, '🤬', 'שפה לא נאותה הוסרה.');
    return true;
  }

  // 2) קישורים
  if (cfg.links && text && hasForbiddenLink(text, cfg.allow)) {
    await punish(sock, jid, msg, sender, '🔗', 'קישור אסור הוסר.');
    return true;
  }

  // 3) ברקודים בתמונות
  if (cfg.qr && msg.message?.imageMessage) {
    try {
      const buf = await downloadMediaMessage(msg, 'buffer', {}, { reuploadRequest: sock.updateMediaMessage });
      const code = await readQrFromImage(buf);
      if (code) {
        const bad = LINK_RE.test(code) || cfg.rules.some((r) => r && code.toLowerCase().includes(String(r).toLowerCase()));
        if (bad) {
          await punish(sock, jid, msg, sender, '🔳', 'ברקוד עם קישור/תוכן אסור הוסר.');
          return true;
        }
      }
    } catch {}
  }

  // 4) שיקול דעת AI — רק כשיש מה לבדוק (חוסך עלויות)
  if (cfg.ai !== 'off' && text.length >= 6) {
    const suspicious = /הצטרפ|קבוצה|קישור|לינק|מבצע|הימור|כנסו|פרסומת|חינם|הזמנ|מכיר|מכירה|טלגרם|בוט|זכית|מתנה|הלוואה|ריבית|\d{3}[- ]?\d{7}/i.test(text);
    const hitRule = cfg.rules.some((r) => r && text.includes(String(r)));
    const shouldAsk = cfg.ai === 'full' || suspicious || hitRule || LINK_RE.test(text) || msg.message?.imageMessage;
    if (shouldAsk) {
      const v = await aiVerdict(text, cfg.rules, cfg.links);
      if (v.remove) {
        await punish(sock, jid, msg, sender, '🧠', `הוסר על ידי השומר החכם${v.why ? `: ${v.why}` : '.'}`);
        return true;
      }
    }
  }

  return false;
}

/* ---------- פקודות הבעלים ---------- */

const onoff = (s) => (/^(on|הפעל|כן|פעיל)$/i.test(s) ? true : /^(off|כבה|לא|כבוי)$/i.test(s) ? false : null);

/**
 * פקודות `!שומר ...`. מחזיר true אם טופל.
 * ctx: { sock, msg, jid, text, prefix, isAdmin }
 */
export async function guardCommands(ctx) {
  const { sock, jid, prefix, isAdmin } = ctx;
  const text = String(ctx.text || '').trim();
  const m = text.match(/^שומר(?:\s+([\s\S]+))?$/i) || text.match(/^שומר-חכם(?:\s+([\s\S]+))?$/i);
  if (!m) return false;
  const cfg = guardCfg(jid);
  const arg = (m[1] || '').trim();
  const send = (t) => sock.sendMessage(jid, { text: t });

  const status = () =>
    `🛡️ *השומר החכם*\n\n` +
    `מצב: *${cfg.on ? 'פעיל ✅' : 'כבוי'}*\n` +
    `🧠 AI: *${cfg.ai === 'off' ? 'כבוי' : cfg.ai === 'full' ? 'בודק כל הודעה' : 'חכם (רק חשודות)'}*\n` +
    `🔗 קישורים: ${cfg.links ? '✅' : '⚪'} · 🤬 קללות: ${cfg.curses ? '✅' : '⚪'} · 🔳 ברקודים: ${cfg.qr ? '✅' : '⚪'}\n` +
    `📜 כללי הבעלים: ${cfg.rules.length ? `${cfg.rules.length}` : 'אין'}\n\n` +
    `הפעלה: ${prefix}שומר on\nכלל חדש: ${prefix}שומר כלל פרסומות של הימורים\nרשימה: ${prefix}שומר כללים`;

  if (!arg) {
    await send(status());
    return true;
  }

  if (/^(מצב|סטטוס|status)$/i.test(arg)) {
    await send(status());
    return true;
  }

  if (!isAdmin) {
    await send('⛔ ניהול השומר — למנהלים בלבד.');
    return true;
  }

  if (/^(on|off|הפעל|כבה)$/i.test(arg)) {
    cfg.on = onoff(arg);
    save();
    await send(cfg.on ? '🛡️ השומר החכם הופעל ✅' : '🛡️ השומר החכם כובה.');
    return true;
  }

  const toggle = arg.match(/^(קישורים|קללות|ברקודים|qr)\s+(on|off|הפעל|כבה)$/i);
  if (toggle) {
    const key = /קישור/.test(toggle[1]) ? 'links' : /קלל/.test(toggle[1]) ? 'curses' : 'qr';
    cfg[key] = onoff(toggle[2]);
    save();
    await send(`🛡️ ${key === 'links' ? 'סינון קישורים' : key === 'curses' ? 'סינון קללות' : 'סינון ברקודים'} ${cfg[key] ? 'הופעל ✅' : 'כובה'}`);
    return true;
  }

  const ai = arg.match(/^ai\s+(on|off|full|מלא|חכם)$/i);
  if (ai) {
    const v = ai[1].toLowerCase();
    cfg.ai = v === 'off' ? 'off' : v === 'full' || v === 'מלא' ? 'full' : 'smart';
    save();
    await send(`🧠 שיקול דעת AI: *${cfg.ai === 'off' ? 'כבוי' : cfg.ai === 'full' ? 'כל הודעה' : 'חכם'}*`);
    return true;
  }

  const add = arg.match(/^כלל\s+([\s\S]+)$/i);
  if (add) {
    const rule = add[1].trim().slice(0, 160);
    if (cfg.rules.length >= 30) {
      await send('📜 הגעתם ל-30 כללים. מחקו כלל קודם.');
      return true;
    }
    if (!cfg.rules.includes(rule)) {
      cfg.rules.push(rule);
      save();
    }
    await send(`📜 נוסף כלל: "${rule}"\nסה״כ ${cfg.rules.length} כללים.`);
    return true;
  }

  if (/^כללים$/i.test(arg)) {
    await send(
      cfg.rules.length
        ? `📜 *כללי השומר:*\n${cfg.rules.map((r, i) => `${i + 1}. ${r}`).join('\n')}\n\nלמחיקה: ${prefix}שומר מחק <מספר>`
        : `📜 אין כללים עדיין.\nדוגמה: ${prefix}שומר כלל פרסומות של הימורים`,
    );
    return true;
  }

  const del = arg.match(/^מחק\s+(\d+)$/i);
  if (del) {
    const i = +del[1] - 1;
    if (i < 0 || i >= cfg.rules.length) {
      await send('🤔 אין כלל כזה.');
      return true;
    }
    const [removed] = cfg.rules.splice(i, 1);
    save();
    await send(`🗑️ נמחק: "${removed}"`);
    return true;
  }

  if (/^נקה$/i.test(arg)) {
    cfg.rules = [];
    save();
    await send('🧹 כל הכללים נמחקו.');
    return true;
  }

  const allow = arg.match(/^(?:התר|אפשר)\s+([\s\S]+)$/i);
  if (allow) {
    const d = allow[1].trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/\s]/)[0];
    if (d && !cfg.allow.includes(d)) {
      cfg.allow.push(d);
      save();
    }
    await send(`✅ הדומיין ${d} מותר (${cfg.allow.length} מותרים).`);
    return true;
  }

  if (/^מותר(?:ים)?$/i.test(arg)) {
    await send(cfg.allow.length ? `✅ דומיינים מותרים:\n${cfg.allow.map((d) => `• ${d}`).join('\n')}` : `אין דומיינים מותרים — כל קישור נחסם.\nלהוספה: ${prefix}שומר התר example.com`);
    return true;
  }

  await send(status());
  return true;
}
