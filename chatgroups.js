// 💬 קבוצות צ'אט חופשי: הבוט מצטרף (לפי קישור), מורשה לכתוב, ומשוחח עם כולם כמו AI רגיל.
import fs from 'node:fs';
import { config } from './config.js';

const FILE = new URL('./chat-groups.json', import.meta.url);
const CODES = (process.env.CHAT_GROUP_URLS || '').split(',').map((x) => x.trim().split('/').pop().split('?')[0]).filter(Boolean);

let st = { jids: {} }; // code -> jid
try { st = { ...st, ...JSON.parse(fs.readFileSync(FILE, 'utf-8')) }; } catch {}
const jidSet = new Set(Object.values(st.jids));
const authorize = (jid) => {
  jidSet.add(jid);
  if (!config.ALLOWED_GROUPS.includes(jid)) config.ALLOWED_GROUPS.push(jid);
  if (!config.SEND_GROUPS.includes(jid)) config.SEND_GROUPS.push(jid);
};
for (const j of jidSet) authorize(j);

export const isChatGroup = (jid) => jidSet.has(String(jid || ''));

export async function syncChatGroups(sock) {
  for (const code of CODES) {
    try {
      if (!st.jids[code]) {
        st.jids[code] = (await sock.groupGetInviteInfo(code)).id;
        fs.writeFileSync(FILE, JSON.stringify(st));
      }
      const jid = st.jids[code];
      authorize(jid);
      const meta = await sock.groupMetadata(jid).catch(() => null);
      if (!meta) { await sock.groupAcceptInvite(code); console.log(`💬 הצטרף לקבוצת צ'אט ${jid}`); }
      else console.log(`💬 קבוצת צ'אט: "${meta.subject}" announce=${meta.announce}`);
    } catch (e) {
      console.warn('💬 chat group fail:', String(e?.message || '').slice(0, 100));
    }
  }
}
