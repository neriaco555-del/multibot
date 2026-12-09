// 📲 הגדרות ומצב מערכת הסטטוסים — קובץ קל משותף לבוט (statuses.js) ולפאנל הניהול (שני תהליכים נפרדים, מתקשרים דרך קבצים).
import fs from 'node:fs';

const CFG = new URL('./status-config.json', import.meta.url);
const STATE = new URL('./status-state.json', import.meta.url);
const AUD = new URL('./status-audience.json', import.meta.url);
const SUBS = new URL('./status-subscribers.json', import.meta.url);
export const NOW_FLAG = new URL('./status-now', import.meta.url);

const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf-8')); } catch { return d; } };
const csv = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);
const int = (v, d, mn, mx) => Math.max(mn, Math.min(mx, parseInt(v, 10) || d));

/** הגדרות בתוקף: ערכי .env הם ברירת מחדל, וקובץ ההגדרות (מהפאנל) גובר עליהם. נקרא מחדש בכל בדיקה — בלי הפעלה מחדש.
 *  ההעלאות בשעות אקראיות: perDay סטטוסים ביום, בתוך חלון השעות from–to. */
export function loadStatusCfg() {
  const f = readJson(CFG, {});
  const channels = Array.isArray(f.channels) ? f.channels.map((s) => String(s || '').trim()).filter(Boolean) : csv(process.env.STATUS_CHANNELS);
  const from = int(f.from ?? process.env.STATUS_FROM, 9, 0, 23);
  const to = int(f.to ?? process.env.STATUS_TO, 22, 1, 24);
  return {
    enabled: f.enabled !== false,
    channels,
    perDay: int(f.perDay ?? process.env.STATUS_PER_DAY, 3, 1, 12),
    from,
    to: to > from ? to : Math.min(24, from + 1),
    signup: f.signup !== false,                                   // רישום אוטומטי לסטטוס למי שכותב לבוט בפרטי
    audienceMode: f.audienceMode === 'subscribers' ? 'subscribers' : 'all', // all = מנויים + אנשי קשר + חברי קבוצות; subscribers = רק מנויים
    maxSeconds: int(f.maxSeconds ?? process.env.STATUS_MAX_SECONDS, 90, 10, 300),
  };
}

/** תוכנית יום: perDay שעות אקראיות (בדקות מחצות) בחלון from–to, עם רווח מינימלי ביניהן ושוני בין יום ליום */
export function makePlan(perDay, from, to, rnd = Math.random) {
  const lo = from * 60, hi = to * 60;
  const gap = Math.min(60, Math.floor((hi - lo) / (perDay * 2)));
  for (let tries = 0; tries < 200; tries++) {
    const t = Array.from({ length: perDay }, () => lo + Math.floor(rnd() * (hi - lo))).sort((x, y) => x - y);
    if (t.every((v, i) => i === 0 || v - t[i - 1] >= gap)) return t;
  }
  return Array.from({ length: perDay }, (_, i) => Math.round(lo + ((i + 0.5) * (hi - lo)) / perDay)); // גיבוי: פיזור שווה
}

// 📝 מנויי סטטוס: subs = רשומים, blocked = ביקשו הסרה (לא נרשמים שוב אוטומטית), welcomed = קיבלו הודעת ברוך-הבא (פעם אחת בלבד), hourly = מונה הודעות ברוך-הבא
export const loadSubs = () => ({ subs: {}, blocked: {}, welcomed: {}, hourly: { at: 0, n: 0 }, ...readJson(SUBS, {}) });
export const saveSubs = (d) => { try { fs.writeFileSync(SUBS, JSON.stringify(d)); } catch {} };
export const subscriberJids = () => Object.keys(loadSubs().subs);

export function saveStatusCfg(patch) {
  const cur = loadStatusCfg();
  const next = { ...cur };
  if (patch.enabled !== undefined) next.enabled = patch.enabled !== false;
  if (Array.isArray(patch.channels)) next.channels = patch.channels.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 30);
  if (patch.perDay !== undefined) next.perDay = int(patch.perDay, 3, 1, 12);
  if (patch.from !== undefined) next.from = int(patch.from, 9, 0, 23);
  if (patch.to !== undefined) next.to = int(patch.to, 22, 1, 24);
  if (next.to <= next.from) next.to = Math.min(24, next.from + 1);
  if (patch.signup !== undefined) next.signup = patch.signup !== false;
  if (patch.audienceMode !== undefined) next.audienceMode = patch.audienceMode === 'subscribers' ? 'subscribers' : 'all';
  if (patch.maxSeconds !== undefined) next.maxSeconds = Math.max(10, Math.min(300, Number(patch.maxSeconds) || 90));
  fs.writeFileSync(CFG, JSON.stringify(next, null, 1));
  return next;
}

/** מצב להצגה בפאנל: הגדרות + כמה הועלו, גודל קהל, ההעלאות האחרונות */
export function statusStatus() {
  const st = readJson(STATE, {});
  return {
    ...loadStatusCfg(),
    subscribers: Object.keys(loadSubs().subs).length,
    blocked: Object.keys(loadSubs().blocked).length,
    subList: Object.entries(loadSubs().subs).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 40).map(([j, v]) => ({ num: j.split('@')[0], name: v.name || '', at: v.at || 0 })),
    sentCount: (st.sent || []).length,
    audience: Object.keys(readJson(AUD, { jids: {} }).jids || {}).length,
    log: (st.log || []).slice(-8).reverse(),
    pending: fs.existsSync(NOW_FLAG),
    plan: st.plan && st.plan.date ? { date: st.plan.date, times: st.plan.t, done: st.plan.done } : null,
  };
}
