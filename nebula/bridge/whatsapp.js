import fs from 'node:fs';
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  downloadMediaMessage,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';
import { config, bareJid, toJid } from './config.js';
import { completeChat } from './opencode.js';

let sock = null;
let started = false;
let restartTimer = null;
let status = config.WHATSAPP_ENABLED ? 'starting' : 'disabled';
let qrDataUrl = '';
let botJid = '';
let lastError = '';
let lastQuestion = '';
let active = null;
let running = false;
const queue = [];
const learnedBots = new Map(); // canonical phone -> real JID we received from
let rr = 0;

// Known LID ↔ phone pairs for the default image bots. Extend with
// IMAGE_BOT_LID_MAP=lid:phone,lid:phone in .env if you use other bots.
const lidToPhone = new Map([
  ['23949492670633', '16508702892'],
  ['70713146904747', '12512765320'],
]);
for (const pair of String(process.env.IMAGE_BOT_LID_MAP || '').split(',')) {
  const [lid, phone] = pair.split(':').map((x) => String(x || '').replace(/\D/g, ''));
  if (lid && phone) lidToPhone.set(lid, phone);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function textOf(msg) {
  return (
    msg.message?.conversation ||
    msg.message?.extendedTextMessage?.text ||
    msg.message?.imageMessage?.caption ||
    msg.message?.videoMessage?.caption ||
    ''
  ).trim();
}

function isGroupJid(jid) {
  return String(jid || '').endsWith('@g.us');
}

function phoneToLid(phone) {
  for (const [lid, p] of lidToPhone) if (p === phone) return lid;
  return '';
}

function phoneForJid(jid) {
  const bare = bareJid(jid);
  if (config.IMAGE_BOT_JIDS.some((x) => bareJid(x) === bare)) return bare;
  return lidToPhone.get(bare) || '';
}

function sendJidFor(phone) {
  const learned = learnedBots.get(phone);
  if (learned) return learned;
  const lid = phoneToLid(phone);
  if (lid) return `${lid}@lid`;
  return `${phone}@s.whatsapp.net`;
}

function isImageBot(jid) {
  const bare = bareJid(jid);
  if (config.IMAGE_BOT_JIDS.some((x) => bareJid(x) === bare)) return true;
  if (config.IMAGE_BOT_LIDS.some((x) => bareJid(x) === bare)) return true;
  if (lidToPhone.has(bare)) return true;
  for (const learned of learnedBots.values()) if (bareJid(learned) === bare) return true;
  return false;
}

function knownTargets() {
  const seen = new Set();
  const out = [];
  for (const raw of config.IMAGE_BOT_JIDS) {
    const phone = bareJid(raw);
    if (!phone || seen.has(phone)) continue;
    seen.add(phone);
    out.push({ phone, jid: sendJidFor(phone) });
  }
  return out;
}

function chooseTarget() {
  const list = knownTargets();
  if (!list.length) return null;
  const t = list[rr % list.length];
  rr += 1;
  return t;
}

function targetCandidates(target) {
  const out = [];
  const learned = learnedBots.get(target.phone);
  if (learned) out.push(learned);
  if (target.jid) out.push(target.jid);
  const lid = phoneToLid(target.phone);
  if (lid) out.push(`${lid}@lid`);
  out.push(`${target.phone}@s.whatsapp.net`);
  return [...new Set(out.filter(Boolean))];
}

async function download(msg, tries = 4) {
  let lastErr = null;
  for (let i = 1; i <= tries; i++) {
    try {
      const buf = await downloadMediaMessage(msg, 'buffer', {});
      if (buf && buf.length > 1500) return buf;
      lastErr = new Error(`מדיה ריקה (${buf?.length || 0} bytes)`);
    } catch (e) {
      lastErr = e;
      await sleep(1500 * i);
    }
  }
  throw lastErr || new Error('הורדת המדיה נכשלה');
}

function finishActive(ok, value) {
  const cur = active;
  if (!cur) return;
  active = null;
  running = false;
  clearTimeout(cur.timer);
  if (ok) cur.resolve(value);
  else cur.reject(value instanceof Error ? value : new Error(String(value || 'שגיאה')));
  pump();
}

function looksLikeQuestion(text) {
  const t = String(text || '');
  return /[?؟]/.test(t) || /אפשר|תרצה|איזה|איזו|מה\s|כמה|איפה|מתי|לפרט|סגנון|בחר|תן לי|האם/i.test(t);
}

function looksLikeFailure(text) {
  return /לא הצלחתי|לא ניתן|לא מצליח|שגיאה|נכשל|חסום|error|failed|unable|cannot|can't/i.test(String(text || ''));
}

async function maybeAnswerQuestion(question) {
  const cur = active;
  if (!cur || !config.IMAGE_BOT_AUTO_ANSWER) return;
  if (cur.answers >= config.IMAGE_BOT_MAX_ANSWERS) return;
  cur.answers += 1;
  lastQuestion = question.slice(0, 400);
  try {
    const { text } = await completeChat({
      messages: [
        {
          role: 'system',
          content: 'You are helping another image-generation bot complete a request. Answer its clarification question briefly and decisively, in the same language it used. Give the visual detail it needs. Do not ask questions back. Output only the answer.',
        },
        {
          role: 'user',
          content: `Original image request: "${cur.prompt}"\nThe image bot asks: "${question}"`,
        },
      ],
      maxTokens: 200,
      temperature: 0.4,
    });
    const answer = (text || '').trim();
    if (!answer || active !== cur) return;
    await sock.sendMessage(cur.target, { text: answer.slice(0, 500) });
    console.log(`🤖 answered image-bot question: ${answer.slice(0, 80)}`);
  } catch (e) {
    console.warn('image-bot auto answer failed:', (e?.message || e).slice?.(0, 120) || e);
  }
}

async function onMessage(msg) {
  try {
    if (!msg?.message || msg.key?.fromMe) return;
    const jid = msg.key?.remoteJid || '';
    if (!jid || isGroupJid(jid)) return;

    const bot = isImageBot(jid);
    const phone = phoneForJid(jid);
    const text = textOf(msg);
    const hasImage = !!(msg.message?.imageMessage || msg.message?.stickerMessage);
    const hasDocImage = !!(msg.message?.documentMessage && String(msg.message.documentMessage.mimetype || '').startsWith('image/'));

    if (bot && phone) {
      learnedBots.set(phone, jid);
      if (active && (!active.targetPhone || phone === active.targetPhone)) {
        // Real JID learned — use it for future sends.
        active.target = jid;
      }
    }

    if (active && (bot || config.IMAGE_BOT_ANY)) {
      const matches = !active.targetPhone || !phone || phone === active.targetPhone;
      if ((hasImage || hasDocImage) && (matches || config.IMAGE_BOT_ANY)) {
        try {
          const buf = await download(msg);
          console.log(`🖼️ image captured from ${jid} (${buf.length} bytes)`);
          finishActive(true, { buffer: buf, prompt: active.prompt, from: jid });
        } catch (e) {
          console.warn('image capture failed:', e?.message?.slice(0, 120));
          finishActive(false, new Error(`הורדת התמונה נכשלה: ${e?.message || e}`));
        }
      } else if (bot && text && matches) {
        console.log(`🤖 image bot says: ${text.slice(0, 100)}`);
        if (looksLikeQuestion(text)) maybeAnswerQuestion(text).catch(() => {});
        else if (looksLikeFailure(text)) finishActive(false, new Error(text.slice(0, 180)));
      }
    }
  } catch (e) {
    console.warn('whatsapp onMessage error:', e?.message?.slice(0, 160));
  }
}

async function resolveBots() {
  if (!sock) return;
  for (const raw of config.IMAGE_BOT_JIDS) {
    try {
      const phone = bareJid(raw);
      const r = await sock.onWhatsApp(phone);
      const found = r?.[0]?.jid;
      if (found) {
        learnedBots.set(phone, found);
        console.log(`🤖 image bot resolved: ${phone} → ${found}`);
      }
    } catch { /* ignore */ }
  }
}

export async function start() {
  if (!config.WHATSAPP_ENABLED) {
    status = 'disabled';
    return;
  }
  if (sock) {
    try { sock.end(); } catch { /* ignore */ }
    sock = null;
  }
  fs.mkdirSync(config.AUTH_DIR, { recursive: true });
  status = 'connecting';
  try {
    const { state, saveCreds } = await useMultiFileAuthState(config.AUTH_DIR);
    let version;
    try {
      const v = await Promise.race([
        fetchLatestBaileysVersion(),
        sleep(8000).then(() => null),
      ]);
      version = v?.version;
    } catch { /* offline */ }

    const s = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: 'silent' }),
      browser: ['Nebula', 'Chrome', '1.0'],
      markOnlineOnConnect: false,
      syncFullHistory: false,
    });
    sock = s;

    s.ev.on('creds.update', saveCreds);

    s.ev.on('connection.update', (update) => {
      const { connection, lastDisconnect, qr } = update;
      if (qr) {
        status = 'qr';
        lastError = '';
        qrDataUrl = '';
        QRCode.toDataURL(qr, { width: 720, margin: 1, color: { dark: '#07070f', light: '#ffffff' } })
          .then((url) => { qrDataUrl = url; })
          .catch(() => {});
        console.log('📱 WhatsApp QR ready — scan from the app or the log.');
      }
      if (connection === 'open') {
        status = 'connected';
        qrDataUrl = '';
        lastError = '';
        botJid = s.user?.id || '';
        console.log(`✅ WhatsApp connected: ${botJid}`);
        resolveBots().catch(() => {});
      }
      if (connection === 'close') {
        const code = lastDisconnect?.error?.output?.statusCode;
        const loggedOut = code === DisconnectReason.loggedOut;
        status = loggedOut ? 'logged_out' : 'disconnected';
        botJid = '';
        lastError = String(lastDisconnect?.error?.message || code || '');
        console.log(`🔌 WhatsApp closed (code=${code ?? '?'})`);
        if (!loggedOut) {
          clearTimeout(restartTimer);
          restartTimer = setTimeout(() => { if (sock === s) start().catch(() => {}); }, 4000);
        }
      }
    });

    s.ev.on('messages.upsert', ({ messages }) => {
      for (const m of messages || []) onMessage(m).catch(() => {});
    });

    started = true;
  } catch (e) {
    status = 'error';
    lastError = e?.message || String(e);
    console.error('WhatsApp start failed:', lastError);
  }
}

export function isReady() {
  return status === 'connected' && !!sock;
}

export function hasImageBot() {
  return knownTargets().length > 0;
}

export function getStatus() {
  return {
    enabled: config.WHATSAPP_ENABLED,
    status,
    ready: isReady(),
    qr: qrDataUrl,
    botJid,
    error: lastError,
    lastQuestion,
    queue: queue.length + (active ? 1 : 0),
    imageBots: knownTargets().map((t) => t.jid),
    active: active ? { prompt: active.prompt.slice(0, 120), answers: active.answers } : null,
  };
}

export function requestImage(prompt) {
  return new Promise((resolve, reject) => {
    if (!isReady()) return reject(new Error('וואטסאפ לא מחובר — סרוק QR בהגדרות'));
    if (!hasImageBot()) return reject(new Error('לא הוגדר בוט תמונות (IMAGE_BOT_JIDS)'));
    queue.push({ prompt: String(prompt || '').slice(0, 1000), resolve, reject, at: Date.now() });
    pump();
  });
}

async function pump() {
  if (running || active) return;
  const job = queue.shift();
  if (!job) return;
  if (Date.now() - job.at > 10 * 60 * 1000) {
    job.reject(new Error('הבקשה התיישנה'));
    return pump();
  }
  running = true;
  const target = chooseTarget();
  if (!target) {
    running = false;
    job.reject(new Error('לא הוגדר בוט תמונות (IMAGE_BOT_JIDS)'));
    return pump();
  }
  const targetPhone = target.phone;
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const promise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (active?.id === id) finishActive(false, new Error('בוט התמונות לא הגיב בזמן'));
    }, config.IMAGE_BOT_TIMEOUT_MS);
    active = { id, target: target.jid, targetPhone, prompt: job.prompt, answers: 0, timer, resolve, reject };
  });

  let sendJid = '';
  let lastErr = null;
  for (const candidate of targetCandidates(target)) {
    try {
      await sock.sendMessage(candidate, { text: job.prompt });
      sendJid = candidate;
      break;
    } catch (e) {
      lastErr = e;
      console.warn(`📤 send to ${candidate} failed: ${(e?.message || e).slice?.(0, 100) || e}`);
    }
  }

  if (!sendJid) {
    finishActive(false, new Error(`שליחה לבוט התמונות נכשלה: ${lastErr?.message || lastErr || 'unknown'}`));
  } else {
    if (active?.id === id) active.target = sendJid;
    console.log(`📤 image request → ${sendJid}: ${job.prompt.slice(0, 80)}`);
  }

  try {
    const result = await promise;
    job.resolve(result);
  } catch (e) {
    job.reject(e);
  }
  await sleep(config.IMAGE_BOT_DELAY_MS);
  pump();
}

export async function sendImageTo(number, buffer, caption = '') {
  if (!isReady()) throw new Error('וואטסאפ לא מחובר');
  const jid = toJid(number);
  if (!jid) throw new Error('מספר טלפון לא תקין');
  const sent = await sock.sendMessage(jid, { image: buffer, caption: String(caption || '').slice(0, 900) });
  return { jid, id: sent?.key?.id || '' };
}

export async function sendTextTo(number, text) {
  if (!isReady()) throw new Error('וואטסאפ לא מחובר');
  const jid = toJid(number);
  if (!jid) throw new Error('מספר טלפון לא תקין');
  const sent = await sock.sendMessage(jid, { text: String(text || '').slice(0, 4000) });
  return { jid, id: sent?.key?.id || '' };
}

export async function logout() {
  try { await sock?.logout(); } catch { /* ignore */ }
  status = 'logged_out';
  qrDataUrl = '';
  botJid = '';
  try { sock?.end(); } catch { /* ignore */ }
  sock = null;
}

export async function resetAuth() {
  try { sock?.end(); } catch { /* ignore */ }
  sock = null;
  await sleep(300);
  try { fs.rmSync(config.AUTH_DIR, { recursive: true, force: true }); } catch { /* ignore */ }
  status = 'starting';
  await start();
}

export function stop() {
  clearTimeout(restartTimer);
  try { sock?.end(); } catch { /* ignore */ }
  sock = null;
  status = 'disabled';
}
