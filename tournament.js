/**
 * 🏆 טורניר שבועי בין קבוצות — מי הקבוצה הפעילה ביותר השבוע.
 * הנתונים מבוססים על נקודות הפעילות (gdata(jid).points) ומדידה שבועית
 * לפי בסיס שנלקח בראשית כל שבוע (יום ראשון).
 */
import fs from 'node:fs';
import { gdata, save as saveStore, groupJids, groupSubject } from './advanced.js';

const FILE = new URL('./tournament.json', import.meta.url);

function load() {
  try {
    const d = JSON.parse(fs.readFileSync(FILE, 'utf-8'));
    return d && typeof d === 'object' ? d : {};
  } catch {
    return {};
  }
}
function save(db) {
  try {
    fs.writeFileSync(FILE, JSON.stringify(db));
  } catch {}
}

export function weekStart(d = new Date()) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - x.getDay()); // ראשון
  return x;
}
export function weekKey(d = new Date()) {
  const w = weekStart(d);
  return `${w.getFullYear()}-${String(w.getMonth() + 1).padStart(2, '0')}-${String(w.getDate()).padStart(2, '0')}`;
}

export function tourCfg(jid) {
  const gd = gdata(jid);
  if (!gd.tournament || typeof gd.tournament !== 'object') gd.tournament = { on: true };
  return gd.tournament;
}

/** לוקח בסיס לכל הקבוצות אם השבוע התחלף. מחזיר true אם הייתה התחלה חדשה. */
export function ensureWeek(jids = groupJids) {
  const db = load();
  const key = weekKey();
  if (db.week === key) return false;
  const baseline = {};
  for (const jid of jids()) {
    const points = gdata(jid).points || {};
    baseline[jid] = { ...points };
  }
  db.prev = db.week ? { week: db.week, final: db.snapshot || {} } : null;
  db.week = key;
  db.baseline = baseline;
  db.snapshot = {};
  save(db);
  return true;
}

function gained(jid) {
  const db = load();
  const base = db.baseline?.[jid] || {};
  const points = gdata(jid).points || {};
  let sum = 0;
  for (const [u, p] of Object.entries(points)) sum += Math.max(0, Number(p) - Number(base[u] || 0));
  return sum;
}

/** צבירת הנקודות השבועית של כל חבר בקבוצה (ממוין). */
export function userGains(jid) {
  const db = load();
  const base = db.baseline?.[jid] || {};
  return Object.entries(gdata(jid).points || {})
    .map(([u, p]) => ({ u, gained: Math.max(0, Number(p) - Number(base[u] || 0)) }))
    .filter((r) => r.gained > 0)
    .sort((a, b) => b.gained - a.gained);
}

export function groupTable(jids = groupJids, limit = 10) {
  return jids()
    .map((jid) => ({ jid, gained: gained(jid), members: Object.keys(gdata(jid).points || {}).length }))
    .filter((r) => r.gained > 0)
    .sort((a, b) => b.gained - a.gained)
    .slice(0, limit);
}

export function tournamentText(jid, jids = groupJids, labelOf = (g) => groupSubject(g) || 'קבוצה') {
  ensureWeek(jids);
  const table = groupTable(jids, 10);
  if (!table.length) return '🏆 הטורניר השבועי עוד לא התחיל — כל פעילות בקבוצה נספרת.';
  const lines = [`🏆 *טורניר הקבוצות השבועי* — שבוע ${weekKey()}`];
  table.forEach((row, i) => {
    const mark = row.jid === jid ? ' ← אתם' : '';
    lines.push(`${i + 1}. ${labelOf(row.jid)} — ${row.gained} נק׳${mark}`);
  });
  const mine = table.findIndex((r) => r.jid === jid);
  const db = load();
  const base = db.baseline?.[jid] || {};
  const people = Object.entries(gdata(jid).points || {})
    .map(([u, p]) => ({ u, gained: Math.max(0, Number(p) - Number(base[u] || 0)) }))
    .filter((r) => r.gained > 0)
    .sort((a, b) => b.gained - a.gained)
    .slice(0, 5);
  if (people.length) {
    lines.push('', '*הפעילים בקבוצה הזו:*');
    for (const p of people) lines.push(`• ${gdata(jid).names[p.u] || p.u.split('@')[0]} — ${p.gained} נק׳`);
  }
  const end = weekStart();
  end.setDate(end.getDate() + 7);
  const days = Math.max(0, Math.ceil((end - new Date()) / 86400000));
  lines.push('', mine >= 0 ? `אתם במקום ${mine + 1} מתוך ${table.length}.` : 'עוד לא צברתם נקודות השבוע.', `נשארו ${days} ימים.`);
  return lines.join('\n');
}

export function setTournament(jid, on) {
  const cfg = tourCfg(jid);
  cfg.on = !!on;
  saveStore();
  return cfg.on;
}

/** סוגר שבוע שהסתיים: מכריז בקבוצות ומחלק מטבעות לפעילים. */
export async function tournamentTick(sock, jids = groupJids) {
  snapshotWeek(jids);
  const db = load();
  const prev = db.prev;
  if (!prev || !prev.week) return;
  const key = weekKey();
  if (db.announced === prev.week) return;
  const prevBase = prev.final || {};
  const rows = Object.entries(prevBase)
    .map(([jid, gained]) => ({ jid, gained: Number(gained) || 0 }))
    .filter((r) => r.gained > 0)
    .sort((a, b) => b.gained - a.gained)
    .slice(0, 3);
  if (!rows.length) {
    db.announced = prev.week;
    save(db);
    return;
  }
  for (let i = 0; i < rows.length; i++) {
    const jid = rows[i].jid;
    if (tourCfg(jid).on === false) continue;
    const medal = ['🥇', '🥈', '🥉'][i];
    const text = i === 0
      ? `${medal} *הקבוצה הזו ניצחה בטורניר השבועי!* ${rows[i].gained} נקודות פעילות — כל הכבוד 👏`
      : `${medal} מקום ${i + 1} בטורניר השבועי — ${rows[i].gained} נקודות. שבוע הבא זה שלנו?`;
    try {
      await sock.sendMessage(jid, { text: `${text}\nטבלה מלאה: !טורניר` });
    } catch {}
  }
  db.announced = prev.week;
  save(db);
}

/** שומר תמונת מצב של השבוע הנוכחי (לקראת הכרזה בשבוע הבא). */
export function snapshotWeek(jids = groupJids) {
  const db = load();
  const snap = {};
  for (const jid of jids()) snap[jid] = gained(jid);
  db.snapshot = snap;
  save(db);
}
