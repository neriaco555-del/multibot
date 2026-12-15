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
