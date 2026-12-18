/**
 * ⏰ ברכות לפי שעות — לילה טוב 23:00, בוקר טוב 06:00, שבת שלום 15:00 (שישי), מוצאי שבוע טוב 18:00 (שבת).
 * כל קבוצה יכולה להפעיל/לכבות, והבעלים יכול להפעיל לכולן בבת אחת.
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('./greetings-state.json', import.meta.url));

const TEXTS = {
  morning: { hour: 6, title: '☀️ בוקר טוב', body: 'בוקר אור לכולם! יום נעים, חיוכים והרבה אנרגיה 🌞' },
  shabbat: { hour: 15, title: '🕯️ שבת שלום', body: 'שבת שלום ומבורכת! מנוחה, אוכל טוב ומשפחה 🍷' },
  weekOut: { hour: 18, title: '✨ מוצאי שבוע טוב', body: 'שבוע טוב ומבורך! שתהא שבוע מוצלח לכולם 💪' },
  night: { hour: 23, title: '🌙 לילה טוב', body: 'לילה טוב לכולם, שינה מתוקה וחלומות נעימים 😴' },
};

let st = { global: false, groups: {}, sent: {} };
try {
  st = { ...st, ...JSON.parse(fs.readFileSync(FILE, 'utf-8')) };
} catch {}

let timer = null;
function save() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try { fs.writeFileSync(FILE, JSON.stringify(st)); } catch {}
  }, 800);
}

export function greetingOn(jid) {
  const v = st.groups?.[jid];
  return v === undefined ? !!st.global : !!v;
}

export function setGreeting(jid, on) {
  st.groups = st.groups || {};
  st.groups[jid] = !!on;
  save();
  return !!on;
}

export function setGreetingGlobal(on) {
  st.global = !!on;
  save();
  return !!on;
}

export function greetingStatus(jid) {
  return { on: greetingOn(jid), global: !!st.global, perGroup: st.groups?.[jid] };
}

/** איזו ברכה מתאימה לשעה הזו (או null). */
export function dueGreeting(now = new Date()) {
  const h = now.getHours();
  const m = now.getMinutes();
  if (m > 10) return null; // חלון של 10 דקות אחרי השעה העגולה
  const day = now.getDay(); // 5=שישי, 6=שבת
  if (h === 6) return 'morning';
  if (h === 15 && day === 5) return 'shabbat';
  if (h === 18 && day === 6) return 'weekOut';
  if (h === 23) return 'night';
  return null;
}

export async function greetingsTick(sock, jids = []) {
  const now = new Date();
  const key = dueGreeting(now);
  if (!key) return 0;
  const dayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  const meta = TEXTS[key];
  let sent = 0;
  const MAX_PER_RUN = 100;
  for (const jid of jids) {
    if (sent >= MAX_PER_RUN) break;
    if (!greetingOn(jid)) continue;
    st.sent = st.sent || {};
    st.sent[jid] = st.sent[jid] || {};
    if (st.sent[jid][key] === dayKey) continue;
    try {
      await sock.sendMessage(jid, { text: `${meta.title}\n\n${meta.body}` });
      st.sent[jid][key] = dayKey;
      save();
      sent++;
      await new Promise((r) => setTimeout(r, 800));
    } catch {}
  }
  if (sent) console.log(`⏰ ברכות ${key}: נשלח ל-${sent} קבוצות`);
  return sent;
}
