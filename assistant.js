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
import { gdata, recentChat } from './advanced.js';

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
  'הוסף שדה "fromContext": true אם כל הנתונים באו מההקשר שניתן (שיחה/תמונה/הודעה), false אם מהידע הכללי שלך.',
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
  return { title: String(j.title || '').slice(0, 80), headers, rows, fromContext: j.fromContext === true };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const FONT = "'Assistant','DejaVu Sans',Arial,sans-serif";
const FS = 24;
const charW = (c) => (/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(c) ? 30 : /\s/.test(c) ? 7 : /[0-9]/.test(c) ? 14 : 13.5);
const textW = (s) => [...s].reduce((a, c) => a + charW(c), 0);

function cutTo(s, maxW) {
  let out = '';
  for (const ch of String(s)) {
    if (textW(out + ch) > maxW) return out ? `${out}…` : ch;
    out += ch;
  }
  return out;
}

function wrap(s, maxW) {
  const lines = [];
  let cur = '';
  for (const w of String(s).split(/\s+/)) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && textW(next) > maxW) { lines.push(cur); cur = w; } else cur = next;
  }
  if (cur) lines.push(cur);
  const fixed = [];
  for (const l of lines) {
    if (textW(l) <= maxW) { fixed.push(l); continue; }
    let rest = l;
    while (rest && fixed.length < 3) {
      const part = cutTo(rest, maxW);
      fixed.push(part);
      rest = part.endsWith('…') ? '' : rest.slice(part.length);
    }
  }
  return (fixed.length ? fixed : ['']).slice(0, 3);
}

/** מצייר טבלה RTL כתמונת PNG (Buffer). sharp אופציונלי כמו בסטיקרים. */
const COIN_RE = /[🪙💰]/u;

export async function renderTablePng({ title, headers, rows }) {
  const sharp = (await import('sharp')).default;
  const PAD = 26;
  const MAXCOL = 460;
  const LH = 34;
  const ROWH = 64;
  const FONT = "'Noto Sans Hebrew','DejaVu Sans',Arial,sans-serif";
  const FS = 27;
  const all = [headers, ...rows];
  const cols = headers.length;
  const coinCols = new Set();
  for (let c = 0; c < cols; c++) {
    const vals = all.map((r) => String(r[c] ?? '')).filter((v) => v.trim());
    if (vals.length && vals.filter((v) => COIN_RE.test(v)).length >= vals.length / 2) coinCols.add(c);
  }
  const shown = (cell, c) => String(cell ?? '').replace(COIN_RE, '').trim();
  const colW = headers.map((_, c) =>
    Math.min(MAXCOL, Math.max(96, Math.ceil(Math.max(...all.map((r) => textW(shown(r[c], c)))) * 1.15))) +
    PAD * 2 + (coinCols.has(c) ? 36 : 0));
  const W = colW.reduce((a, b) => a + b, 0) + 44;
  const wrapped = all.map((r) => r.map((cell, c) => wrap(shown(cell, c), colW[c] - PAD * 2 - (coinCols.has(c) ? 36 : 0))));
  const rowH = wrapped.map((r) => Math.max(ROWH, Math.max(...r.map((l) => l.length)) * LH + 30));
  const titleH = title ? 78 : 0;
  const H = titleH + rowH.reduce((a, b) => a + b, 0) + 8;

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
  svg += `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="18" ry="18" fill="#ffffff" stroke="#bdbdbd" stroke-width="2.5"/>`;
  if (title) {
    svg += `<text x="${W / 2}" y="50" font-family="${FONT}" font-size="31" font-weight="bold" fill="#111111" text-anchor="middle">${esc(title)}</text>`;
  }
  const coin = (x, y) =>
    `<g><circle cx="${x + 11}" cy="${y}" r="11" fill="#f5c542" stroke="#c99a17" stroke-width="2"/>` +
    `<text x="${x + 11}" y="${y + 6}" font-family="${FONT}" font-size="15" font-weight="bold" fill="#8a6400" text-anchor="middle">₪</text></g>`;
  const rightEdge = W - 22 - PAD / 2;
  let y = titleH;
  all.forEach((r, ri) => {
    const h = rowH[ri];
    const header = ri === 0;
    if (!header) svg += `<line x1="18" y1="${y}" x2="${W - 18}" y2="${y}" stroke="#d0d0d0" stroke-width="1.6"/>`;
    let xr = rightEdge;
    for (let c = 0; c < cols; c++) {
      const cellW = colW[c];
      const raw = shown(r[c], c);
      const numeric = /^[\d.,%+\-\s]+$/.test(raw);
      const hasCoin = coinCols.has(c);
      const alignEnd = hasCoin ? !numeric : true;
      const innerShift = hasCoin ? 34 : 0;
      const x = alignEnd ? xr - innerShift : xr - cellW + PAD / 2 + innerShift;
      wrapped[ri][c].forEach((line, li) => {
        svg += `<text x="${x}" y="${y + 44 + li * LH}" font-family="${FONT}" font-size="${FS}"` +
          `${header ? ' font-weight="bold"' : ''} fill="#111111" text-anchor="${alignEnd ? 'end' : 'start'}">${esc(line)}</text>`;
      });
      if (hasCoin && !header) {
        const cx = numeric ? xr - cellW + PAD / 2 : xr - PAD / 2;
        svg += coin(cx, y + 36);
      }
      xr -= cellW;
    }
    if (header) svg += `<line x1="18" y1="${y + h}" x2="${W - 18}" y2="${y + h}" stroke="#b5b5b5" stroke-width="2.4"/>`;
    y += h;
    if (ri === all.length - 1) svg += `<line x1="18" y1="${y}" x2="${W - 18}" y2="${y}" stroke="#b5b5b5" stroke-width="2.4"/>`;
  });
  // קווי הפרדה אנכיים בין כל העמודות — מלמעלה למטה
  const tableBottom = y;
  let bx = rightEdge;
  for (let c = 0; c < cols - 1; c++) {
    bx -= colW[c];
    svg += `<line x1="${bx}" y1="${titleH + 8}" x2="${bx}" y2="${tableBottom - 8}" stroke="#d0d0d0" stroke-width="1.6"/>`;
  }
  svg += '</svg>';
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** גיבוי טקסטואלי אם יצירת התמונה נכשלה. */
export function tableToText({ title, headers, rows }) {
  const lines = [title ? `📊 *${title}*` : '📊'];
  for (const r of rows) lines.push('• ' + r.map((cell, i) => (headers[i] ? `${headers[i]}: ${cell}` : cell)).join(' | '));
  return lines.join('\n').slice(0, 3500);
}


/* ================= 🚦 הגבלת קצב לכל משתמש ================= */

const RL_MAX = 8, RL_WINDOW = 60 * 1000;
const rl = new Map(); // `${jid}|${sender}` -> {ts:[], warned:bool}

/** {ok} או {ok:false, warn} — warn=true רק בפעם הראשונה בחלון (כדי לא להציף בהודעות). */
export function rateCheck(jid, sender) {
  const k = `${jid}|${sender}`;
  const now = Date.now();
  const e = rl.get(k) || { ts: [], warned: false };
  e.ts = e.ts.filter((t) => now - t < RL_WINDOW);
  if (e.ts.length >= RL_MAX) {
    const warn = !e.warned;
    e.warned = true;
    rl.set(k, e);
    return { ok: false, warn };
  }
  e.ts.push(now);
  e.warned = false;
  rl.set(k, e);
  return { ok: true };
}

/* ================= 🧠 זיכרון קבוצתי ================= */

const MEM_FILE = new URL('./assistant-memory.json', import.meta.url);
let mem = { facts: {}, recapDay: {} };
try { mem = { ...mem, ...JSON.parse(fs.readFileSync(MEM_FILE, 'utf-8')) }; } catch {}
const saveMem = () => { try { fs.writeFileSync(MEM_FILE, JSON.stringify(mem)); } catch {} };

export const memList = (jid) => mem.facts[jid] || [];

export function memAdd(jid, text, by = '') {
  const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!t) return { ok: false, reason: 'empty' };
  const arr = (mem.facts[jid] = mem.facts[jid] || []);
  if (arr.some((f) => f.t === t)) return { ok: false, reason: 'dup' };
  if (arr.length >= 30) return { ok: false, reason: 'full' };
  arr.push({ t, by: String(by).slice(0, 40), at: Date.now() });
  saveMem();
  return { ok: true, n: arr.length };
}

/** arg: מספר / "הכל" / קטע טקסט. מחזיר כמה נמחקו. */
export function memDel(jid, arg) {
  const arr = mem.facts[jid] || [];
  const a = String(arg || '').trim();
  let kept;
  if (/^(הכל|everything|all)$/i.test(a)) kept = [];
  else if (/^\d{1,2}$/.test(a)) kept = arr.filter((_, i) => i !== Number(a) - 1);
  else kept = arr.filter((f) => !f.t.includes(a));
  const n = arr.length - kept.length;
  if (n) { mem.facts[jid] = kept; saveMem(); }
  return n;
}

/* ================= 🤝 הקשר לעוזר (זיכרון + ענווה) ================= */

/** טקסט להוספה ל-system של הצ'אט בקבוצת עוזר ('' בקבוצה רגילה). */
export function assistantContext(jid) {
  if (!isAssistantGroup(jid)) return '';
  const facts = memList(jid).map((f) => `• ${f.t}`).join('\n');
  return [
    'אתה העוזר החכם של הקבוצה הזו: חם, אדיב, קצר ושימושי. אם אינך בטוח בעובדה, תאריך, מספר או מחיר — אמור זאת בפשטות ("לפי מה שאני יודע… כדאי לוודא") ואל תמציא.',
    facts ? `עובדות שחברי הקבוצה ביקשו שתזכור (השתמש בהן כשרלוונטי):\n${facts}` : '',
  ].filter(Boolean).join('\n\n');
}

/* ================= 🙋 תפריט ידידותי ================= */

export function assistantMenu() {
  return [
    '👋 *אני העוזר של הקבוצה!* אפשר לדבר איתי בלי `!` — פשוט כתבו "מולטי, ..." או הגיבו להודעה שלי:',
    '',
    '🎵 קישור יוטיוב או "תשמיע/תוריד …" — אוריד לבד',
    '📊 "תכין טבלה של …" · 🔍 "תחפש בגוגל …"',
    '📝 "מה קרה בקבוצה?" — סיכום שיחה',
    '🧠 "תזכור ש…" / "מה אתה זוכר?"',
    '⏰ "תזכיר לכולם מחר ב-9 על …"',
    '🔔 "תעדכן אותי כשהדולר יורד מתחת ל-3.5"',
    '📷 תמונה + "מה כתוב פה?" / "תהפוך לטבלה"',
    '🎙️ הקלטה ארוכה — אתמלל ואסכם',
    '',
    'כתבו `!עזרה` לרשימה המלאה 📋',
  ].join('\n');
}

/** האם הטקסט קורא לבוט בשם (לזיהוי פנייה בתמונה עם כיתוב). */
export const callsBot = (t) => NAME_RE.test(String(t || ''));

/* ================= 📝 סיכום שיחה ================= */

/** מסכם הודעות אחרונות של הקבוצה. מחזיר null אם אין מספיק. */
export async function recapChat(jid, { hours = 12, min = 4, title = '📝 *מה קרה בקבוצה*' } = {}) {
  const gd = gdata(jid);
  const logs = recentChat(jid, 200).filter((l) => l.text && Date.now() - (l.time || 0) < hours * 3600000);
  if (logs.length < min) return null;
  const transcript = logs.slice(-80)
    .map((l) => `${(gd.names[l.sender] || l.name || 'חבר').split(' ')[0]}: ${l.text}`).join('\n').slice(0, 5000);
  const { text } = await chatAI(
    `אלה הודעות מקבוצת וואטסאפ. סכם בעברית בנקודות קצרות: נושאים עיקריים, החלטות, שאלות פתוחות ומשימות (עם שם מי שהתחייב). עד 8 שורות, בלי הקדמות.\n\n${transcript}`,
    [],
    { system: 'אתה מסכם שיחות קבוצתיות בעברית: מדויק, תמציתי, ידידותי, בלי להמציא.', quality: 'smart', maxTokens: 700 },
  );
  const out = String(text || '').trim();
  if (!out) throw new Error('empty-recap');
  return `${title}\n\n${out.replace(/\*\*(.+?)\*\*/gs, '*$1*')}`;
}

/** סיכום קצר להקלטה ארוכה (מחזיר '' אם התמלול קצר). */
export async function summarizeVoice(transcript) {
  const t = String(transcript || '').trim();
  if (t.length < 350) return '';
  try {
    const { text } = await chatAI(`סכם את ההקלטה הבאה ב-2-3 שורות בעברית, בלי הקדמות:\n${t.slice(0, 4000)}`, [], { quality: 'fast', maxTokens: 250 });
    return String(text || '').trim();
  } catch { return ''; }
}

/* ================= 🔔 התראות מחיר ================= */

const AL_FILE = new URL('./assistant-alerts.json', import.meta.url);
let alerts = [];
try { alerts = JSON.parse(fs.readFileSync(AL_FILE, 'utf-8')); } catch {}
const saveAlerts = () => { try { fs.writeFileSync(AL_FILE, JSON.stringify(alerts)); } catch {} };

const ASSETS = {
  'דולר': { id: 'USD', unit: '₪' }, 'יורו': { id: 'EUR', unit: '₪' }, 'ביטקוין': { id: 'BTC', unit: '$' },
};

/** "דולר מתחת 3.5" / "ביטקוין מעל 100 אלף" → {asset, op, value} או null. */
export function parseAlertArgs(arg) {
  const m = String(arg || '').trim().match(/^(דולר|יורו|ביטקוין)\s+(מתחת|מעל)\s*(?:ל)?\s*([\d][\d.,]*)\s*(אלף|k)?$/i);
  if (!m) return null;
  let v = Number(m[3].replace(/,/g, ''));
  if (!Number.isFinite(v) || v <= 0) return null;
  if (m[4]) v *= 1000;
  return { asset: m[1], op: m[2], value: v };
}

export function alertAdd(jid, sender, name, a) {
  const mine = alerts.filter((x) => x.jid === jid && x.sender === sender);
  if (mine.length >= 5) return { ok: false, reason: 'full' };
  alerts.push({ id: Date.now() + Math.floor(Math.random() * 1000), jid, sender, name: String(name || '').slice(0, 40), ...a, at: Date.now() });
  saveAlerts();
  return { ok: true };
}
export const alertList = (jid, sender) => alerts.filter((x) => x.jid === jid && x.sender === sender);
export function alertDel(jid, sender, n) {
  const mine = alertList(jid, sender);
  const t = n === 'הכל' ? mine : mine.filter((_, i) => i === Number(n) - 1);
  if (!t.length) return 0;
  const ids = new Set(t.map((x) => x.id));
  alerts = alerts.filter((x) => !ids.has(x.id));
  saveAlerts();
  return t.length;
}
export const fmtAlert = (a) => `${a.asset} ${a.op} ${a.value.toLocaleString('he-IL')}${ASSETS[a.asset].unit}`;

async function getJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(timer); }
}

async function fetchPrices(needed) {
  const p = {};
  if (needed.has('USD') || needed.has('EUR')) {
    const j = await getJson('https://open.er-api.com/v6/latest/USD');
    const r = j.rates || {};
    if (r.ILS) { p.USD = r.ILS; if (r.EUR) p.EUR = r.ILS / r.EUR; }
  }
  if (needed.has('BTC')) {
    const j = await getJson('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd');
    if (j?.bitcoin?.usd) p.BTC = j.bitcoin.usd;
  }
  return p;
}

let alertsBusy = false;
async function checkAlerts(sock) {
  if (alertsBusy || !alerts.length) return;
  alertsBusy = true;
  try {
    const prices = await fetchPrices(new Set(alerts.map((a) => ASSETS[a.asset]?.id).filter(Boolean)));
    const fired = [];
    for (const a of alerts) {
      const cur = prices[ASSETS[a.asset]?.id];
      if (cur == null) continue;
      if ((a.op === 'מתחת' && cur < a.value) || (a.op === 'מעל' && cur > a.value)) fired.push({ a, cur });
    }
    for (const { a, cur } of fired) {
      try {
        const num = String(a.sender).split('@')[0];
        await sock.sendMessage(a.jid, {
          text: `🔔 @${num} ההתראה שביקשת קרתה!\n${a.asset} כרגע ${Number(cur).toFixed(a.asset === 'ביטקוין' ? 0 : 3)}${ASSETS[a.asset].unit} (${fmtAlert(a)})`,
          mentions: [a.sender],
        });
        alerts = alerts.filter((x) => x.id !== a.id);
      } catch (e) { console.warn('alert send fail:', String(e?.message || '').slice(0, 80)); }
    }
    if (fired.length) saveAlerts();
  } catch (e) {
    console.warn('alerts check fail:', String(e?.message || '').slice(0, 80));
  } finally { alertsBusy = false; }
}

/* ================= ⏱️ משימות רקע ================= */

const jlm = (d = new Date()) => {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24, minute: Number(p.minute) };
};

let jobsOn = false;
/** מפעיל (פעם אחת): בדיקת התראות כל 5 דקות + סיכום יומי ב-22:00 בקבוצות עוזר. */
export function startAssistantJobs(getSock) {
  if (jobsOn) return;
  jobsOn = true;
  setInterval(() => { const s = getSock(); if (s) checkAlerts(s).catch(() => {}); }, 5 * 60 * 1000).unref?.();
  setInterval(async () => {
    const sock = getSock();
    if (!sock) return;
    const t = jlm();
    if (t.hour !== 22 || t.minute > 10) return;
    for (const jid of listAssistantGroups()) {
      if (mem.recapDay[jid] === t.day) continue;
      mem.recapDay[jid] = t.day; saveMem();
      try {
        const out = await recapChat(jid, { hours: 20, min: 15, title: '🌙 *סיכום היום בקבוצה*' });
        if (out) await sock.sendMessage(jid, { text: out });
      } catch (e) { console.warn('daily recap fail:', String(e?.message || '').slice(0, 80)); }
    }
  }, 60 * 1000).unref?.();
}
