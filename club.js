/**
 * 🧩 כלי קהילה: סדר יום קבוצתי, קופסת הצעות עם הצבעות, וזיהוי חברים לא פעילים.
 */
import { gdata, save as saveStore } from './advanced.js';

const dayMs = 86400000;

function agendaOf(jid) {
  const gd = gdata(jid);
  if (!Array.isArray(gd.agenda)) gd.agenda = [];
  return gd.agenda;
}

export function agendaAdd(jid, text, by = '', name = '') {
  const t = String(text || '').trim().slice(0, 140);
  if (t.length < 2) return { ok: false, error: 'כתבו מה להוסיף לסדר היום' };
  const list = agendaOf(jid);
  if (list.length >= 30) return { ok: false, error: 'סדר היום מלא (30 פריטים) — סגרו כמה קודם' };
  list.push({ t, by, name: String(name || '').slice(0, 40), at: Date.now(), done: false });
  saveStore();
  return { ok: true, n: list.length };
}

export function agendaText(jid) {
  const list = agendaOf(jid);
  if (!list.length) return '🗒️ סדר היום ריק.\nלהוספה: סדר-יום הוסף לסגור תשלום על הגמרא';
  const open = list.filter((i) => !i.done);
  const done = list.filter((i) => i.done);
  const lines = [`🗒️ *סדר היום* (${open.length} פתוחים · ${done.length} הושלמו)`, ''];
  list.forEach((it, i) => lines.push(`${it.done ? '✅' : '⬜'} ${i + 1}. ${it.t}${it.name ? ` — ${it.name}` : ''}`));
  if (open.length) lines.push('', 'לסגירה: סדר-יום סגור <מספר> · לניקוי: סדר-יום נקה');
  return lines.join('\n');
}

export function agendaDone(jid, n) {
  const list = agendaOf(jid);
  const idx = Number(n) - 1;
  if (!(idx >= 0 && idx < list.length)) return null;
  list[idx].done = true;
  list[idx].doneAt = Date.now();
  saveStore();
  return list[idx];
}

export function agendaClear(jid) {
  const gd = gdata(jid);
  const n = agendaOf(jid).length;
  gd.agenda = [];
  saveStore();
  return n;
}

/* ================= 💡 קופסת הצעות ================= */

function suggOf(jid) {
  const gd = gdata(jid);
  if (!Array.isArray(gd.suggestions)) gd.suggestions = [];
  return gd.suggestions;
}

export function addSuggestion(jid, text, by = '', name = '') {
  const t = String(text || '').trim().slice(0, 200);
  if (t.length < 3) return { ok: false, error: 'כתבו את ההצעה עצמה' };
  const list = suggOf(jid);
  if (list.length >= 60) list.splice(0, list.length - 60);
  list.push({ t, by, name: String(name || '').slice(0, 40), at: Date.now(), votes: [by] });
  saveStore();
  return { ok: true, n: list.length, votes: 1 };
}

export function voteSuggestion(jid, n, by) {
  const list = suggOf(jid).slice().sort((a, b) => b.votes.length - a.votes.length);
  const it = list[Number(n) - 1];
  if (!it) return null;
  const real = suggOf(jid).find((x) => x.at === it.at);
  if (!real) return null;
  if (!Array.isArray(real.votes)) real.votes = [];
  const had = real.votes.includes(by);
  real.votes = had ? real.votes.filter((v) => v !== by) : [...real.votes, by];
  saveStore();
  return { item: real, votes: real.votes.length, voted: !had };
}

export function suggestionsText(jid, limit = 8) {
  const list = suggOf(jid).slice().sort((a, b) => (b.votes?.length || 0) - (a.votes?.length || 0)).slice(0, limit);
  if (!list.length) return '💡 אין הצעות עדיין. כתבו: הצעה להוסיף משחקי בוקר';
  const lines = [`💡 *הצעות הקבוצה* (${suggOf(jid).length})`, ''];
  list.forEach((s, i) => {
    lines.push(`${i + 1}. ${s.t} — ${s.votes?.length || 0} 👍${s.name ? ` (${s.name})` : ''}`);
  });
  lines.push('', 'להצבעה: בעד <מספר>');
  return lines.join('\n');
}

/* ================= 😴 חברים לא פעילים ================= */

export function inactiveMembers(jid, days = 30, participants = []) {
  const gd = gdata(jid);
  const points = gd.points || {};
  const names = gd.names || {};
  const cutoff = Date.now() - Math.max(1, days) * dayMs;
  const out = [];
  for (const p of participants) {
    const id = p.id || p;
    if (p.admin) continue;
    const last = gd.lastSeen?.[id] || gd.joinedAt?.[id] || 0;
    const active = Number(points[id] || 0) > 0;
    if (!last) {
      if (!active) out.push({ id, name: names[id] || String(id).split('@')[0], reason: 'לא נרשמה פעילות' });
      continue;
    }
    if (last < cutoff) out.push({ id, name: names[id] || String(id).split('@')[0], last });
  }
  return out.slice(0, 25);
}

export function inactiveText(jid, days, participants) {
  const list = inactiveMembers(jid, days, participants);
  if (!list.length) return `😴 אין חברים לא פעילים מעל ${days} ימים.`;
  const lines = [`😴 *לא פעילים ${days}+ ימים* (${list.length})`, ''];
  for (const m of list) {
    const when = m.last ? new Date(m.last).toLocaleDateString('he-IL') : m.reason || '—';
    lines.push(`• ${m.name} — ${when}`);
  }
  lines.push('', 'אפשר לפנות אליהם בקבוצה או להזכיר להם.');
  return lines.join('\n');
}

/* ================= 🎯 בחירה אקראית ================= */

export function pickMembers(ids = [], n = 1) {
  const pool = [...new Set(ids.filter(Boolean))];
  if (!pool.length) return [];
  const want = Math.min(Math.max(1, Number(n) || 1), pool.length);
  const picked = [];
  while (picked.length < want && pool.length) {
    picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }
  return picked;
}
