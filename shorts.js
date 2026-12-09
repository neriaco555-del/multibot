// 📺 קבוצת שורטים: הבוט שותק לגמרי ורק שולח פעמיים ביום שורט מערוץ יוטיוב.
import fs from 'node:fs';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { downloadYouTubeVideo, ytDlpProxy } from './aimedia.js';

const FILE = new URL('./shorts-state.json', import.meta.url);
const GROUP_URL = (process.env.SHORTS_GROUP_URL || 'https://chat.whatsapp.com/DbjaRJs9MmZ5C0MrhkoDco').trim();
const GROUP_CODE = GROUP_URL.split('/').pop().split('?')[0];
const CHANNEL = (process.env.SHORTS_CHANNEL || 'https://www.youtube.com/@Haravrefael').replace(/\/$/, '');
const HOURS = (process.env.SHORTS_HOURS || '10,19').split(',').map((x) => parseInt(x, 10)).filter((n) => n >= 0 && n <= 23);

let st = { jid: '', sent: [], done: {} };
try { st = { ...st, ...JSON.parse(fs.readFileSync(FILE, 'utf-8')) }; } catch {}
const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(st)); } catch {} };

export const isShortsGroup = (jid) => !!st.jid && String(jid || '') === st.jid;

export function ilNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: +p.hour, wd: p.weekday };
}
// שבת: שישי אחרי 15:00 עד מוצ"ש 20:00 — לא שולחים
export const isShabbat = ({ wd, hour }) => (wd === 'Fri' && hour >= 15) || (wd === 'Sat' && hour < 20);

async function ensureGroup(sock) {
  if (!st.jid) {
    const info = await sock.groupGetInviteInfo(GROUP_CODE);
    st.jid = info.id;
    save();
  }
  const meta = await sock.groupMetadata(st.jid).catch(() => null);
  if (meta && !st.logged) {
    st.logged = true;
    const me = String(sock.user?.id || '').split(':')[0].split('@')[0];
    const mine = (meta.participants || []).find((p) => [p.id, p.phoneNumber, p.jid].some((x) => String(x || '').split('@')[0].split(':')[0] === me || String(x || '').split('@')[0].split(':')[0] === String(sock.user?.lid || '').split(':')[0].split('@')[0]));
    console.log(`📺 group "${meta.subject}" announce=${meta.announce} restrict=${meta.restrict} members=${(meta.participants || []).length} botIn=${!!mine} botAdmin=${mine?.admin || 'no'}`);
  }
  if (!meta) {
    await sock.groupAcceptInvite(GROUP_CODE);
    console.log('📺 הבוט הצטרף לקבוצת השורטים');
  }
}

async function listShorts() {
  const bin = [`${os.homedir()}/.local/bin/yt-dlp`, '/usr/local/bin/yt-dlp', '/usr/bin/yt-dlp'].find((x) => fs.existsSync(x)) || 'yt-dlp';
  const args = ['--flat-playlist', '--no-warnings', '-j', '--playlist-end', '500'];
  args.push(...ytDlpProxy());
  const { stdout } = await promisify(execFile)(bin, [...args, `${CHANNEL}/shorts`], { timeout: 90000, maxBuffer: 16 * 1024 * 1024 });
  return stdout.split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter((v) => v?.id);
}

async function sendOne(sock) {
  const all = await listShorts();
  if (!all.length) throw new Error('no shorts found');
  const fresh = all.filter((v) => !st.sent.includes(v.id));
  if (!fresh.length) { console.log('📺 אין שורטים חדשים שלא נשלחו — לא שולח כלום'); return false; } // אף פעם לא שולחים אותו שורט פעמיים
  for (const v of fresh.slice(0, 4)) {
    try {
      const dl = await downloadYouTubeVideo(`https://www.youtube.com/shorts/${v.id}`, 50);
      await sock.sendMessage(st.jid, { video: dl.buffer, mimetype: 'video/mp4' }); // בלי כיתוב — שום טקסט
      st.sent = [...st.sent.filter((x) => x !== v.id), v.id].slice(-3000);
      save();
      console.log(`📺 שורט נשלח: ${v.id}`);
      return true;
    } catch (e) {
      console.warn('📺 short fail:', v.id, String(e?.message || '').slice(0, 100));
    }
  }
  return false;
}

let timer = null;
let busy = false;
export function startShorts(getSock) {
  if (timer) return;
  const tick = async () => {
    if (busy) return;
    const sock = getSock();
    if (!sock) return;
    busy = true;
    try {
      await ensureGroup(sock);
      // שליחה ידנית לבדיקה: יוצרים את הקובץ shorts-now בתיקיית הבוט
      const NOW_FLAG = new URL('./shorts-now', import.meta.url);
      if (fs.existsSync(NOW_FLAG)) { fs.rmSync(NOW_FLAG, { force: true }); await sendOne(sock); return; }
      const now = ilNow();
      if (isShabbat(now)) return;
      for (const h of HOURS) {
        const key = `${now.date}-${h}`;
        if (now.hour >= h && now.hour < h + 3 && !st.done[key]) {
          st.done[key] = 1; // מסמנים מראש — בלי שליחה כפולה
          for (const k of Object.keys(st.done)) if (!k.startsWith(now.date)) delete st.done[k];
          save();
          await sendOne(sock);
          break;
        }
      }
    } catch (e) {
      console.warn('📺 shorts tick:', String(e?.message || '').slice(0, 120));
    } finally {
      busy = false;
    }
  };
  setTimeout(tick, 15000);
  timer = setInterval(tick, 60 * 1000);
}
