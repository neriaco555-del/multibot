// 🗄️ קבוצת ארכיון: הבוט מצטרף לקבוצה ורק שומר את ההודעות בשרת (JSONL). אף פעם לא שולח ולא מגיב.
import fs from 'node:fs';

const FILE = new URL('./archive-group.json', import.meta.url);
const LOG = new URL('./archive-messages.jsonl', import.meta.url);
const CODES = (process.env.ARCHIVE_GROUP_URLS || 'https://chat.whatsapp.com/ECFkaZ34BNCJJj3ia70gJk')
  .split(',').map((x) => x.trim().split('/').pop().split('?')[0]).filter(Boolean);

let st = { jids: {} }; // code -> jid
try { st = { ...st, ...JSON.parse(fs.readFileSync(FILE, 'utf-8')) }; } catch {}
const jidSet = new Set(Object.values(st.jids));
const seen = new Set();

export const isArchiveGroup = (jid) => jidSet.has(String(jid || ''));

export async function syncArchiveGroups(sock) {
  for (const code of CODES) {
    try {
      if (!st.jids[code]) {
        st.jids[code] = (await sock.groupGetInviteInfo(code)).id;
        fs.writeFileSync(FILE, JSON.stringify(st));
      }
      const jid = st.jids[code];
      jidSet.add(jid);
      const meta = await sock.groupMetadata(jid).catch(() => null);
      if (!meta) { await sock.groupAcceptInvite(code); console.log(`🗄️ הצטרף לקבוצת ארכיון ${jid}`); }
      else console.log(`🗄️ קבוצת ארכיון: "${meta.subject}"`);
    } catch (e) {
      console.warn('🗄️ archive group fail:', String(e?.message || '').slice(0, 100));
    }
  }
}

function unwrap(m) {
  let x = m || {};
  for (let i = 0; i < 4; i++) {
    const inner = x.ephemeralMessage?.message || x.viewOnceMessage?.message || x.viewOnceMessageV2?.message || x.documentWithCaptionMessage?.message;
    if (!inner) break;
    x = inner;
  }
  return x;
}

// שומר הודעה אחת (טקסט/כיתוב + סוג + מי כתב). לא מוריד מדיה.
export function archiveMessage(msg) {
  const id = msg?.key?.id;
  if (!id || seen.has(id)) return;
  seen.add(id);
  if (seen.size > 5000) seen.delete(seen.values().next().value);
  const body = unwrap(msg.message);
  const type = Object.keys(body)[0] || 'unknown';
  const text = body.conversation || body.extendedTextMessage?.text || body[type]?.caption || body.reactionMessage?.text || '';
  const rec = {
    id,
    group: msg.key.remoteJid,
    ts: Number(msg.messageTimestamp || 0) || Math.floor(Date.now() / 1000),
    from: msg.key.participant || msg.key.remoteJid,
    fromAlt: msg.key.participantAlt || msg.key.participantPn || undefined,
    name: msg.pushName || undefined,
    fromMe: !!msg.key.fromMe,
    type,
    text,
    quoted: body.extendedTextMessage?.contextInfo?.stanzaId || undefined,
  };
  fs.appendFile(LOG, JSON.stringify(rec) + '\n', (e) => { if (e) console.warn('🗄️ archive write:', e.message); });
}
