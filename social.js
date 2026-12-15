/**
 * 🎲 חברתי: חידון "מי אמר את זה" ולוח אירועים עם הרשמה.
 */
import { gdata, save as saveStore, recentChat } from './advanced.js';
import { xpGain, W } from './wallet.js';

const QUOTE_TTL = 3 * 60 * 1000;
const digitsOf = (id) => String(id || '').split('@')[0].split(':')[0].replace(/\D/g, '');

/* ================= 🎤 מי אמר את זה ================= */

export function quizActive(jid) {
  const q = gdata(jid).quoteQuiz;
  return !!q && Date.now() < q.until;
}

/** מתחיל חידון מתוך הודעות אמיתיות של הקבוצה */
export function startQuoteQuiz(jid) {
  const gd = gdata(jid);
  const msgs = recentChat(jid, 120)
    .filter((m) => m && m.text && m.text.length >= 12 && m.text.length <= 140 && m.sender && !m.text.startsWith('!') && m.name);
  if (msgs.length < 6) return { ok: false, error: 'צריך עוד קצת שיחה בקבוצה בשביל החידון.' };

  const pick = msgs[Math.floor(Math.random() * msgs.length)];
  const others = [...new Set(msgs.filter((m) => m.sender !== pick.sender && m.name).map((m) => m.sender))];
  if (others.length < 3) return { ok: false, error: 'צריך לפחות 4 אנשים שכתבו בקבוצה.' };

  const wrong = others.sort(() => Math.random() - 0.5).slice(0, 3);
  const options = [pick.sender, ...wrong].sort(() => Math.random() - 0.5);
  const correctIdx = options.findIndex((id) => id === pick.sender);

  gd.quoteQuiz = {
    text: pick.text,
    answerId: pick.sender,
    answerName: pick.name,
    options: options.map((id) => ({ id, name: gd.names?.[id] || String(id).split('@')[0] })),
    correctIdx,
    until: Date.now() + QUOTE_TTL,
    answered: [],
  };
  saveStore();

  const lines = [
    '🎤 *מי אמר את זה?*',
    '',
    `"${pick.text}"`,
    '',
    ...gd.quoteQuiz.options.map((o, i) => `${i + 1}. ${o.name}`),
    '',
    'ענו במספר (1-4) — 3 דקות.',
  ];
  return { ok: true, text: lines.join('\n') };
}

/** תשובה בחידון. מחזיר {result, text} */
export function quizAnswer(jid, sender, choice) {
  const gd = gdata(jid);
  const q = gd.quoteQuiz;
  if (!q) return null;
  if (Date.now() > q.until) {
    gd.quoteQuiz = null;
    saveStore();
    return { result: 'timeout', text: `⏱️ נגמר הזמן. זו היתה *${q.answerName}*` };
  }
  const idx = Number(choice) - 1;
  if (!(idx >= 0 && idx < q.options.length)) return null;
  if (idx === q.correctIdx) {
    gd.quoteQuiz = null;
    saveStore();
    xpGain(jid, sender, '', 8);
    return { result: 'win', text: `🎯 בדיוק! זו היתה *${q.answerName}* (+8 XP)` };
  }
  if (!q.answered.includes(sender)) {
    q.answered.push(sender);
    saveStore();
  }
  return { result: 'wrong', text: `❌ לא, זו לא ${q.options[idx].name}. נסו שוב.` };
}

/* ================= 🎪 לוח אירועים ================= */

function eventsOf(jid) {
  const gd = gdata(jid);
  if (!Array.isArray(gd.groupEvents)) gd.groupEvents = [];
  return gd.groupEvents;
}

function parseWhen(s) {
  const t = String(s || '').trim();
  let m = t.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?:\s+(\d{1,2}):(\d{2}))?/);
  if (m) {
    const now = new Date();
    const day = +m[1];
    const month = +m[2];
    const year = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : now.getFullYear();
    const hh = m[4] ? +m[4] : 20;
    const mm = m[5] ? +m[5] : 0;
    const d = new Date(year, month - 1, day, hh, mm);
    if (Number.isNaN(d.getTime())) return null;
    if (d.getTime() < now.getTime() - 3600 * 1000 && !m[3]) d.setFullYear(year + 1);
    return { at: d.getTime(), rest: t.slice(m[0].length).trim() };
  }
  m = t.match(/^(היום|מחר|מחרתיים)(?:\s+(\d{1,2}):(\d{2}))?/);
  if (m) {
    const add = m[1] === 'היום' ? 0 : m[1] === 'מחר' ? 1 : 2;
    const d = new Date();
    d.setDate(d.getDate() + add);
    d.setHours(m[2] ? +m[2] : 20, m[3] ? +m[3] : 0, 0, 0);
    return { at: d.getTime(), rest: t.slice(m[0].length).trim() };
  }
  return null;
}

const fmtWhen = (ts) => new Date(ts).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function addGroupEvent(jid, input, by) {
  const parsed = parseWhen(input);
  if (!parsed || !parsed.rest || parsed.rest.length < 2) {
    return { ok: false, error: 'שימוש: אירוע 25/12 20:00 מסיבת סוף שנה (או "מחר 20:00 ...")' };
  }
  const evs = eventsOf(jid);
  const id = (evs.reduce((m, e) => Math.max(m, e.id), 0) || 0) + 1;
  evs.push({ id, at: parsed.at, text: parsed.rest.slice(0, 120), by, rsvp: {} });
  saveStore();
  return { ok: true, id, at: parsed.at, text: parsed.rest };
}

function upcoming(jid) {
  return eventsOf(jid).filter((e) => e.at > Date.now() - 3600 * 1000).sort((a, b) => a.at - b.at);
}

export function rsvpEvent(jid, user, name, on = true) {
  const list = upcoming(jid);
  if (!list.length) return { ok: false, error: 'אין אירועים קרובים.' };
  const ev = list[0];
  if (on) ev.rsvp[digitsOf(user)] = (name || '').slice(0, 30) || 'אנונימי';
  else delete ev.rsvp[digitsOf(user)];
  saveStore();
  const count = Object.keys(ev.rsvp).length;
  return { ok: true, on, event: ev, count };
}

export function eventsText(jid) {
  const list = upcoming(jid).slice(0, 5);
  if (!list.length) return { text: `🎪 אין אירועים קרובים. להוספה: ${'!'}אירוע מחר 20:00 מסיבה` };
  const lines = ['🎪 *אירועים קרובים*', ''];
  for (const ev of list) {
    const n = Object.keys(ev.rsvp).length;
    lines.push(`• *${ev.text}* — ${fmtWhen(ev.at)}${n ? ` · ${n} נרשמו` : ''}`);
  }
  lines.push('', 'להרשמה לאירוע הקרוב: !נרשם · לביטול: !בטל-הרשמה');
  return { text: lines.join('\n') };
}

export function whoComing(jid) {
  const list = upcoming(jid);
  if (!list.length) return { text: 'אין אירועים קרובים.' };
  const ev = list[0];
  const names = Object.values(ev.rsvp);
  return {
    text: [
      `🎪 *${ev.text}* — ${fmtWhen(ev.at)}`,
      names.length ? `נרשמו (${names.length}):\n${names.map((n) => `• ${n}`).join('\n')}` : 'עוד אין נרשמים.',
    ].join('\n'),
  };
}

/* ================= 🔗 קישורים שמורים ================= */

const URL_RE = /https?:\/\/[^\s<>"']+/i;

export function extractUrl(text) {
  const m = String(text || '').match(URL_RE);
  return m ? m[0].replace(/[).,]+$/, '') : null;
}

function linksOf(jid) {
  const gd = gdata(jid);
  if (!Array.isArray(gd.links)) gd.links = [];
  return gd.links;
}

/** שומר קישור עם כותרת (נסיון תצוגה מקדימה, ואם אין — הדומיין). */
export async function saveLink(jid, url, by = '', name = '') {
  const u = String(url || '').trim();
  if (!/^https?:\/\//i.test(u)) return { ok: false, error: 'זה לא נראה כמו קישור' };
  const list = linksOf(jid);
  if (list.some((l) => l.url === u)) return { ok: false, error: 'הקישור הזה כבר שמור' };
  let title = '';
  try {
    const { getLinkPreview } = await import('link-preview-js');
    const p = await getLinkPreview(u, { timeout: 6000, headers: { 'user-agent': 'Mozilla/5.0 multi-bot' } });
    title = String(p?.title || p?.siteName || '').slice(0, 90);
  } catch {}
  if (!title) {
    try { title = new URL(u).hostname.replace(/^www\./, ''); } catch { title = 'קישור'; }
  }
  list.push({ url: u, title, by, name: String(name || '').slice(0, 40), at: Date.now() });
  if (list.length > 100) list.splice(0, list.length - 100);
  saveStore();
  return { ok: true, title, count: list.length };
}

export function linksText(jid, limit = 10) {
  const list = linksOf(jid).slice(-limit).reverse();
  if (!list.length) return '🔗 אין קישורים שמורים. כתבו: שמור-קישור <כתובת>';
  return [
    `🔗 *קישורים שמורים* (${linksOf(jid).length})`,
    '',
    ...list.map((l, i) => `${i + 1}. ${l.title}\n${l.url}${l.name ? ` — ${l.name}` : ''}`),
  ].join('\n');
}

export function deleteLink(jid, n) {
  const list = linksOf(jid);
  const idx = list.length - Number(n);
  if (!(idx >= 0 && idx < list.length)) return null;
  const [rem] = list.splice(idx, 1);
  saveStore();
  return rem;
}
