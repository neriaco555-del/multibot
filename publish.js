// 📣 קבוצת פרסום: הודעה שהבעלים/מנהל שולח בקבוצת-מקור מועברת לכל קבוצות היעד, עם מרווח קבוע בין שליחה לשליחה.
// ההגדרות (מקורות, יעדים, מרווח) נשמרות ב-tag-broadcast.json ונערכות מפאנל הניהול.
import fs from 'node:fs';
import { downloadMediaMessage, normalizeMessageContent } from '@whiskeysockets/baileys';

const CFG = new URL('./tag-broadcast.json', import.meta.url);
const LOG = new URL('./publish-log.json', import.meta.url);
const MAX_MEDIA = 64 * 1024 * 1024;
const REPORT_PREFIX = '📣 פורסם';

const list = (v) => [...new Set((Array.isArray(v) ? v : []).map((s) => String(s || '').trim()).filter((s) => s.endsWith('@g.us')))];

let cache = { at: 0, cfg: null };
export function readCfg() {
  if (cache.cfg && Date.now() - cache.at < 3000) return cache.cfg;
  let j = {};
  try { j = JSON.parse(fs.readFileSync(CFG, 'utf-8')) || {}; } catch {}
  const sources = list(j.sources);
  const cfg = {
    publishEnabled: j.publishEnabled !== false,
    sources,
    // קבוצה לא יכולה להיות גם מקור וגם יעד — אחרת ההודעות יחזרו בלולאה
    targets: list(j.targets).filter((t) => !sources.includes(t)),
    gapSec: Math.min(60, Math.max(1, Number(j.gapSec) || 3)),
  };
  cache = { at: Date.now(), cfg };
  return cfg;
}

/** קבוצה שהבוט רשאי לכתוב בה בגלל הפרסום (מקור: דוח סיום; יעד: ההודעות עצמן) */
export const isPublishGroup = (jid) => { const c = readCfg(); return c.sources.includes(jid) || c.targets.includes(jid); };

/** קבוצת יעד לפרסום — בה הבוט שותק לחלוטין מלבד פרסומים. */
export const isPublishTarget = (jid) => { try { return readCfg().targets.includes(String(jid || '')); } catch { return false; } };

// תוכן שנוצר כאן — בלי להוסיף לו כותרות/פוטרים של הבוט
const plain = new WeakSet();
export const isPublishContent = (c) => !!c && typeof c === 'object' && plain.has(c);
const mk = (o) => { plain.add(o); return o; };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sentIds = new Set();

function log(entry) {
  try {
    let arr = [];
    try { arr = JSON.parse(fs.readFileSync(LOG, 'utf-8')) || []; } catch {}
    arr.push(entry);
    fs.writeFileSync(LOG, JSON.stringify(arr.slice(-30)));
  } catch {}
}

let chain = Promise.resolve();
// תור יחיד: גם כמה פרסומים ברצף שומרים מרווח בין כל שליחה לשליחה
const enqueue = (fn) => { chain = chain.then(fn).catch((e) => console.warn('📣 publish:', String(e?.message || e).slice(0, 120))); return chain; };

async function sendAll(sock, targets, makeContent, gapSec) {
  let sent = 0;
  const failed = [];
  for (let i = 0; i < targets.length; i++) {
    try {
      const c = makeContent();
      // 🚫 פרסום לא מתייג אף אחד — מסירים תיוגים והקשר ציטוט
      if (c && typeof c === 'object') {
        delete c.mentions;
        delete c.contextInfo;
      }
      const r = await sock.sendMessage(targets[i], c);
      if (r?.key?.id) { sentIds.add(r.key.id); if (sentIds.size > 300) sentIds.delete(sentIds.values().next().value); }
      sent++;
    } catch (e) { failed.push(targets[i]); }
    if (i < targets.length - 1) await sleep(gapSec * 1000);
  }
  return { sent, failed };
}

function extract(msg) {
  const c = normalizeMessageContent(msg.message) || {};
  const text = c.conversation || c.extendedTextMessage?.text || '';
  const media = c.imageMessage ? ['image', c.imageMessage] : c.videoMessage ? ['video', c.videoMessage]
    : c.audioMessage ? ['audio', c.audioMessage] : c.documentMessage ? ['document', c.documentMessage]
    : c.stickerMessage ? ['sticker', c.stickerMessage] : null;
  return { text, media };
}

const builders = {
  image: (b, m) => ({ image: b, caption: m.caption || '' }),
  video: (b, m) => ({ video: b, caption: m.caption || '', mimetype: m.mimetype || 'video/mp4' }),
  audio: (b, m) => ({ audio: b, mimetype: m.mimetype || 'audio/ogg; codecs=opus', ptt: !!m.ptt }),
  document: (b, m) => ({ document: b, mimetype: m.mimetype || 'application/octet-stream', fileName: m.fileName || 'file', caption: m.caption || '' }),
  sticker: (b) => ({ sticker: b }),
};

/**
 * נקרא על כל הודעה נכנסת. מפרסם רק אם היא בקבוצת-מקור, לא נשלחה ע"י הבוט עצמו,
 * והשולח הוא הבעלים/מנהל (opts.allowed). הודעות שמתחילות בקידומת פקודה נשארות פקודות ולא מפורסמות.
 */
export async function publishFromGroup(sock, msg, opts = {}) {
  const jid = msg?.key?.remoteJid;
  if (!jid?.endsWith('@g.us')) return;
  const cfg = readCfg();
  if (!cfg.publishEnabled || !cfg.sources.includes(jid)) return;
  if (msg.key.fromMe && (sentIds.has(msg.key.id) || opts.isBotSent?.(msg))) return;
  const { text, media } = extract(msg);
  if (!text && !media) return;
  if (text.startsWith(REPORT_PREFIX)) return;
  if (opts.prefix && text.trim().startsWith(opts.prefix)) return;
  if (opts.allowed && !(await opts.allowed(msg, jid))) return;

  if (!cfg.targets.length) {
    await sock.sendMessage(jid, mk({ text: '⚠️ אין קבוצות יעד לפרסום — בחר אותן בפאנל הניהול.' })).catch(() => {});
    return;
  }
  let buf = null;
  const [kind, m] = media || ['text', null];
  if (media) {
    if (Number(m.fileLength || 0) > MAX_MEDIA) {
      await sock.sendMessage(jid, mk({ text: '⚠️ הקובץ גדול מדי לפרסום (עד 64MB).' })).catch(() => {});
      return;
    }
    try { buf = await downloadMediaMessage(msg, 'buffer', {}, { reuploadRequest: sock.updateMediaMessage }); }
    catch (e) { await sock.sendMessage(jid, mk({ text: '⚠️ לא הצלחתי להוריד את המדיה לפרסום.' })).catch(() => {}); return; }
  }
  const make = media ? () => mk(builders[kind](buf, m)) : () => mk({ text: text.slice(0, 4000) });
  const preview = (text || m?.caption || m?.fileName || kind).slice(0, 80);
  const total = cfg.targets.length;
  await sock.sendMessage(jid, mk({ text: `⏳ מפרסם ל-${total} קבוצות (כל ${cfg.gapSec} שנ׳)…` })).then((r) => { if (r?.key?.id) sentIds.add(r.key.id); }).catch(() => {});
  enqueue(async () => {
    const { sent, failed } = await sendAll(sock, cfg.targets, make, cfg.gapSec);
    log({ at: Date.now(), source: jid, kind, preview, total, sent, failed });
    const r = await sock.sendMessage(jid, mk({ text: `${REPORT_PREFIX} ל-${sent}/${total} קבוצות.${failed.length ? `\n❌ נכשלו: ${failed.length}` : ''}` })).catch(() => null);
    if (r?.key?.id) sentIds.add(r.key.id);
  });
}

/** פרסום טקסט מהפאנל (בלי קבוצת מקור) */
export function publishText(sock, text) {
  const cfg = readCfg();
  const body = String(text || '').trim().slice(0, 4000);
  if (!body || !cfg.targets.length) return Promise.resolve({ ok: false, error: !body ? 'ריק' : 'אין קבוצות יעד' });
  return enqueue(async () => {
    const { sent, failed } = await sendAll(sock, cfg.targets, () => mk({ text: body }), cfg.gapSec);
    log({ at: Date.now(), source: 'panel', kind: 'text', preview: body.slice(0, 80), total: cfg.targets.length, sent, failed });
  }).then(() => ({ ok: true }));
}

/* ================= 📣 פרסום מהבעלים בפרטי ================= */

function rawCfg() {
  try { return JSON.parse(fs.readFileSync(CFG, 'utf-8')) || {}; } catch { return {}; }
}

function writeCfg(next) {
  try {
    fs.writeFileSync(CFG, JSON.stringify({ ...next, at: Date.now() }));
    cache = { at: 0, cfg: null };
    return true;
  } catch (e) {
    console.warn('publish cfg write:', String(e?.message || e).slice(0, 120));
    return false;
  }
}

export function targetList() {
  return readCfg().targets;
}

export function addTarget(jid) {
  const j = String(jid || '').trim();
  if (!j.endsWith('@g.us')) return { ok: false, error: 'זה לא מזהה קבוצה' };
  const cfg = rawCfg();
  const targets = list(cfg.targets);
  if (targets.includes(j)) return { ok: false, error: 'הקבוצה כבר ברשימה', count: targets.length };
  targets.push(j);
  writeCfg({ ...cfg, targets });
  return { ok: true, count: targets.length };
}

export function removeTarget(jid) {
  const j = String(jid || '').trim();
  const cfg = rawCfg();
  const targets = list(cfg.targets);
  if (!targets.includes(j)) return { ok: false, error: 'הקבוצה לא ברשימה', count: targets.length };
  writeCfg({ ...cfg, targets: targets.filter((t) => t !== j) });
  return { ok: true, count: targets.length - 1 };
}

export function setPublishEnabled(on) {
  const cfg = rawCfg();
  writeCfg({ ...cfg, publishEnabled: !!on });
  return !!on;
}

/**
 * מפרסם תוכן שהבעלים שלח בפרטי לכל קבוצות היעד.
 * item: { text } או { media: { kind, buffer, mimetype, caption, fileName } }
 */
export async function publishOwnerContent(sock, item = {}, ownerJid = '') {
  const cfg = readCfg();
  const targets = cfg.targets;
  if (!cfg.publishEnabled) return { ok: false, error: 'הפרסום מושבת (פרסם-המשך להפעלה)' };
  if (!targets.length) return { ok: false, error: 'אין קבוצות יעד — הוסף עם פרסם-הוסף' };
  const { text = '', media = null } = item;
  if (!text && !media) return { ok: false, error: 'אין תוכן לפרסום' };
  if (media && Number(media.buffer?.length || 0) > MAX_MEDIA) return { ok: false, error: 'הקובץ גדול מדי (עד 64MB)' };
  const make = media
    ? () => mk(builders[media.kind](media.buffer, {
        caption: media.caption || '',
        mimetype: media.mimetype,
        fileName: media.fileName,
      }))
    : () => mk({ text: String(text).slice(0, 4000) });
  const preview = (text || media?.caption || media?.fileName || media?.kind || '').slice(0, 80);
  const res = await enqueue(async () => {
    const r = await sendAll(sock, targets, make, cfg.gapSec);
    log({ at: Date.now(), source: ownerJid || 'owner-dm', kind: media?.kind || 'text', preview, total: targets.length, sent: r.sent, failed: r.failed });
    return r;
  });
  return { ok: true, sent: res?.sent || 0, failed: res?.failed || [], total: targets.length };
}
