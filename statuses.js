// 📲 מערכת סטטוסים: מעלה לסטטוס של הבוט סרטונים קצרים חדשים מערוצי יוטיוב שהוגדרו (STATUS_CHANNELS).
import fs from 'node:fs';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { downloadYouTubeVideo, ytDlpProxy } from './aimedia.js';
import { ilNow, isShabbat } from './shorts.js';
import { loadStatusCfg, makePlan, subscriberJids, NOW_FLAG } from './status-config.js';

const exec = promisify(execFile);
const STATE = new URL('./status-state.json', import.meta.url);
const AUD = new URL('./status-audience.json', import.meta.url);
const channelUrl = (c) => { const t = c.trim().replace(/\/$/, ''); return /^https?:/.test(t) ? t : `https://www.youtube.com/${t.startsWith('@') ? t : '@' + t}`; };

const load = (f, d) => { try { return { ...d, ...JSON.parse(fs.readFileSync(f, 'utf-8')) }; } catch { return d; } };
let st = load(STATE, { sent: [], done: {}, rr: 0 });
let aud = load(AUD, { jids: {} }); // אנשי קשר שנאספו: jid -> 1
const saveSt = () => { try { fs.writeFileSync(STATE, JSON.stringify(st)); } catch {} };
const saveAud = () => { try { fs.writeFileSync(AUD, JSON.stringify(aud)); } catch {} };

const isUserJid = (j) => /@(s\.whatsapp\.net|lid)$/.test(String(j || ''));

/** אוסף אנשי קשר של הבוט מאירועי וואטסאפ (סנכרון ראשוני + עדכונים). */
export function attachStatusAudience(sock) {
  const add = (arr) => {
    let n = 0;
    for (const c of arr || []) {
      const j = c?.phoneNumber || c?.jid || c?.id;
      if (isUserJid(j) && !aud.jids[j]) { aud.jids[j] = 1; n++; }
    }
    if (n) saveAud();
  };
  sock.ev.on('contacts.upsert', add);
  sock.ev.on('contacts.update', add);
  sock.ev.on('messaging-history.set', ({ contacts }) => add(contacts));
}

// וואטסאפ דוחה (שגיאה 400) רשימת נמענים שמכילה מזהי @lid — לכן ממירים אותם למספר טלפון לפי lid-map.json, ומוותרים על מה שאין לו מיפוי
const LIDMAP = new URL('./lid-map.json', import.meta.url);
const loadLidMap = () => { try { return JSON.parse(fs.readFileSync(LIDMAP, 'utf-8')) || {}; } catch { return {}; } };

async function buildAudience(sock) {
  const lm = loadLidMap();
  const set = new Set();
  const add = (j) => {
    if (!isUserJid(j)) return;
    const [user, server] = String(j).split('@');
    const num = user.split(':')[0];
    if (server === 'lid') { if (lm[num]) set.add(`${lm[num]}@s.whatsapp.net`); return; }
    set.add(`${num}@s.whatsapp.net`);
  };
  const subsOnly = loadStatusCfg().audienceMode === 'subscribers';
  subscriberJids().forEach(add);               // מי שנרשם בפרטי
  if (!subsOnly) Object.keys(aud.jids).forEach(add);
  if (!subsOnly) try { // + חברי כל הקבוצות שהבוט נמצא בהן
    const all = await sock.groupFetchAllParticipating();
    for (const g of Object.values(all || {})) for (const p of g.participants || []) {
      // מעדיפים מספר טלפון; אם יש רק lid — ממירים
      add(p.phoneNumber || p.jid || p.id); if (p.id && p.id !== (p.phoneNumber || p.jid)) add(p.id);
    }
  } catch {}
  const me = String(sock.user?.id || '').split(':')[0].split('@')[0];
  if (me) set.add(`${me}@s.whatsapp.net`);
  return [...set];
}

async function ytBin() {
  return [`${os.homedir()}/.local/bin/yt-dlp`, '/usr/local/bin/yt-dlp', '/usr/bin/yt-dlp'].find((x) => fs.existsSync(x)) || 'yt-dlp';
}
const proxyArgs = () => ytDlpProxy();

// מחזיר [{ id, dur }] — האורך מגיע ישר מהרשימה (בלי בקשה לכל סרטון: yt-dlp חסום ביוטיוב מהשרת). בלשונית shorts אין אורך, אבל כולם עד 60 שניות.
async function listIds(channel) {
  const bin = await ytBin();
  for (const tab of ['shorts', 'videos']) {
    try {
      const { stdout } = await exec(bin, ['--flat-playlist', '--no-warnings', '--print', '%(id)s|%(duration)s', '--playlist-end', '60', ...proxyArgs(), `${channel}/${tab}`], { timeout: 90000, maxBuffer: 8 * 1024 * 1024 });
      const items = stdout.split('\n').map((x) => x.trim()).filter(Boolean).map((l) => {
        const [id, d] = l.split('|'); const n = Number(d);
        return { id, dur: n > 0 ? n : (tab === 'shorts' ? 60 : 0) };
      }).filter((x) => x.id);
      if (items.length) return items;
    } catch {}
  }
  return [];
}
async function durationOf(id) {
  try {
    const { stdout } = await exec(await ytBin(), ['--skip-download', '--no-warnings', '--print', 'duration', ...proxyArgs(), `https://www.youtube.com/watch?v=${id}`], { timeout: 60000 });
    return Number(stdout.trim()) || 0;
  } catch { return 0; }
}

// יומן העלאות אחרונות (מוצג בפאנל הניהול)
const logPost = (o) => { st.log = [...(st.log || []), { at: Date.now(), ...o }].slice(-30); saveSt(); };

async function postOne(sock) {
  const cfg = loadStatusCfg();
  const CHANNELS = cfg.channels.map(channelUrl);
  const MAX_SEC = cfg.maxSeconds;
  if (!CHANNELS.length) { console.log('📲 אין ערוצים מוגדרים לסטטוסים'); return false; }
  for (let i = 0; i < CHANNELS.length; i++) {
    const ch = CHANNELS[(st.rr + i) % CHANNELS.length];
    const ids = (await listIds(ch)).filter((x) => !st.sent.includes(x.id));
    let tried = 0;
    for (const { id, dur: listed } of ids) {
      if (tried >= 6) break;
      tried++;
      const dur = listed || await durationOf(id);
      if (!dur || dur > MAX_SEC) { st.sent.push(id); continue; } // ארוך מדי/לא ידוע — מדלגים ולא חוזרים אליו
      try {
        const dl = await downloadYouTubeVideo(`https://www.youtube.com/watch?v=${id}`, 16);
        const list = await buildAudience(sock);
        await sock.sendMessage('status@broadcast', { video: dl.buffer, mimetype: 'video/mp4' }, { statusJidList: list });
        st.sent = [...st.sent, id].slice(-3000);
        st.rr = (st.rr + i + 1) % CHANNELS.length;
        saveSt();
        logPost({ ok: true, id, ch: ch.split('/').pop(), audience: list.length });
        console.log(`📲 סטטוס הועלה: ${id} (${ch.split('/').pop()}) לקהל של ${list.length}`);
        return true;
      } catch (e) {
        logPost({ ok: false, id, ch: ch.split('/').pop(), err: String(e?.message || '').slice(0, 100) });
        console.warn('📲 status fail:', id, String(e?.message || '').slice(0, 100));
      }
    }
  }
  saveSt();
  logPost({ ok: false, err: 'אין סרטון חדש מתאים (קצר מספיק) בערוצים' });
  console.log('📲 אין סרטון חדש מתאים (קצר מספיק) בערוצים');
  return false;
}

const fmtMin = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const ilMinute = () => +new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', minute: '2-digit' }).format(new Date());

let timer = null; let busy = false;
export function startStatuses(getSock) {
  if (timer) return;
  const tick = async () => {
    if (busy) return;
    const sock = getSock(); if (!sock) return;
    const cfg = loadStatusCfg();
    if (!cfg.enabled && !fs.existsSync(NOW_FLAG)) return;
    busy = true;
    try {
      if (fs.existsSync(NOW_FLAG)) { fs.rmSync(NOW_FLAG, { force: true }); await postOne(sock); return; }
      const now = ilNow();
      if (isShabbat(now)) return;
      // שעות אקראיות: תוכנית חדשה בכל יום (או כשההגדרות השתנו); מעלים כשמגיעה שעה מתוכננת, ושעה שפוספסה ביותר מ-90 דקות מדלגים
      const key = `${cfg.perDay}-${cfg.from}-${cfg.to}`;
      if (!st.plan || st.plan.date !== now.date || st.plan.key !== key) {
        st.plan = { date: now.date, key, t: makePlan(cfg.perDay, cfg.from, cfg.to), done: [] };
        saveSt();
        console.log(`📲 תוכנית סטטוסים להיום: ${st.plan.t.map(fmtMin).join(', ')}`);
      }
      const nowMin = now.hour * 60 + ilMinute();
      const i = st.plan.t.findIndex((t, k) => !st.plan.done.includes(k) && nowMin >= t);
      if (i >= 0) {
        st.plan.done.push(i);
        saveSt();
        if (nowMin - st.plan.t[i] <= 90) await postOne(sock);
      }
    } catch (e) { console.warn('📲 statuses tick:', String(e?.message || '').slice(0, 120)); }
    finally { busy = false; }
  };
  setTimeout(tick, 20000);
  timer = setInterval(tick, 60000);
  { const c = loadStatusCfg(); console.log(`📲 מערכת סטטוסים פעילה: ${c.channels.length} ערוצים, ${c.perDay} ביום בין ${c.from}:00 ל-${c.to}:00 (שעות אקראיות)${c.enabled ? '' : ' (מושבתת)'}`); }
}
