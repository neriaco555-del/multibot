/**
 * 🧠 מצב "עוזר AI" — קבוצות מיועדות בלבד.
 *
 * בקבוצה מיועדת הבוט:
 *  • מוריד שירים/סרטונים לבד (קישור יוטיוב בודד, או בקשה ברורה "תוריד/תשמיע ...") — בלי להיות מתויג.
 *  • בכל שאר העניינים עונה רק כשפונים אליו בפירוש: תיוג / reply / קריאה בשם / המשך שיחה מיידי.
 *    ההחלטה "האם פנו אליי" נעשית עם AI קטן שרואה את הקשר השיחה — לא לפי קידומת.
 *  • אחרי שפנו אליו אין צורך ב-! — הניתוב הקיים (nlp.js) מבין בקשות חופשיות, כולל "טבלה".
 */
import fs from 'node:fs';
import { config } from './config.js';
import { chatAI } from './ai-chat.js';
import { normalizeNaturalCommand } from './nlp.js';

/* ================= 📌 קבוצות מיועדות ================= */

const FILE = new URL('./assistant-groups.json', import.meta.url);
const jids = new Set(
  (process.env.ASSISTANT_GROUPS || '').split(',').map((s) => s.trim()).filter(Boolean),
);
try {
  for (const j of JSON.parse(fs.readFileSync(FILE, 'utf-8')).jids || []) jids.add(j);
} catch {}

/** קבוצה מיועדת חייבת להיות מורשית לקריאה ולכתיבה (בלי לצמצם את ALLOWED_GROUPS אם הוא ריק = "הכל מורשה"). */
function authorize(jid) {
  if (config.ALLOWED_GROUPS.length && !config.ALLOWED_GROUPS.includes(jid)) config.ALLOWED_GROUPS.push(jid);
  if (!config.SEND_GROUPS.includes(jid)) config.SEND_GROUPS.push(jid);
}
for (const j of jids) authorize(j);

export const isAssistantGroup = (jid) => jids.has(String(jid || ''));
export const listAssistantGroups = () => [...jids];

export function setAssistantGroup(jid, on) {
  if (on) { jids.add(jid); authorize(jid); } else jids.delete(jid);
  try { fs.writeFileSync(FILE, JSON.stringify({ jids: [...jids] })); } catch {}
}

/* ================= 🎯 האם פנו אליי? ================= */

const NAME_RE = /(?<![\p{L}\p{N}])ה?(מולטי(?:[\s-]?בוט)?|בוט|עוזר(?:ת)?|ai)(?![\p{L}\p{N}])/iu;
// פנייה ישירה בראש ההודעה: "מולטי, ...", "היי בוט ..." — ברורה בלי AI
const NAME_LEAD_RE = /^\s*(?:היי|הי|שלום|אהלן|הלו|יו|נו|תגיד|תגידי)?[\s,]*(?:מולטי(?:[\s-]?בוט)?|בוט|עוזר(?:ת)?)\s*[,:!\-—]/iu;
const YT_ONLY_RE = /^\s*(https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?\S*v=|shorts\/)|youtu\.be\/)\S+)\s*$/i;
const DOWNLOAD_CMDS = new Set(['שיר', 'וידאו', 'הורד-שיר', 'הורד-וידאו']);

const ENGAGE_MS = 3 * 60 * 1000; // חלון "ממשיכים לדבר איתו"
const engaged = new Map(); // `${jid}|${sender}` -> זמן הפנייה האחרונה
const engageKey = (jid, sender) => `${jid}|${sender}`;

/** מסיר שם בוט מתחילת הודעה ("בוט תכין לי...", "היי מולטי, ...") כדי שהניתוב יראה רק את הבקשה. */
export function stripBotName(t) {
  return String(t || '').replace(/^\s*(?:היי|הי|שלום|אהלן|הלו|יו|נו)?[\s,]*(?:מולטי(?:[\s-]?בוט)?|בוט|עוזר(?:ת)?)(?![\p{L}\p{N}])[\s,:!\-—]*/iu, '').trim();
}

/** מסיר את שם הבוט מהטקסט (כדי שהניתוב יראה רק את הבקשה). */
function stripName(t) {
  return t.replace(NAME_LEAD_RE, '').replace(NAME_RE, ' ').replace(/\s{2,}/g, ' ').trim();
}

const GATE_SYSTEM = [
  'אתה מחליט אם הודעה בקבוצת וואטסאפ מופנית לבוט העוזר "מולטי". החזר JSON בלבד: {"addressed":true|false}.',
  'addressed=true רק אם ברור שהכותב פונה אל הבוט / מבקש ממנו משהו, או שהוא ממשיך שיחה שהבוט ניהל איתו ברגע האחרון (המשתמש מסומן "ממשיך שיחה").',
  'addressed=false אם מדברים על הבוט בגוף שלישי ("הבוט הזה מעצבן"), מדברים בין בני אדם, או סתם משוחחים.',
  'במקרה של ספק — false.',
].join('\n');

async function aiAddressed(text, { thread, sender, continuing }) {
  try {
    const { text: out } = await chatAI(
      [
        thread ? `שיחה אחרונה בקבוצה:\n${thread}` : '',
        `${sender || 'משתמש'}${continuing ? ' (ממשיך שיחה עם הבוט)' : ''}: ${text}`,
      ].filter(Boolean).join('\n\n'),
      [],
      { system: GATE_SYSTEM, json: true, quality: 'fast', temperature: 0, maxTokens: 60, maxPrompt: 4000 },
    );
    const m = String(out || '').match(/\{[\s\S]*?\}/);
    return !!(m && JSON.parse(m[0]).addressed === true);
  } catch {
    return false;
  }
}

/**
 * ההחלטה לגבי הודעת טקסט בקבוצה מיועדת שלא תויגה ולא הייתה reply לבוט.
 * מחזיר null (לשתוק) או {text, auto} — הטקסט שימשיך בצנרת הרגילה.
 *  auto='download' = הורדה אוטומטית, auto='addressed' = פנו אליו.
 */
export async function assistantGate({ jid, sender, text, getThread }) {
  const t = String(text || '').trim();
  if (!t || t.length > 600) return null;
  const clean = t.replace(/[‎‏​‌‍﻿]/g, '');

  // 1) הורדות אוטומטיות — רק בקשות ברורות, לא סתם שיחה
  const yt = clean.match(YT_ONLY_RE);
  if (yt) return { text: `הורד-וידאו ${yt[1]}`, auto: 'download' };
  const norm = normalizeNaturalCommand(clean);
  if (norm !== clean && DOWNLOAD_CMDS.has((norm.split(/\s+/)[0] || '').toLowerCase())) {
    return { text: norm, auto: 'download' };
  }

  // 2) פנייה בשם / המשך שיחה — צריך שיהיו אותיות אמיתיות
  if (!/\p{L}/u.test(clean) || clean.length < 3) return null;
  const key = engageKey(jid, sender);
  const continuing = Date.now() - (engaged.get(key) || 0) < ENGAGE_MS;
  const called = NAME_RE.test(clean);
  if (!called && !continuing) return null;

  const strong = NAME_LEAD_RE.test(clean);
  const ok = strong || await aiAddressed(clean, { thread: getThread?.() || '', sender, continuing });
  if (!ok) return null;
  engaged.set(key, Date.now());
  const stripped = stripName(clean);
  return { text: stripped || clean, auto: 'addressed' };
}

/** פנייה מפורשת בקבוצה מיועדת (תיוג/reply) — מרעננת את חלון "ממשיכים לדבר". */
export function markEngaged(jid, sender) {
  engaged.set(engageKey(jid, sender), Date.now());
}

/* ================= 📊 טבלאות ================= */

const TABLE_SYSTEM = [
  'אתה בונה טבלה מבקשת המשתמש. החזר JSON בלבד:',
  '{"title":"כותרת קצרה","headers":["עמודה1","עמודה2"],"rows":[["תא","תא"]]}',
  'כללים: עברית (אלא אם הבקשה באנגלית). עד 6 עמודות ועד 25 שורות. תאים קצרים. כל שורה באותו אורך ככותרות.',
  'אם ביקשו לארגן/לסכם את השיחה בטבלה — השתמש בשיחה שמופיעה בהקשר. אל תמציא נתונים שלא קיימים בהקשר; בידע כללי — היה מדויק.',
].join('\n');

/** בקשה חופשית → {title, headers, rows}. זורק שגיאה אם אין תוצאה שמישה. */
export async function buildTable(request, context = '') {
  const { text } = await chatAI(
    [context ? `הקשר (שיחה אחרונה / הודעה מצוטטת):\n${context}` : '', `בקשה: ${request}`].filter(Boolean).join('\n\n'),
    [],
    { system: TABLE_SYSTEM, json: true, quality: 'smart', temperature: 0.2, maxTokens: 1800, maxPrompt: 8000 },
  );
  const m = String(text || '').match(/\{[\s\S]*\}/);
  if (!m) throw new Error('no-json');
  const j = JSON.parse(m[0]);
  const headers = (Array.isArray(j.headers) ? j.headers : []).slice(0, 6).map((x) => String(x ?? '').slice(0, 60));
  const n = headers.length;
  const rows = (Array.isArray(j.rows) ? j.rows : [])
    .slice(0, 25)
    .map((r) => (Array.isArray(r) ? r : [r]).slice(0, n).map((x) => String(x ?? '').slice(0, 120)))
    .map((r) => { while (r.length < n) r.push(''); return r; });
  if (!n || !rows.length) throw new Error('empty-table');
  return { title: String(j.title || '').slice(0, 80), headers, rows };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const FONT = "'Assistant','DejaVu Sans',Arial,sans-serif";
const FS = 24;
const charW = (c) => (/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(c) ? 30 : /\s/.test(c) ? 7 : /[0-9]/.test(c) ? 14 : 13.5);
const textW = (s) => [...s].reduce((a, c) => a + charW(c), 0);

function wrap(s, maxW) {
  const lines = [];
  let cur = '';
  for (const w of String(s).split(/\s+/)) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && textW(next) > maxW) { lines.push(cur); cur = w; } else cur = next;
  }
  if (cur) lines.push(cur);
  return (lines.length ? lines : ['']).slice(0, 3);
}

/** מצייר טבלה RTL כתמונת PNG (Buffer). sharp אופציונלי כמו בסטיקרים. */
export async function renderTablePng({ title, headers, rows }) {
  const sharp = (await import('sharp')).default;
  const PAD = 14, MAXCOL = 380, LH = 32;
  const all = [headers, ...rows];
  const colW = headers.map((_, c) =>
    Math.min(MAXCOL, Math.max(70, ...all.map((r) => textW(r[c] || '')))) + PAD * 2);
  const W = colW.reduce((a, b) => a + b, 0);
  const wrapped = all.map((r) => r.map((cell, c) => wrap(cell, colW[c] - PAD * 2)));
  const rowH = wrapped.map((r) => Math.max(...r.map((l) => l.length)) * LH + PAD);
  const titleH = title ? 64 : 12;
  const H = titleH + rowH.reduce((a, b) => a + b, 0) + 12;

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W + 24}" height="${H}" viewBox="-12 0 ${W + 24} ${H}">` +
    `<rect x="-12" width="${W + 24}" height="${H}" fill="#ffffff"/>`;
  if (title) {
    svg += `<text x="${W}" y="42" font-family="${FONT}" font-size="30" font-weight="bold" fill="#0b3d2e" text-anchor="end">${esc(title)}</text>`;
  }
  let y = titleH;
  all.forEach((r, ri) => {
    const h = rowH[ri];
    const fill = ri === 0 ? '#128c7e' : ri % 2 ? '#f1f8f6' : '#ffffff';
    svg += `<rect x="0" y="${y}" width="${W}" height="${h}" fill="${fill}" stroke="#cfe3de" stroke-width="1"/>`;
    let xr = W; // עמודה ראשונה בצד ימין
    r.forEach((_, c) => {
      wrapped[ri][c].forEach((line, li) => {
        svg += `<text x="${xr - PAD}" y="${y + 28 + li * LH}" font-family="${FONT}" font-size="${FS}"` +
          `${ri === 0 ? ' font-weight="bold"' : ''} fill="${ri === 0 ? '#ffffff' : '#1c1c1c'}" text-anchor="end">${esc(line)}</text>`;
      });
      xr -= colW[c];
      if (c < r.length - 1) svg += `<line x1="${xr}" y1="${y}" x2="${xr}" y2="${y + h}" stroke="#cfe3de" stroke-width="1"/>`;
    });
    y += h;
  });
  svg += '</svg>';
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** גיבוי טקסטואלי אם יצירת התמונה נכשלה. */
export function tableToText({ title, headers, rows }) {
  const lines = [title ? `📊 *${title}*` : '📊'];
  for (const r of rows) lines.push('• ' + r.map((cell, i) => (headers[i] ? `${headers[i]}: ${cell}` : cell)).join(' | '));
  return lines.join('\n').slice(0, 3500);
}
