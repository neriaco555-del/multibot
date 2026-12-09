// 🌉 גשר טלגרם → וואטסאפ: מחברים בוט טלגרם (טוקן מ-BotFather) והודעות שהוא מקבל
// (פרטי / קבוצה / ערוץ שהוא מנהל בו) מועברות לצ'אט הוואטסאפ שבו חוברה הפקודה.
import fs from 'node:fs';
import os from 'node:os';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bigInt from 'big-integer';
import { TelegramClient } from 'telegram';
import { Api, utils } from 'telegram';
import { LAYER } from 'telegram/tl/AllTLObjects.js';
import { StringSession } from 'telegram/sessions/index.js';
import { NewMessage } from 'telegram/events/index.js';
import { EditedMessage } from 'telegram/events/EditedMessage.js';
import { CustomFile } from 'telegram/client/uploads.js';
import { downloadMediaMessage, normalizeMessageContent } from '@whiskeysockets/baileys';

const FILE = new URL('./tg-bridge.json', import.meta.url);
const API = 'https://api.telegram.org';
const MAX_BYTES = 50 * 1024 * 1024;

// st.bots: { [botId]: { token, username, chat (jid WhatsApp), offset } }
let st = { bots: {}, user: { session: '', jids: {} } };
try { st = { ...st, ...JSON.parse(fs.readFileSync(FILE, 'utf-8')) }; } catch {}
const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(st)); } catch {} };

const call = async (token, method, params = {}, timeoutMs = 15000) => {
  const r = await fetch(`${API}/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw Object.assign(new Error(j.description || `HTTP ${r.status}`), { code: j.error_code || r.status });
  return j.result;
};

async function download(token, fileId, size) {
  if (size && size > MAX_BYTES) throw new Error('file too big');
  const f = await call(token, 'getFile', { file_id: fileId });
  const r = await fetch(`${API}/file/bot${token}/${f.file_path}`, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`download HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

// המרת הודעת טלגרם להודעת וואטסאפ
async function relay(sock, bot, m) {
  const who = m.chat?.title || m.chat?.username || [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ') || '';
  const sender = m.chat?.type !== 'private' && m.from ? [m.from.first_name, m.from.last_name].filter(Boolean).join(' ') : '';
  const head = `📨 *${who || bot.username}*${sender ? ` (${sender})` : ''}`;
  const body = m.text || m.caption || '';
  const caption = `${head}${body ? `\n${body}` : ''}`;
  const send = (c) => sock.sendMessage(bot.chat, c);
  const dl = (id, size) => download(bot.token, id, size);

  if (m.photo?.length) {
    const p = m.photo[m.photo.length - 1];
    return send({ image: await dl(p.file_id, p.file_size), caption });
  }
  if (m.video) return send({ video: await dl(m.video.file_id, m.video.file_size), caption, mimetype: m.video.mime_type || 'video/mp4' });
  if (m.animation) return send({ video: await dl(m.animation.file_id, m.animation.file_size), caption, gifPlayback: true });
  if (m.video_note) return send({ video: await dl(m.video_note.file_id, m.video_note.file_size), caption: head });
  if (m.voice) { await send({ text: head }); return send({ audio: await dl(m.voice.file_id, m.voice.file_size), mimetype: 'audio/ogg; codecs=opus', ptt: true }); }
  if (m.audio) { await send({ text: caption }); return send({ audio: await dl(m.audio.file_id, m.audio.file_size), mimetype: m.audio.mime_type || 'audio/mpeg' }); }
  if (m.document) return send({ document: await dl(m.document.file_id, m.document.file_size), fileName: m.document.file_name || 'file', mimetype: m.document.mime_type || 'application/octet-stream', caption });
  if (m.sticker && !m.sticker.is_animated && !m.sticker.is_video) return send({ sticker: await dl(m.sticker.file_id, m.sticker.file_size) });
  if (m.location) return send({ text: `${caption}\n📍 https://maps.google.com/?q=${m.location.latitude},${m.location.longitude}` });
  if (m.text) return send({ text: caption });
  return send({ text: `${head}\n(סוג הודעה שלא נתמך)` });
}

const loops = new Map(); // botId -> { stop }

function startLoop(id, getSock) {
  if (loops.has(id)) return;
  const ctl = { stop: false };
  loops.set(id, ctl);
  (async () => {
    while (!ctl.stop) {
      const bot = st.bots[id];
      if (!bot) break;
      try {
        const updates = await call(bot.token, 'getUpdates', { offset: bot.offset || 0, timeout: 25, allowed_updates: ['message', 'channel_post'] }, 40000);
        for (const u of updates) {
          bot.offset = u.update_id + 1;
          const m = u.message || u.channel_post;
          if (!m) continue;
          // WhatsApp לא מחובר: מחכים ולא מאבדים הודעה
          let sock = getSock();
          while (!sock && !ctl.stop) { await new Promise((r) => setTimeout(r, 5000)); sock = getSock(); }
          try { await relay(sock, bot, m); } catch (e) { console.warn(`🌉 relay ${bot.username}:`, String(e?.message || '').slice(0, 120)); }
          save();
        }
      } catch (e) {
        if (e.code === 401) { console.warn(`🌉 @${bot.username}: הטוקן לא תקף — מנתק`); delete st.bots[id]; save(); break; }
        if (e.code === 409) console.warn(`🌉 @${bot.username}: עוד תהליך מושך עדכונים מאותו בוט (409)`);
        await new Promise((r) => setTimeout(r, 10000));
      }
    }
    loops.delete(id);
  })();
}

export function startTgBridge(getSock) {
  startUserbot(getSock).catch((e) => console.warn('🌉 userbot:', String(e?.message || '').slice(0, 120)));
  warmRoutes(getSock).catch((e) => console.warn('🌉 warm:', String(e?.message || '').slice(0, 120)));
  for (const id of Object.keys(st.bots)) startLoop(id, getSock);
}

// חיבור בוט חדש; מחזיר username
export async function connectTgBot(token, chatJid, getSock) {
  const me = await call(token, 'getMe');
  const id = String(me.id);
  await call(token, 'deleteWebhook').catch(() => {});
  st.bots[id] = { token, username: me.username, chat: chatJid, offset: st.bots[id]?.offset || 0 };
  save();
  startLoop(id, getSock);
  return me.username;
}

export function disconnectTgBot(name) {
  const q = String(name || '').replace(/^@/, '').toLowerCase();
  const id = Object.keys(st.bots).find((i) => i === q || st.bots[i].username.toLowerCase() === q);
  if (!id) return null;
  const { username } = st.bots[id];
  delete st.bots[id];
  save();
  return username;
}

export const listTgBots = () => Object.values(st.bots).map((b) => ({ username: b.username, chat: b.chat }));

// ───────── חשבון טלגרם אישי (userbot): עוקב אחרי בוטים בלי טוקן ─────────
// ההתחברות נעשית פעם אחת: node tg-login.js. הניתוב בקובץ tg-routes.json:
// { "שם_בוט": "https://chat.whatsapp.com/קוד_קבוצה" }  (או jid של קבוצה: 1203...@g.us)
const ROUTES = new URL('./tg-routes.json', import.meta.url);
const routes = () => {
  try { return Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(ROUTES, 'utf-8'))).filter(([k, v]) => !k.startsWith('_') && typeof v === 'string').map(([k, v]) => [k.replace(/^@/, '').toLowerCase(), String(v)])); } catch { return {}; }
};
const apiId = () => Number(process.env.TG_API_ID || 0);
const apiHash = () => process.env.TG_API_HASH || '';
let client = null;
let getSockFn = null;
const senderNames = new Map(); // senderId -> username של בוט ('' אם לא בוט)

// קבוצת יעד: jid ישיר, או קישור הזמנה — הבוט מצטרף אם הוא עוד לא בפנים
async function resolveGroup(sock, target) {
  if (target.endsWith('@g.us')) return target;
  const code = target.split('/').pop().split('?')[0];
  if (!st.user.jids[code]) {
    st.user.jids[code] = (await sock.groupGetInviteInfo(code)).id;
    save();
  }
  const jid = st.user.jids[code];
  if (!(await sock.groupMetadata(jid).catch(() => null))) await sock.groupAcceptInvite(code);
  return jid;
}

// כפתורי אינליין של הבוט → רשימה ממוספרת (1–9) + "הבא"/"הקודם". בחירה בקבוצה לוחצת על הכפתור.
const pending = new Map(); // שם בוט → { m (ההודעה עם הכפתורים), opts: [{i,j,text}], words: {הבא,הקודם} }
function buildOptions(name, m) {
  const rows = m.buttons || [];
  const opts = [], words = {};
  rows.forEach((row, i) => row.forEach((b, j) => {
    const t = String(b.text || '').trim();
    if (!t || b.url) return;
    if (/הבא/.test(t)) words['הבא'] = { i, j };
    else if (/הקודם/.test(t)) words['הקודם'] = { i, j };
    else if (row.length === 1 && opts.length < 9 && !/כפילויות|תמיכה/.test(t)) opts.push({ i, j, text: t });
  }));
  if (!opts.length && !Object.keys(words).length) { pending.delete(name); return ''; }
  pending.set(name, { m, opts, words });
  let out = '';
  if (opts.length) out += `\n\n*שלח מספר לבחירה:*\n${opts.map((o, k) => `${k + 1}. ${o.text}`).join('\n')}`;
  const nav = Object.keys(words).map((w) => `"${w}"`).join(' / ');
  if (nav) out += `\n\n↔️ ${nav}`;
  return out;
}

// 📥 הורדה לקבצים גדולים בשיטת התוסף (telegram-downloader): חתיכות של 1MB, 4 עובדים במקביל,
// כתיבה ישירה לדיסק במקום (בלי לטעון את כל הקובץ לזיכרון), ואז שליחה לוואטסאפ מהקובץ.
const CHUNK = 1024 * 1024;
const CONNS = 6;          // חיבורים נפרדים לשרת טלגרם (כמו הורדה מקבילית בקליינט רשמי)
const PER_CONN = 2;       // בקשות במקביל על כל חיבור
const BIG_FILE = 30 * 1024 * 1024;

// פותח כמה חיבורים נפרדים ל-DC של הקובץ — חיבור יחיד מוגבל במהירות, ו-8 חיבורים מהירים פי כמה
async function openSenders(dcId, n) {
  const senders = [];
  for (let i = 0; i < n; i++) {  // ברצף: החיבור משתמש ב-_initRequest משותף
    try {
      const sender = await client._connectSender(client._createExportedSender(dcId), dcId);
      if (client.session.dcId === dcId) {
        // DC הבית: אין ייצוא הרשאה, אז מאתחלים את החיבור החדש בעצמנו
        client._initRequest.query = new Api.help.GetNearestDc();
        await sender.send(new Api.InvokeWithLayer({ layer: LAYER, query: client._initRequest }));
      }
      senders.push(sender);
    } catch (e) { console.warn('📥 חיבור הורדה נכשל:', String(e?.message || '').slice(0, 80)); break; }
  }
  return senders;
}

async function downloadToFile(m) {
  const info = utils.getFileInfo(m.media);
  const size = Number(m.document.size);
  const total = Math.ceil(size / CHUNK);
  // /tmp הוא tmpfs (זיכרון, ~7GB) — קבצים של כמה GB נשמרים בדיסק
  const dlDir = fileURLToPath(new URL('./dl-tmp/', import.meta.url));
  fs.mkdirSync(dlDir, { recursive: true });
  // שאריות מהורדה שנקטעה (קריסה/הפעלה מחדש) — מנקים כל מה שישן משעה
  for (const f of fs.readdirSync(dlDir)) { const fp = path.join(dlDir, f); try { if (Date.now() - fs.statSync(fp).mtimeMs > 3600e3) fs.rmSync(fp, { force: true }); } catch {} }
  const tmp = path.join(dlDir, `tgdl-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const fh = await fs.promises.open(tmp, 'w');
  const t0 = Date.now();
  const senders = await openSenders(info.dcId, Math.min(CONNS, total));
  try {
    if (!senders.length) throw new Error('no download connections');
    let next = 0, done = 0, lastLog = t0;
    const worker = async (sender) => {
      for (;;) {
        const i = next++;
        if (i >= total) return;
        let r;
        for (let a = 1, floods = 0; ; a++) {
          try { r = await sender.send(new Api.upload.GetFile({ location: info.location, offset: bigInt(i * CHUNK), limit: CHUNK })); break; }
          catch (e) {
            // FLOOD_WAIT מטלגרם: מחכים בדיוק את הזמן שנדרש (לא נחשב ככישלון), ואז ממשיכים
            if (e.seconds && floods++ < 60) { a--; await new Promise((res) => setTimeout(res, e.seconds * 1000 + 300)); continue; }
            if (a >= 6) throw e;
            await new Promise((res) => setTimeout(res, 500 * a));
          }
        }
        await fh.write(r.bytes, 0, r.bytes.length, i * CHUNK);
        done++;
        if (Date.now() - lastLog > 15000) { lastLog = Date.now(); console.log(`📥 ${done}/${total}MB (${(done / ((Date.now() - t0) / 1000)).toFixed(1)}MB/s)`); }
      }
    };
    await Promise.all(senders.flatMap((s) => Array.from({ length: PER_CONN }, () => worker(s))));
  } catch (e) {
    fs.promises.rm(tmp, { force: true }).catch(() => {});
    throw e;
  } finally {
    await fh.close().catch(() => {});
    for (const sd of senders) sd.disconnect().catch(() => {});
  }
  const sec = Math.max(1, Math.round((Date.now() - t0) / 1000));
  console.log(`📥 הורד ${Math.round(size / CHUNK)}MB ב-${sec} שניות (${(size / CHUNK / sec).toFixed(1)}MB/s, ${senders.length} חיבורים)`);
  return tmp;
}

// ✂️ קובץ גדול: וואטסאפ דוחה וידאו גדול (BAD_FILE_SIZE כבר ב-~300MB), אבל מקבלת מסמכים גדולים הרבה יותר.
// סולם ניסיונות: 1) הקובץ כולו כמסמך  2) חלקים של 500MB כמסמכים  3) חלקים של 150MB כוידאו (מתנגן בתוך וואטסאפ).
// עוברים לשלב הבא רק אם עוד לא נשלח שום חלק. החיתוך בלי קידוד מחדש (ffmpeg -c copy).
const MAX_SRC = 4 * 1024 ** 3;        // מקור מעל 4GB לא מורידים (דיסק: מקור + חלקים)
const WHOLE_DOC_MAX = 1900 * 1024 * 1024;
const LADDER = [{ mb: 0, doc: true }, { mb: 500, doc: true }, { mb: 150, doc: false }];
const run = (cmd, args) => new Promise((res, rej) => execFile(cmd, args, { maxBuffer: 1 << 26 }, (e, out) => (e ? rej(e) : res(String(out)))));

async function splitFile(src, size, partMB) {
  const dur = Number(String(await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src])).trim());
  if (!(dur > 0)) throw new Error('no duration');
  const n = Math.ceil(size / (partMB * CHUNK));
  const t = Math.ceil((dur / n) * 1.04);  // מרווח קטן: החיתוך נעשה על keyframes
  const dir = path.dirname(src), pre = path.basename(src) + '.part';
  const clean = () => fs.readdirSync(dir).filter((f) => f.startsWith(pre)).forEach((f) => fs.promises.rm(path.join(dir, f), { force: true }).catch(() => {}));
  for (const ext of ['mp4', 'mkv']) {
    try {
      await run('ffmpeg', ['-loglevel', 'error', '-y', '-i', src, ...(ext === 'mp4' ? ['-map', '0:v:0', '-map', '0:a:0?'] : ['-map', '0']),
        '-c', 'copy', '-f', 'segment', '-segment_time', String(t), '-reset_timestamps', '1', '-segment_format', ext === 'mp4' ? 'mp4' : 'matroska', `${src}.part%02d.${ext}`]);
      const parts = fs.readdirSync(dir).filter((f) => f.startsWith(pre) && f.endsWith('.' + ext)).sort().map((f) => path.join(dir, f));
      if (parts.length) return { parts, ext };
    } catch { /* ננסה מיכל אחר */ }
    clean();
  }
  throw new Error('split failed');
}

async function relayBig(send, head, caption, m) {
  const size = Number(m.document.size);
  const mb = Math.round(size / CHUNK);
  if (size > MAX_SRC) return send({ text: `${head}\n❌ הקובץ גדול מדי (${mb}MB, המקסימום ${Math.round(MAX_SRC / CHUNK)}MB) — בחר גרסה קטנה יותר` });
  await send({ text: `${head}\n📥 מוריד קובץ (${mb}MB), זה ייקח כמה דקות…` });
  const tmp = await downloadToFile(m);
  const mime = m.document.mimeType || 'application/octet-stream';
  const srcExt = /mp4|quicktime/i.test(mime) ? 'mp4' : 'other';
  const baseName = (m.file?.name || 'video').replace(/\.[^.]+$/, '');
  const rmAll = (list) => list.forEach((f) => fs.promises.rm(f, { force: true }).catch(() => {}));
  const sendFile = (file, ext, doc, cap, name) => (!doc && ext === 'mp4'
    ? send({ video: { url: file }, caption: cap, mimetype: 'video/mp4' })
    : send({ document: { url: file }, caption: cap, mimetype: ext === 'mp4' ? 'video/mp4' : ext === 'mkv' ? 'video/x-matroska' : mime, fileName: name }));
  let lastErr;
  try {
    for (const step of LADDER) {
      let parts = [tmp], ext = srcExt, own = false;
      if (step.mb) {
        if (size <= step.mb * CHUNK) continue;   // כבר קטן מהחלק — השלב מיותר
        ({ parts, ext } = await splitFile(tmp, size, step.mb)); own = true;
        if (step === LADDER[LADDER.length - 1]) fs.promises.rm(tmp, { force: true }).catch(() => {});  // אין שלב נוסף — המקור כבר לא נחוץ
      } else if (size > WHOLE_DOC_MAX) continue;
      if (parts.length > 1) await send({ text: `${head}\n✂️ הסרטון גדול — שולח ב-${parts.length} חלקים` });
      let sent = 0;
      try {
        for (let i = 0; i < parts.length; i++) {
          const cap = parts.length > 1 ? `${caption}\n📦 חלק ${i + 1}/${parts.length}` : caption;
          await sendFile(parts[i], ext, step.doc, cap, parts.length > 1 ? `${baseName} - חלק ${i + 1}.${ext}` : (m.file?.name || `${baseName}.${ext}`));
          sent++;
          if (own) fs.promises.rm(parts[i], { force: true }).catch(() => {});
        }
        return;
      } catch (e) {
        lastErr = e;
        if (own) rmAll(parts);
        if (sent > 0) throw e;                    // חלק כבר נשלח — לא מתחילים מחדש
        console.warn(`🌉 שלב ${step.mb || 'כולו'}${step.doc ? ' מסמך' : ' וידאו'} נכשל:`, String(e?.message || '').slice(0, 80));
      }
    }
    throw lastErr || new Error('אין שלב מתאים');
  } catch (e) {
    await send({ text: `${head}\n❌ השליחה נכשלה: ${String(e?.message || '').slice(0, 80)}` }).catch(() => {});
    throw e;
  } finally { rmAll([tmp]); }
}

async function relayUser(sock, jid, name, m) {
  const head = `📨 *@${name}*`;
  const body = m.message || '';
  const caption = `${head}${body ? `\n${body}` : ''}${buildOptions(name, m)}`;
  const send = (c) => sock.sendMessage(jid, c);
  if (!m.media) return body ? send({ text: caption }) : null;
  if (m.document && Number(m.document.size) > BIG_FILE && !m.voice && !m.audio && !m.sticker) return relayBig(send, head, caption, m);
  const buf = await client.downloadMedia(m, {});
  if (!buf) return send({ text: caption });
  if (m.photo) return send({ image: buf, caption });
  if (m.voice) { await send({ text: head }); return send({ audio: buf, mimetype: 'audio/ogg; codecs=opus', ptt: true }); }
  if (m.audio) { await send({ text: caption }); return send({ audio: buf, mimetype: m.document?.mimeType || 'audio/mpeg' }); }
  if (m.sticker) return send({ sticker: buf });
  if (m.video || m.gif) return send({ video: buf, caption, mimetype: m.document?.mimeType || 'video/mp4', gifPlayback: !!m.gif });
  if (m.document) return send({ document: buf, caption, mimetype: m.document.mimeType || 'application/octet-stream', fileName: m.file?.name || 'file' });
  return send({ text: caption });
}

async function onUserMessage(event) {
  const m = event.message;
  if (m.out) return;
  const sid = String(m.senderId || '');
  if (!sid) return;
  const map = routes();
  let name = senderNames.get(sid);
  if (name === undefined) {
    const sender = await m.getSender().catch(() => null);
    name = sender?.bot ? String(sender.username || '').toLowerCase() : '';
    senderNames.set(sid, name);
  }
  const target = name && map[name];
  if (!target) return;
  let sock = getSockFn?.();
  for (let i = 0; !sock && i < 12; i++) { await new Promise((r) => setTimeout(r, 5000)); sock = getSockFn?.(); }
  if (!sock) return;
  try { await relayUser(sock, await resolveGroup(sock, target), name, m); } catch (e) { console.warn(`🌉 relay @${name}:`, String(e?.message || '').slice(0, 120)); }
}

async function startUserbot(getSock) {
  getSockFn = getSock;
  if (client || !st.user.session || !apiId()) return;
  const c = new TelegramClient(new StringSession(st.user.session), apiId(), apiHash(), { connectionRetries: 5 });
  await c.connect();
  c.addEventHandler(onUserMessage, new NewMessage({ incoming: true }));
  // הבוט מעדכן את הרשימה במקום (עמוד הבא) — מעבירים רק עריכות שיש בהן כפתורים
  c.addEventHandler((e) => (e.message?.buttons?.length ? onUserMessage(e) : null), new EditedMessage({ incoming: true }));
  client = c;
  console.log(`🌉 חשבון טלגרם אישי מחובר — ${Object.keys(routes()).length} בוטים בניתוב`);
}

// נקרא מ-tg-login.js אחרי התחברות מוצלחת
export function saveUserSession(session) { st.user.session = session; save(); }

// ───────── הכיוון ההפוך: הודעה בקבוצת וואטסאפ מנותבת → הבוט בטלגרם (דרך החשבון האישי) ─────────
// מצטרפים לקבוצות שבניתוב מראש, כדי שנדע לאיזה jid כל קבוצה מתאימה.
async function warmRoutes(getSock) {
  let sock = getSock();
  for (let i = 0; !sock && i < 12; i++) { await new Promise((r) => setTimeout(r, 5000)); sock = getSock(); }
  if (!sock) return;
  for (const target of new Set(Object.values(routes()))) {
    try { await resolveGroup(sock, target); } catch (e) { console.warn('🌉 resolve group:', String(e?.message || '').slice(0, 120)); }
  }
}

// רק בוטים שרשומים ב-"_twoway" (מערך שמות ב-tg-routes.json) מקבלים גם הודעות מהקבוצה
const twoWay = () => { try { return (JSON.parse(fs.readFileSync(ROUTES, 'utf-8'))._twoway || []).map((n) => String(n).replace(/^@/, '').toLowerCase()); } catch { return []; } };
const botsOfGroup = (jid) => Object.entries(routes())
  .filter(([name]) => twoWay().includes(name))
  .filter(([, t]) => (t.endsWith('@g.us') ? t : st.user.jids[t.split('/').pop().split('?')[0]]) === jid)
  .map(([name]) => name);

// הודעות של הבוט עצמו (fromMe) לא מועברות — כך אין לולאה עם מה שהגשר שולח לקבוצה.
export async function forwardGroupToBots(sock, msg) {
  const jid = msg?.key?.remoteJid;
  if (!client || msg.key.fromMe || !jid?.endsWith('@g.us')) return;
  const bots = botsOfGroup(jid);
  if (!bots.length) return;
  const c = normalizeMessageContent(msg.message) || {};
  const text = c.conversation || c.extendedTextMessage?.text || '';
  const media = c.imageMessage || c.videoMessage || c.audioMessage || c.documentMessage;
  if (!text && !media) return;
  let file = null;
  if (media) {
    const buf = await downloadMediaMessage(msg, 'buffer', {}, { reuploadRequest: sock.updateMediaMessage });
    const name = media.fileName || (c.imageMessage ? 'photo.jpg' : c.videoMessage ? 'video.mp4' : c.audioMessage ? 'audio.ogg' : 'file');
    file = new CustomFile(name, buf.length, '', buf);
  }
  for (const bot of bots) {
    try {
      // בחירה מהרשימה: מספר 1–9 / "הבא" / "הקודם" → לוחצים על הכפתור המתאים בבוט
      const p = pending.get(bot);
      const key = text.trim();
      const pick = p && (/^[1-9]$/.test(key) ? p.opts[Number(key) - 1] : p.words[key]);
      if (pick) {
        await sock.sendMessage(jid, { text: `⏳ ${/^[1-9]$/.test(key) ? `בחרת: ${pick.text}` : key}` });
        await p.m.click({ i: pick.i, j: pick.j });
        continue;
      }
      if (file) await client.sendFile(bot, { file, caption: media.caption || '', voiceNote: !!c.audioMessage?.ptt });
      else await client.sendMessage(bot, { message: text });
    } catch (e) { console.warn(`🌉 → @${bot}:`, String(e?.message || '').slice(0, 120)); }
  }
}

// 🤖 הורדה דרך בוטי הורדה בטלגרם (גיבוי כש-yt-dlp חסום ביוטיוב): שולחים את הקישור מהחשבון האישי המחובר,
// מחכים לקובץ שהבוט מחזיר (ולוחצים על כפתור איכות/פורמט אם יש) ומורידים אותו.
// בוטי הורדה שנבדקו בפועל (חינמיים, בלי פרסומות/מנוי). וידאו: fastsaver_bot ו-YTBMusBot/MooMusicBot מציעים כפתורי איכות; שירים: ytbaudiobot מחזיר ישר קובץ.
const list = (v, d) => String(v || d).split(',').map((x) => x.trim().replace(/^@/, '')).filter(Boolean);
const DL_BOTS = (audio, url = '') => (/youtube\.com|youtu\.be/i.test(url)
  ? (audio
    ? list(process.env.TG_DL_BOTS_AUDIO, 'ytbaudiobot,TubeLoadBot,YTBMusBot,fastsaver_bot')
    : list(process.env.TG_DL_BOTS_VIDEO, 'fastsaver_bot,YTBMusBot'))
  : list(process.env.TG_DL_BOTS_OTHER, 'TIKTOKDOWNLOADROBOT,fastsaver_bot'));   // טיקטוק/אינסטגרם/ועוד
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchFromBot(bot, url, audio, maxBytes, timeoutMs) {
  const ent = await client.getEntity(bot);
  const sent = await client.sendMessage(ent, { message: url });
  const prefs = audio ? [/mp3|audio|🎵|🎧|🎶|🔉|m4a/i] : [/480p/, /360p/, /720p/, /240p/, /1080p/, /mp4|video|🎬|📹/i];
  const FAIL = /не удалось|ошибк|failed|unable|couldn.?t|can.?t|error|too (big|large)|שגיאה|נכשל/i;
  // כפתור עם גודל ("720p · 18.1MB") שחורג מהמגבלה — מדלגים
  const fits = (b) => { const mb = /([\d.]+)\s*MB/i.test(b.text || '') ? Number(/([\d.]+)\s*MB/i.exec(b.text)[1]) : 0; return !mb || mb * 1048576 <= maxBytes; };
  let menuId = null, next = 0, failSeen = 0, clickedAt = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    await sleep(2500);
    const msgs = (await client.getMessages(ent, { limit: 10, minId: sent.id })).filter((m) => !m.out).reverse();
    let fails = 0;
    for (const m of msgs) {
      const mime = String(m.document?.mimeType || '');
      if (m.document && /^(video|audio)\//.test(mime)) {
        if (audio ? mime.startsWith('video/') : mime.startsWith('audio/')) continue;   // מחפשים את הסוג המבוקש (בוטים מחזירים לפעמים וידאו+אודיו)
        if (Number(m.document.size) > maxBytes) throw new Error('TOO_BIG');
        const buffer = await client.downloadMedia(m, {});
        if (!buffer || buffer.length < 10000) throw new Error('EMPTY_FILE');
        let title = String(m.file?.name || m.message || '').replace(/\.[^.]+$/, '').split('\n')[0].slice(0, 80);
        if (!title || /^[0-9a-f-]{20,}$/i.test(title) || /^[\u200b\s]*📥?\s*@\w+bot$/i.test(title)) title = audio ? 'song' : 'video';  // שם אקראי / חתימת הבוט — לא שימושי
        return { buffer, title, mime };
      }
      // בוט שדורש הרשמה לערוצים כדי להוריד — לא משתמשים בו (עוברים מיד לבוט הבא)
      if (!m.document && /subscribe|подпиш|obuna|הירשם לערוצ|join (our|the) channel/i.test(m.message || '')) throw new Error('GATED');
      const btns = (m.buttons || []).flat();
      if (btns.length && (menuId === null || menuId === m.id)) {
        menuId = m.id;
        // הכפתורים מתעדכנים (עריכה) — "⏳" = עדיין מכין; לוחצים רק על כפתור מוכן, ובכל קריאה רואים את הגרסה העדכנית
        if (Date.now() - clickedAt > 20000 || !clickedAt) {
          let pick = null;
          for (let i = next; i < prefs.length && !pick; i++) pick = btns.find((b) => prefs[i].test(b.text || '') && fits(b) && !/⏳/.test(b.text || ''));
          if (pick) { clickedAt = Date.now(); next = prefs.findIndex((r) => r.test(pick.text || '')) + 1; await pick.click({}).catch(() => {}); }
          else if (!btns.some((b) => /⏳/.test(b.text || '')) && !clickedAt) throw new Error('NO_FORMAT');
        }
      } else if (!m.document && FAIL.test(m.message || '') && !btns.length) fails++;
    }
    if (fails > failSeen) {   // הבוט דיווח שההורדה נכשלה — מנסים איכות אחרת, ואם אין עוד — עוברים לבוט הבא
      failSeen = fails; clickedAt = 0;
      if (next >= prefs.length) throw new Error('BOT_FAILED');
    }
  }
  throw new Error('TIMEOUT');
}

export async function tgDownload(url, { audio = false, maxMB = 50, timeoutMs = audio ? 45000 : 120000 } = {}) {
  if (!client) throw new Error('TG_NOT_CONNECTED');
  let last = new Error('NO_BOTS');
  for (const bot of DL_BOTS(audio, url)) {
    try { return await fetchFromBot(bot, url, audio, maxMB * 1024 * 1024, timeoutMs); }
    catch (e) { last = e; console.warn(`🤖 בוט הורדה @${bot} נכשל:`, String(e?.message || '').slice(0, 80)); }
  }
  throw last;
}
