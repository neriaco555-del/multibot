/**
 * 🎯 משימות יומיות — 3 משימות מתחלפות לכל משתמש ביום, עם פרס במטבעות.
 *
 * סוגי משימות: הודעות בקבוצה, ניצחון בקרב חיות, תשובה נכונה בטריוויה,
 * מתנה יומית, האכלת החיה, ניחוש נכון באיש תלוי, דו-קרב.
 */
import { gdata, save as saveStore } from './advanced.js';
import { W, coinsOf, addCoinsPublic } from './wallet.js';

const dayStr = (d = new Date()) => {
  const x = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return x.toISOString().slice(0, 10);
};

const POOL = [
  { key: 'msg', label: 'שלח {target} הודעות בקבוצה', targets: [10, 15, 20], reward: 80 },
  { key: 'petfight', label: 'נצח בקרב חיות {target} פעמים', targets: [1, 2], reward: 120 },
  { key: 'trivia', label: 'ענה נכון על {target} שאלות טריוויה', targets: [1, 2], reward: 100 },
  { key: 'daily', label: 'קח את המתנה היומית', targets: [1], reward: 60 },
  { key: 'feed', label: 'האכל את החיה {target} פעמים', targets: [1, 2], reward: 70 },
  { key: 'hangman', label: 'נחש נכון מילה באיש תלוי', targets: [1], reward: 90 },
];

const pick = (arr, n) => {
  const copy = arr.slice();
  const out = [];
  while (copy.length && out.length < n) out.push(copy.splice(Math.floor(Math.random() * copy.length), 1)[0]);
  return out;
};

export function missionsFor(jid, user) {
  const gd = gdata(jid);
  if (!gd.missions || typeof gd.missions !== 'object') gd.missions = {};
  const key = Object.keys(gd.missions).find((k) => k === user) || user;
  let rec = gd.missions[key];
  const today = dayStr();
  if (!rec || rec.day !== today) {
    const chosen = pick(POOL, 3).map((m, i) => ({
      key: m.key,
      label: m.label,
      target: m.targets[Math.floor(Math.random() * m.targets.length)],
      reward: m.reward,
      progress: 0,
      claimed: false,
      id: i + 1,
    }));
    rec = gd.missions[key] = { day: today, items: chosen };
    saveStore();
  }
  return rec;
}

/** מקדם התקדמות לכל המשימות מהסוג הזה */
export function bumpMission(jid, user, kind) {
  try {
    const rec = missionsFor(jid, user);
    let changed = false;
    for (const it of rec.items) {
      if (it.key === kind && !it.claimed && it.progress < it.target) {
        it.progress += 1;
        changed = true;
      }
    }
    if (changed) saveStore();
  } catch {}
}

export function missionsText(jid, user, prefix = '!') {
  const rec = missionsFor(jid, user);
  const lines = ['🎯 *המשימות שלך להיום*', ''];
  for (const it of rec.items) {
    const done = it.progress >= it.target;
    const mark = it.claimed ? '✅' : done ? '🎁' : '▫️';
    const label = it.label.replace('{target}', String(it.target));
    lines.push(`${mark} ${it.id}. ${label} — ${Math.min(it.progress, it.target)}/${it.target} · ${it.reward} 🪙`);
  }
  const ready = rec.items.filter((it) => it.progress >= it.target && !it.claimed);
  lines.push('');
  lines.push(ready.length ? `למימוש: ${ready.map((it) => `${prefix}משימה ${it.id}`).join(' · ')}` : 'המשימות מתחדשות כל יום בחצות.');
  return lines.join('\n');
}

export function claimMission(jid, user, id) {
  const rec = missionsFor(jid, user);
  const it = rec.items.find((x) => x.id === Number(id));
  if (!it) return { ok: false, error: 'אין משימה כזו' };
  if (it.claimed) return { ok: false, error: 'כבר מימשת אותה' };
  if (it.progress < it.target) return { ok: false, error: `עוד ${it.target - it.progress} להתקדמות` };
  const w = W(user);
  if (!w) return { ok: false, error: 'אין ארנק' };
  it.claimed = true;
  addCoinsPublic(w, it.reward);
  saveStore();
  return { ok: true, reward: it.reward, coins: coinsOf(user) };
}
