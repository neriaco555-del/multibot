// 🔐 שער משתמשים: רק חברי קבוצת השער יכולים להוריד שירים/סרטונים.
// הבוט עוקב אחרי הצטרפות/יציאה ושומר את המשתמשים ב-gate-users.json.
import fs from 'node:fs';

const FILE = new URL('./gate-users.json', import.meta.url);
export const GATE_URL = (process.env.GATE_GROUP_URL || 'https://chat.whatsapp.com/Jhq9IW7fCt4JbCLxqUWNfG').trim();
const CODE = GATE_URL.split('/').pop().split('?')[0];

let st = { jid: '', users: {} }; // users: ספרות (טלפון או lid) -> { at }
try { st = { ...st, ...JSON.parse(fs.readFileSync(FILE, 'utf-8')) }; } catch {}
const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(st, null, 1)); } catch {} };

const digits = (j) => String(j || '').split('@')[0].split(':')[0].replace(/\D/g, '');

function idsOf(p, lidPn) {
  const out = new Set();
  const vals = typeof p === 'string' ? [p] : [p?.id, p?.phoneNumber, p?.jid, p?.lid];
  for (const v of vals) {
    const d = digits(v);
    if (!d) continue;
    out.add(d);
    const pn = lidPn?.get?.(d);
    if (pn) out.add(String(pn));
  }
  return out;
}

export const gateJid = () => st.jid;
export const gateReady = () => !!st.jid && st.synced === true;

/** מחבר/מזהה את קבוצת השער ומסנכרן את רשימת החברים. */
export async function gateSync(sock, lidPn) {
  try {
    if (!st.jid) {
      const info = await sock.groupGetInviteInfo(CODE);
      st.jid = info.id;
      save();
    }
    let meta = await sock.groupMetadata(st.jid).catch(() => null);
    if (!meta) { // הבוט עדיין לא חבר בקבוצה — מצטרף כדי לעקוב אחרי חברים
      try { await sock.groupAcceptInvite(CODE); console.log('🔐 הבוט הצטרף לקבוצת השער'); } catch (e) { console.warn('🔐 join gate fail:', (e?.message || '').slice(0, 100)); }
      meta = await sock.groupMetadata(st.jid).catch(() => null);
    }
    if (!meta) return false;
    const users = {};
    for (const p of meta.participants || []) for (const d of idsOf(p, lidPn)) users[d] = st.users[d] || { at: Date.now() };
    st.users = users;
    st.synced = true;
    save();
    console.log(`🔐 gate sync: ${(meta.participants || []).length} חברים בקבוצת השער`);
    return true;
  } catch (e) {
    console.warn('🔐 gate sync fail:', (e?.message || '').slice(0, 100));
    return false;
  }
}

/** עדכון חי: הצטרפות → מוסיף, יציאה/הסרה → מסיר. */
export function gateOnParticipants(jid, action, participants, lidPn) {
  if (!st.jid || jid !== st.jid) return false;
  for (const p of participants || []) {
    for (const d of idsOf(p, lidPn)) {
      if (action === 'add') st.users[d] = { at: Date.now() };
      else if (action === 'remove' || action === 'leave') delete st.users[d];
    }
  }
  save();
  console.log(`🔐 gate ${action}: ${Object.keys(st.users).length} משתמשים`);
  return true;
}

/** האם השולח חבר בקבוצת השער. אם השער עוד לא מוכן — פתוח (לא חוסם). */
export function gateIsMember(sender, lidPn) {
  if (!gateReady()) return true;
  for (const d of idsOf(String(sender || ''), lidPn)) if (st.users[d]) return true;
  return false;
}
