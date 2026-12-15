/**
 * 🧠 חכם: זיכרון קבוצתי (עובדות שהקבוצה מלמדת את הבוט),
 * חידון AI לפי נושא, וסיכום שבועי של הקבוצה.
 */
import { gdata, save as saveStore, groupSubject } from './advanced.js';
import { chatAI } from './ai-chat.js';
import { W, coinsOf, addCoinsPublic } from './wallet.js';

/* ================= 📌 זיכרון קבוצתי ================= */

const cleanKey = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 40);

export function memoryOf(jid) {
  const gd = gdata(jid);
  if (!gd.memory || typeof gd.memory !== 'object') gd.memory = {};
  return gd.memory;
}

export function rememberFact(jid, raw, by = '', name = '') {
  const m = String(raw || '').match(/^(.{1,40}?)\s*(?:=|:|זה|הם|הוא|היא)\s+(.{1,300})$/s);
  if (!m) return { ok: false, error: 'כתוב: זכור <נושא> = <מה שצריך לזכור>' };
  const key = cleanKey(m[1]);
  const value = m[2].trim();
  if (!key || !value) return { ok: false, error: 'חסר נושא או תוכן' };
  const mem = memoryOf(jid);
  memoryOf(jid)[key] = { value, by, name: String(name || '').slice(0, 40), at: Date.now() };
  saveStore();
  return { ok: true, key, value };
}

export function recallFact(jid, key) {
  const mem = memoryOf(jid);
  const k = cleanKey(key);
  if (mem[k]) return mem[k];
  const hit = Object.keys(mem).find((x) => x.includes(k) || k.includes(x));
  return hit ? mem[hit] : null;
}

export function forgetFact(jid, key) {
  const mem = memoryOf(jid);
  const k = cleanKey(key);
  const hit = mem[k] ? k : Object.keys(mem).find((x) => x.includes(k) || k.includes(x));
  if (!hit) return false;
  delete mem[hit];
  saveStore();
  return true;
}

export function memoryText(jid) {
  const mem = memoryOf(jid);
  const keys = Object.keys(mem).sort((a, b) => mem[b].at - mem[a].at);
  if (!keys.length) return '📌 הזיכרון הקבוצתי ריק.\nכדי ללמד אותי משהו: זכור וויפי = 12345678';
  const lines = [`📌 *מה שאני זוכר על הקבוצה* (${keys.length})`];
  for (const k of keys.slice(0, 25)) {
    const it = mem[k];
    lines.push(`• *${k}* — ${String(it.value).slice(0, 120)}${it.name ? ` (${it.name})` : ''}`);
  }
  if (keys.length > 25) lines.push(`…ועוד ${keys.length - 25}`);
  return lines.join('\n');
}

/** בלוק הקשר לזיכרון — מוזרק לפרומפט של הבוט. */
export function memoryContext(jid, limit = 15) {
  const mem = memoryOf(jid);
  const keys = Object.keys(mem).sort((a, b) => mem[b].at - mem[a].at).slice(0, limit);
  if (!keys.length) return '';
  return ['עובדות שהקבוצה לימדה אותך (השתמש בהן אם רלוונטי):', ...keys.map((k) => `- ${k}: ${String(mem[k].value).slice(0, 160)}`)].join('\n');
}

/* ================= ❓ חידון AI ================= */

export function aiQuizOf(jid) {
  const gd = gdata(jid);
  return gd.aiQuiz || null;
}

export async function startAiQuiz(jid, topic = '') {
  const subject = String(topic || groupSubject(jid) || 'ידע כללי').slice(0, 60);
  const memBlock = memoryContext(jid, 6);
  const { text } = await chatAI(
    [
      `צור שאלת טריוויה אחת בעברית בנושא: ${subject}.`,
      'השאלה צריכה להיות מעניינת, עובדתית וברמת קושי בינונית.',
      'ארבע אפשרויות, רק אחת נכונה, וההסבר קצר (עד 120 תווים).',
      memBlock ? `אם רלוונטי, אפשר להתבסס גם על: ${memBlock.slice(0, 400)}` : '',
      'החזר JSON בלבד: {"q": "...", "options": ["...","...","...","..."], "answer": 0, "why": "..."}',
    ].filter(Boolean).join('\n'),
    [],
    { system: 'אתה כותב שאלות טריוויה בעברית. JSON בלבד.', json: true, quality: 'smart', maxTokens: 400, temperature: 0.6 },
  ).catch(() => ({ text: '' }));
  let data = null;
  try {
    data = JSON.parse(String(text || '').match(/\{[\s\S]*\}/)?.[0] || '');
  } catch {}
  const options = Array.isArray(data?.options) ? data.options.filter((o) => typeof o === 'string' && o.trim()).slice(0, 4) : [];
  const answer = Number(data?.answer);
  if (!data?.q || options.length < 3 || !(answer >= 0 && answer < options.length)) return { ok: false, error: 'לא הצלחתי להכין שאלה כרגע' };
  const gd = gdata(jid);
  gd.aiQuiz = { q: String(data.q).slice(0, 300), options, answer, why: String(data.why || '').slice(0, 200), at: Date.now(), answered: false };
  saveStore();
  return {
    ok: true,
    text: [
      `❓ *חידון: ${subject}*`,
      '',
      gd.aiQuiz.q,
      '',
      ...options.map((o, i) => `${i + 1}. ${o}`),
      '',
      'כתבו 1-4. הראשון שצודק מקבל 40 🪙',
    ].join('\n'),
  };
}

export function answerAiQuiz(jid, user, name, n) {
  const gd = gdata(jid);
  const q = gd.aiQuiz;
  if (!q || q.answered) return null;
  if (Date.now() - q.at > 15 * 60 * 1000) {
    gd.aiQuiz = null;
    saveStore();
    return null;
  }
  const pick = Number(n) - 1;
  if (!(pick >= 0 && pick < q.options.length)) return { result: 'invalid' };
  if (pick !== q.answer) {
    return { result: 'wrong', text: `❌ לא נכון, ${name || 'חבר'}. נסו שוב (1-4).` };
  }
  q.answered = true;
  q.winner = user;
  saveStore();
  const w = W(user, name);
  addCoinsPublic(w, 40);
  return {
    result: 'win',
    text: [`✅ *נכון!* ${name || 'חבר'} ענה ראשון וקיבל 40 🪙`, q.why ? `💡 ${q.why}` : '', `יתרה: ${Number(coinsOf(user)).toLocaleString('he-IL')} 🪙`].filter(Boolean).join('\n'),
  };
}

/* ================= 🧮 עזרים מהירים ================= */

/** חשבון בטוח — רק מספרים ופעולות. */
export function calcExpr(raw) {
  const expr = String(raw || '')
    .replace(/[×xX]/g, '*')
    .replace(/[÷:]/g, '/')
    .replace(/[,]/g, '')
    .replace(/\^/g, '**')
    .trim();
  if (!expr || !/^[\d\s+\-*/().%*]+$/.test(expr)) return null;
  if (expr.length > 60) return null;
  try {
    const val = Function(`"use strict";return (${expr})`)();
    if (typeof val !== 'number' || !Number.isFinite(val)) return null;
    const rounded = Math.round(val * 1e6) / 1e6;
    return { expr, value: rounded };
  } catch {
    return null;
  }
}

const dateFrom = (raw, defYear = new Date().getFullYear()) => {
  const m = String(raw || '').trim().match(/^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?$/);
  if (!m) return null;
  let [, d, mo, y] = m;
  let year = y ? Number(y) : defYear;
  if (year < 100) year += 2000;
  const dt = new Date(year, Number(mo) - 1, Number(d));
  return Number.isNaN(dt.getTime()) ? null : dt;
};

/** גיל לפי תאריך לידה (DD.MM.YYYY) או טווח ימים. */
export function ageInfo(raw) {
  const b = dateFrom(raw);
  if (!b) return null;
  const now = new Date();
  if (b > now) return null;
  let years = now.getFullYear() - b.getFullYear();
  let months = now.getMonth() - b.getMonth();
  let days = now.getDate() - b.getDate();
  if (days < 0) {
    months -= 1;
    days += new Date(now.getFullYear(), now.getMonth(), 0).getDate();
  }
  if (months < 0) { years -= 1; months += 12; }
  const totalDays = Math.floor((now - b) / 86400000);
  const next = new Date(now.getFullYear(), b.getMonth(), b.getDate());
  if (next < new Date(now.getFullYear(), now.getMonth(), now.getDate())) next.setFullYear(now.getFullYear() + 1);
  const until = Math.ceil((next - now) / 86400000);
  return { years, months, days, totalDays, until };
}

/** ימים עד תאריך (DD.MM או DD.MM.YYYY). */
export function daysUntil(raw) {
  let d = dateFrom(raw);
  if (!d) return null;
  const today = new Date();
  if (d < new Date(today.getFullYear(), today.getMonth(), today.getDate())) {
    d = new Date(today.getFullYear() + 1, d.getMonth(), d.getDate());
  }
  const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) -
    new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
  return { date: d, diff };
}

/** תקציר מוויקיפדיה (עברית, ואם אין — אנגלית). */
export async function wikiSummary(topic) {
  const q = String(topic || '').trim();
  if (!q) return null;
  const tryLang = async (lang) => {
    const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(q.replace(/\s+/g, '_'))}`;
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), 9000);
    try {
      const r = await fetch(url, { signal: ctl.signal, headers: { 'user-agent': 'multi-bot/1.0' } });
      if (!r.ok) return null;
      const j = await r.json();
      if (!j?.extract) return null;
      return { title: j.title, extract: j.extract, url: j.content_urls?.desktop?.page || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(q)}`, lang };
    } catch {
      return null;
    } finally {
      clearTimeout(to);
    }
  };
  return (await tryLang('he')) || (await tryLang('en'));
}

/* ================= 📊 טבלה מטקסט מודבק ================= */

/** מזהה טבלה מתוך טקסט מודבק (טאב / | / ; / פסיק / רווחים כפולים). */
export function parseDelimitedTable(raw) {
  const lines = String(raw || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return null;
  const splitRow = (l) => {
    if (l.includes('\t')) return l.split('\t');
    if (l.includes('|')) {
      const parts = l.split('|').map((x) => x.trim());
      if (parts[0] === '') parts.shift();
      if (parts[parts.length - 1] === '') parts.pop();
      return parts;
    }
    if (l.includes(';')) return l.split(';');
    if (l.includes(',')) return l.split(',');
    if (/\s{2,}/.test(l)) return l.split(/\s{2,}/);
    return [l];
  };
  const raw2 = lines.map(splitRow).filter((r) => !r.every((c) => /^[-=+:]+$/.test(c.trim())));
  if (raw2.length < 2) return null;
  const width = Math.max(...raw2.map((r) => r.length));
  if (width < 2) return null;
  const full = raw2.filter((r) => r.length === width).length;
  if (full < Math.max(2, Math.ceil(raw2.length * 0.6))) return null;
  const norm = raw2.map((r) => [...r, ...Array(width - r.length).fill('')].slice(0, width).map((c) => String(c).trim()));
  return { title: '', headers: norm[0], rows: norm.slice(1) };
}

/* ================= 📊 סיכום שבועי ================= */

export function weeklySummary(jid, userGains = () => [], prefix = '!') {
  const gd = gdata(jid);
  const names = gd.names || {};
  const people = userGains(jid).slice(0, 5);
  const totalPoints = Object.values(gd.points || {}).reduce((a, p) => a + Number(p || 0), 0);
  const members = Object.keys(gd.points || {}).length;
  const lines = [`📊 *סיכום השבוע — ${groupSubject(jid) || 'הקבוצה'}*`, '', `👥 ${members} חברים פעילים · ${totalPoints.toLocaleString('he-IL')} נקודות פעילות סה״כ`];
  if (people.length) {
    lines.push('', '*הפעילים השבוע:*');
    people.forEach((p, i) => {
      lines.push(`${['🥇', '🥈', '🥉', '4.', '5.'][i]} ${names[p.u] || String(p.u).split('@')[0]} — ${p.gained} נק׳`);
    });
  } else {
    lines.push('', 'עוד אין פעילות השבוע — זה הזמן לפתוח.');
  }
  const mem = Object.keys(memoryOf(jid)).length;
  if (mem) lines.push('', `📌 ${mem} עובדות בזיכרון הקבוצתי (${prefix}זיכרון)`);
  lines.push('', `טורניר בין קבוצות: ${prefix}טורניר`);
  return lines.join('\n');
}
