/**
 * 🛒 בוט דילים — AliExpress
 *
 * שולח מוצר אקראי שעלותו עד תקרת מחיר (ברירת מחדל ₪50)
 * לקבוצות WhatsApp שנבחרו מראש. הבחירה נשמרת ב-deals-targets.json
 * ומצב/הגדרות ב-deals-config.json + deals-state.json.
 *
 * הפקודות (בקבוצת הניהול):
 *   !דילים            — מצב + עזרה
 *   !דילים שלח        — שליחה עכשיו
 *   !דילים בדיקה      — תצוגה מקדימה לבדיקה (לא נשלח לקבוצות)
 *   !דילים בחר        — רשימת קבוצות לבחירה (עמודים)
 *   !דילים בחר 3      — סימון/ביטול קבוצה מספר 3
 *   !דילים עמוד 2     — מעבר לעמוד הבא
 *   !דילים הוסף <טקסט> / הסר <טקסט> / נקה
 *   !דילים הפעל / כבה / מחיר 50
 */
import fs from 'node:fs';
import sharp from 'sharp';
import { config } from './config.js';
import { findRandomDeal, affiliateUrl } from './aliexpress.js';

const CFG_PATH = new URL('./deals-config.json', import.meta.url);
const TARGETS_PATH = new URL('./deals-targets.json', import.meta.url);
const STATE_PATH = new URL('./deals-state.json', import.meta.url);
const STORE_PATH = new URL('./bot-store.json', import.meta.url);
const LIVE_PATH = new URL('./live-groups.json', import.meta.url);

const DEFAULT_TARGET = '120363412153181245@g.us'; // קונים בזול עלי אקספרס

const DEFAULT_CFG = {
  enabled: true,
  maxPrice: 50,
  intervalMinutes: 240,
  maxPerDay: 2,
  activeHours: [9, 23],
  queries: [
    'גאדג׳טים לבית',
    'אביזרים לטלפון',
    'מוצרי מטבח',
    'צעצועים',
    'אביזרי רכב',
    'ארגון הבית',
    'אלקטרוניקה זולה',
    'מתנות',
    'כלי עבודה',
    'ספורט',
    'יופי',
    'חיות מחמד',
    'home gadgets',
    'phone accessories',
    'kitchen gadgets',
    'cool gadgets',
    'car accessories',
    'pet accessories',
  ],
  header: '🛒 *מצאתי לכם דיל משתלם!*',
  footer: (config.ALI_TAG || '').trim()
    ? '🔗 קישור שותפים — הקנייה שלך תומכת בנו ❤️'
    : '🔗 קישור ישיר למוצר',
  sendDelayMs: 2500,
};

const GROUP_PAGE_SIZE = 12;
const BOT_PREFIX = config.BOT_PREFIX || '!';

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    return fallback;
  }
}

function writeJson(file, value) {
  try {
    fs.writeFileSync(file, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function cleanText(s, max = 500) {
  return String(s || '')
    .replace(/[\u200e\u200f\u200b\u200c\u200d\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function clamp(n, min, max, fallback) {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function formatNis(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  return `₪${v >= 100 ? Math.round(v) : v.toFixed(2).replace(/\.00$/, '')}`;
}

/* ---------- הגדרות ---------- */

export function loadDealsConfig() {
  const raw = readJson(CFG_PATH, {}) || {};
  const cfg = { ...DEFAULT_CFG, ...raw };

  cfg.enabled = cfg.enabled !== false;
  cfg.maxPrice = clamp(cfg.maxPrice, 1, 5000, 50);
  cfg.intervalMinutes = clamp(cfg.intervalMinutes, 15, 1440, 240);
  cfg.maxPerDay = Math.round(clamp(cfg.maxPerDay, 1, 20, 2));
  cfg.sendDelayMs = clamp(cfg.sendDelayMs, 1000, 15000, 2500);

  if (!Array.isArray(cfg.activeHours) || cfg.activeHours.length < 2) cfg.activeHours = [9, 23];
  cfg.activeHours = [
    Math.round(clamp(cfg.activeHours[0], 0, 23, 9)),
    Math.round(clamp(cfg.activeHours[1], 0, 24, 23)),
  ];

  if (!Array.isArray(cfg.queries)) cfg.queries = DEFAULT_CFG.queries.slice();
  cfg.queries = [...new Set(cfg.queries.map((q) => cleanText(q, 60)).filter(Boolean))].slice(0, 40);
  if (!cfg.queries.length) cfg.queries = DEFAULT_CFG.queries.slice();

  cfg.header = cleanText(cfg.header, 120);
  cfg.footer = cleanText(cfg.footer, 180);
  return cfg;
}

export function saveDealsConfig(patch = {}) {
  const cur = loadDealsConfig();
  const next = { ...cur, ...(patch && typeof patch === 'object' ? patch : {}) };
  writeJson(CFG_PATH, next);
  return loadDealsConfig();
}

/* ---------- קבוצות יעד ---------- */

let targetsCache = { at: 0, mtime: -1, value: null };

export function getDealTargets() {
  try {
    const st = fs.statSync(TARGETS_PATH);
    if (targetsCache.value && targetsCache.mtime === st.mtimeMs && Date.now() - targetsCache.at < 15000) {
      return targetsCache.value;
    }
    const raw = readJson(TARGETS_PATH, null);
    let targets = null;
    let enabled = true;
    if (raw && Array.isArray(raw.targets)) {
      enabled = raw.enabled !== false;
      targets = raw.targets;
    }
    if (!targets) targets = [DEFAULT_TARGET];
    const value = {
      enabled,
      targets: [...new Set(targets.map((s) => String(s || '').trim()).filter((s) => s.endsWith('@g.us')))].slice(0, 80),
    };
    targetsCache = { at: Date.now(), mtime: st.mtimeMs, value };
    return value;
  } catch {
    return { enabled: true, targets: [DEFAULT_TARGET] };
  }
}

export function saveDealTargets(patch = {}) {
  const cur = getDealTargets();
  const enabled = patch.enabled !== undefined ? patch.enabled !== false : cur.enabled;
  const targets = Array.isArray(patch.targets) ? patch.targets : cur.targets;
  const value = {
    enabled,
    targets: [...new Set(targets.map((s) => String(s || '').trim()).filter((s) => s.endsWith('@g.us')))].slice(0, 80),
    at: Date.now(),
  };
  writeJson(TARGETS_PATH, value);
  targetsCache = { at: Date.now(), mtime: -1, value: { enabled: value.enabled, targets: value.targets } };
  return value;
}

export function isDealTarget(jid) {
  const j = String(jid || '');
  if (!j.endsWith('@g.us')) return false;
  return getDealTargets().targets.includes(j);
}

/* ---------- מצב ---------- */

function loadState() {
  const raw = readJson(STATE_PATH, {}) || {};
  return {
    dayKey: typeof raw.dayKey === 'string' ? raw.dayKey : '',
    dayCount: Number(raw.dayCount) || 0,
    lastPostAt: Number(raw.lastPostAt) || 0,
    lastTryAt: Number(raw.lastTryAt) || 0,
    recentIds: Array.isArray(raw.recentIds) ? raw.recentIds.map(String).slice(0, 150) : [],
    lastProduct: raw.lastProduct && typeof raw.lastProduct === 'object' ? raw.lastProduct : null,
    lastError: typeof raw.lastError === 'string' ? raw.lastError.slice(0, 250) : '',
  };
}

function saveState(s) {
  writeJson(STATE_PATH, s);
}

/* ---------- זמן (לפי ישראל) ---------- */

const dayFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit',
});
const hourFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jerusalem', hour: '2-digit', hour12: false,
});

function nowLocal() {
  const d = new Date();
  const hour = Number(hourFmt.format(d)) % 24;
  return { dayKey: dayFmt.format(d), hour: Number.isFinite(hour) ? hour : d.getHours() };
}

function inActiveHours(hour, [start, end]) {
  if (start === 0 && end === 24) return true;
  if (start <= end) return hour >= start && hour < end;
  return hour >= start || hour < end;
}

function resetDayIfNeeded(state, today) {
  if (state.dayKey !== today) {
    state.dayKey = today;
    state.dayCount = 0;
  }
}

/* ---------- בחירת מוצר והודעה ---------- */

function composeCaption(product, cfg) {
  const title = cleanText(product.title, 140);
  const lines = [];
  if (cfg.header) lines.push(cfg.header);
  lines.push(`*${title}*`);
  lines.push(`💰 מחיר: *${product.price}*  (עד ${formatNis(cfg.maxPrice)})`);
  if (product.originalPrice && product.originalPrice !== '—') lines.push(`🏷️ מחיר מקורי: ${product.originalPrice}`);
  lines.push(`🔗 ${affiliateUrl(product.url)}`);
  if (cfg.footer) lines.push(cfg.footer);
  return lines.join('\n').slice(0, 1024);
}

async function pickProduct(cfg, state) {
  let lastError = null;
  // לפעמים AliExpress מחזיר עמוד "ריק" או מוצרים בלי מחיר — ניסיון חוזר עם שאילתות אחרות.
  for (let round = 0; round < 3; round++) {
    try {
      const product = await findRandomDeal({
        queries: cfg.queries,
        maxPrice: cfg.maxPrice,
        excludeIds: state.recentIds,
        attempts: 4,
        perQuery: 40,
      });
      if (product) return product;
    } catch (e) {
      lastError = e;
    }
    if (round < 2) await new Promise((r) => setTimeout(r, 1500 + round * 1500));
  }
  throw lastError || new Error(`לא נמצא מוצר עד ₪${cfg.maxPrice}`);
}

async function deliverDeal(sock, jid, product, caption, imageBuffer = null) {
  if (imageBuffer) {
    try {
      await sock.sendMessage(jid, { image: imageBuffer, caption });
      return true;
    } catch (e) {
      console.warn(`🛒 deal image fail ${jid}:`, (e?.message || '').slice(0, 100));
    }
  }
  await sock.sendMessage(jid, { text: caption });
  return true;
}

/** מוריד את תמונת המוצר וממיר ל-JPEG (WhatsApp לא תמיד מקבל AVIF/WebP). */
export async function dealImageBuffer(product) {
  if (!product?.img) return null;
  try {
    const res = await fetch(product.img, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
        'Accept': 'image/avif,image/webp,image/jpeg,image/png,*/*;q=0.8',
        'Referer': 'https://www.aliexpress.com/',
      },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`IMG ${res.status}`);
    const raw = Buffer.from(await res.arrayBuffer());
    if (raw.length < 500) throw new Error('IMG too small');
    return await sharp(raw).resize({ width: 1200, withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
  } catch (e) {
    console.warn('🛒 deal image download fail:', (e?.message || '').slice(0, 120));
    return null;
  }
}

function loadMutedGroups() {
  try {
    const store = readJson(STORE_PATH, {}) || {};
    const muted = new Set();
    for (const [jid, gd] of Object.entries(store.groups || {})) {
      if (gd && gd.botMutedUntil && Date.now() < Number(gd.botMutedUntil)) muted.add(jid);
    }
    return muted;
  } catch {
    return new Set();
  }
}

/* ---------- שליחה ---------- */

let dealsBusy = false;

/**
 * שולח דיל אחד עכשיו.
 * force=true — מתעלם ממרווח/מכסה/שעות (עדיין מכבד בחירת קבוצות).
 * dryRun=true — רק בונה מוצר והודעה, לא שולח ולא מעדכן מצב.
 */
export async function sendDealNow(sock, { force = false, dryRun = false, targets = null } = {}) {
  if (!sock && !dryRun) return { ok: false, error: 'הבוט לא מחובר' };
  const cfg = loadDealsConfig();
  const targetInfo = getDealTargets();
  const list = Array.isArray(targets)
    ? targets.filter((j) => String(j).endsWith('@g.us'))
    : targetInfo.targets;

  if (!list.length) return { ok: false, error: `לא נבחרו קבוצות — ${BOT_PREFIX}דילים בחר` };

  const state = loadState();
  const { dayKey, hour } = nowLocal();
  resetDayIfNeeded(state, dayKey);

  if (!force && !dryRun) {
    if (!cfg.enabled || targetInfo.enabled === false) return { ok: false, error: 'בוט הדילים כבוי' };
    if (!inActiveHours(hour, cfg.activeHours)) {
      return { ok: false, error: `מחוץ לשעות הפעילות (${cfg.activeHours[0]}:00-${cfg.activeHours[1]}:00)` };
    }
    if (state.dayCount >= cfg.maxPerDay) {
      return { ok: false, error: `הגעת למכסה היומית (${cfg.maxPerDay})` };
    }
    if (state.lastPostAt && Date.now() - state.lastPostAt < cfg.intervalMinutes * 60000) {
      const left = Math.ceil((cfg.intervalMinutes * 60000 - (Date.now() - state.lastPostAt)) / 60000);
      return { ok: false, error: `המרווח טרם עבר — בעוד ${left} דק׳` };
    }
  }

  let product;
  try {
    product = await pickProduct(cfg, state);
  } catch (e) {
    state.lastTryAt = Date.now();
    state.lastError = String(e?.message || e).slice(0, 250);
    saveState(state);
    return { ok: false, error: state.lastError };
  }

  const caption = composeCaption(product, cfg);
  if (dryRun) {
    return { ok: true, dryRun: true, product, caption, text: caption, targets: list };
  }

  const muted = loadMutedGroups();
  const imageBuffer = await dealImageBuffer(product);
  const sent = [];
  const failed = [];
  const skipped = [];
  for (const jid of list) {
    if (muted.has(jid)) {
      skipped.push(jid);
      continue;
    }
    try {
      await deliverDeal(sock, jid, product, caption, imageBuffer);
      sent.push(jid);
      console.log(`🛒 deal sent -> ${jid} | ${product.price} | ${product.title.slice(0, 60)}`);
    } catch (e) {
      failed.push(jid);
      console.warn(`🛒 deal fail ${jid}:`, (e?.message || '').slice(0, 120));
    }
    if (list.length > 1) await new Promise((r) => setTimeout(r, cfg.sendDelayMs));
  }

  if (sent.length) {
    state.dayCount += 1;
    state.lastPostAt = Date.now();
    state.lastTryAt = Date.now();
    state.lastError = '';
    state.recentIds = [...new Set([product.id, ...state.recentIds])].slice(0, 150);
    state.lastProduct = {
      id: product.id,
      title: product.title.slice(0, 160),
      price: product.price,
      url: product.url,
      img: product.img,
      at: Date.now(),
    };
    saveState(state);
  } else {
    state.lastTryAt = Date.now();
    state.lastError = failed.length ? 'כל השליחות נכשלו' : 'כל הקבוצות מושתקות';
    saveState(state);
  }

  return {
    ok: sent.length > 0,
    sent: sent.length,
    total: list.length,
    failed: failed.length,
    skippedMuted: skipped.length,
    product,
    caption,
    text: caption,
    error: sent.length ? undefined : state.lastError,
  };
}

/** נקרא מה-scheduler כל דקה. שולח רק כשעבר מרווח, בתוך שעות ובמכסה. */
export async function dealsTick(sock) {
  if (dealsBusy || !sock) return;
  const cfg = loadDealsConfig();
  const targetInfo = getDealTargets();
  if (!cfg.enabled || targetInfo.enabled === false || !targetInfo.targets.length) return;

  const { dayKey, hour } = nowLocal();
  if (!inActiveHours(hour, cfg.activeHours)) return;

  const state = loadState();
  const todayCount = state.dayKey === dayKey ? state.dayCount : 0;
  if (todayCount >= cfg.maxPerDay) return;
  if (state.lastPostAt && Date.now() - state.lastPostAt < cfg.intervalMinutes * 60000) return;

  // לא לנסות שוב כל דקה אם AliExpress נכשל/חסם
  if (state.lastTryAt && Date.now() - state.lastTryAt < 10 * 60000) return;

  dealsBusy = true;
  try {
    const res = await sendDealNow(sock, { force: true });
    if (res.ok) {
      console.log(`🛒 deals tick: ${res.sent}/${res.total} groups | ${res.product?.price || ''} | ${res.product?.title?.slice(0, 60) || ''}`);
    } else {
      console.warn(`🛒 deals tick fail: ${res.error || 'unknown'}`);
    }
  } catch (e) {
    console.warn('🛒 deals tick error:', (e?.message || '').slice(0, 150));
  } finally {
    dealsBusy = false;
  }
}

/** תצוגה מקדימה לפאנל — בלי שליחה. */
export async function previewDeal() {
  const cfg = loadDealsConfig();
  const state = loadState();
  const product = await pickProduct(cfg, state);
  return { ok: true, product, caption: composeCaption(product, cfg) };
}

/* ---------- סטטוס וקבוצות ---------- */

export function dealsStatus() {
  const cfg = loadDealsConfig();
  const targetInfo = getDealTargets();
  const state = loadState();
  const { dayKey } = nowLocal();
  const todayCount = state.dayKey === dayKey ? state.dayCount : 0;
  const nextAt = state.lastPostAt ? state.lastPostAt + cfg.intervalMinutes * 60000 : 0;
  return {
    ...cfg,
    targetsEnabled: targetInfo.enabled !== false,
    targets: targetInfo.targets,
    targetCount: targetInfo.targets.length,
    todayCount,
    lastPostAt: state.lastPostAt,
    lastTryAt: state.lastTryAt,
    nextEligibleAt: nextAt,
    lastProduct: state.lastProduct,
    lastError: state.lastError,
  };
}

/** רשימת הקבוצות החיות (מטמון שנכתב ע"י refreshLiveGroups). */
function readLiveGroups() {
  const raw = readJson(LIVE_PATH, null);
  if (!Array.isArray(raw)) return null;
  const list = raw
    .filter((g) => g && String(g.jid || '').endsWith('@g.us'))
    .map((g) => {
      const jid = String(g.jid);
      return {
        jid,
        subject: cleanText(g.subject || '', 80),
        size: Number(g.size) || 0,
        announce: !!g.announce,
      };
    });
  return list.length ? list : null;
}

let liveBusy = false;

/**
 * מרענן את רשימת הקבוצות שהבוט באמת נמצא בהן — פעם ב-6 שעות.
 * חשוב: קבוצות שנשארו בסטור ההיסטורי אבל הבוט כבר לא חבר בהן לא יופיעו לבחירה.
 */
export async function refreshLiveGroups(sock, { force = false } = {}) {
  if (!sock || liveBusy) return;
  try {
    const st = fs.statSync(LIVE_PATH);
    if (!force && Date.now() - st.mtimeMs < 6 * 3600 * 1000) return;
  } catch {}
  liveBusy = true;
  try {
    const all = await sock.groupFetchAllParticipating();
    const arr = Object.values(all || {})
      .filter((g) => g?.id && String(g.id).endsWith('@g.us'))
      .map((g) => ({
        jid: g.id,
        subject: cleanText(g.subject || '', 80),
        announce: !!g.announce,
        size: g.participants?.length || 0,
        at: Date.now(),
      }))
      .sort((a, b) => String(a.subject).localeCompare(String(b.subject), 'he'));
    writeJson(LIVE_PATH, arr);
    console.log(`🛒 live groups refreshed: ${arr.length}`);
  } catch (e) {
    console.warn('🛒 live groups refresh fail:', (e?.message || '').slice(0, 120));
  } finally {
    liveBusy = false;
  }
}

/** כל הקבוצות שהבוט חבר בהן — לבחירה בפאנל/בפקודה. */
export function listGroups() {
  const live = readLiveGroups();
  const store = readJson(STORE_PATH, {}) || {};
  const map = new Map();

  if (live) {
    for (const g of live) map.set(g.jid, g.subject || '');
  } else {
    // גיבוי כשאין עדיין מטמון חי — מהסטור ההיסטורי
    for (const [jid, k] of Object.entries(store.knownGroups || {})) {
      if (jid.endsWith('@g.us')) map.set(jid, cleanText(k?.subject || '', 80));
    }
    for (const [jid, g] of Object.entries(store.groups || {})) {
      if (!jid.endsWith('@g.us')) continue;
      if (!map.has(jid) || (!map.get(jid) && g?.subject)) map.set(jid, cleanText(g.subject || '', 80));
    }
  }

  // יעדים שנבחרו בעבר תמיד מוצגים — גם אם הבוט כבר לא חבר בהם — כדי שאפשר להסירם.
  for (const jid of getDealTargets().targets) {
    if (!map.has(jid)) {
      const subj = store.knownGroups?.[jid]?.subject || store.groups?.[jid]?.subject || '';
      map.set(jid, cleanText(subj, 80));
    }
  }

  return [...map.entries()]
    .map(([jid, subject]) => ({ jid, subject: subject || jid }))
    .sort((a, b) => String(a.subject).localeCompare(String(b.subject), 'he'));
}

function statusText() {
  const s = dealsStatus();
  const last = s.lastPostAt ? new Date(s.lastPostAt).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' }) : 'אף פעם';
  const next = s.nextEligibleAt && s.nextEligibleAt > Date.now()
    ? new Date(s.nextEligibleAt).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' })
    : 'עכשיו';
  const lastProduct = s.lastProduct?.title
    ? `\nמוצר אחרון: ${cleanText(s.lastProduct.title, 80)} (${s.lastProduct.price || ''})`
    : '';
  const err = s.lastError ? `\n⚠️ שגיאה אחרונה: ${s.lastError}` : '';
  return `🛒 *בוט הדילים — AliExpress*

מצב: ${s.enabled ? 'פעיל ✅' : 'כבוי ⛔'}
תקרת מחיר: *${formatNis(s.maxPrice)}*
קבוצות נבחרות: *${s.targetCount}*
נשלח היום: *${s.todayCount}/${s.maxPerDay}*
מרווח: ${s.intervalMinutes} דק׳ · שעות: ${String(s.activeHours[0]).padStart(2, '0')}:00-${String(s.activeHours[1]).padStart(2, '0')}:00
שליחה אחרונה: ${last}
הבא בתור: ${next}${lastProduct}${err}

━━━━━━━━━━━━━━
• *${BOT_PREFIX}דילים שלח* — שליחת דיל עכשיו
• *${BOT_PREFIX}דילים בדיקה* — תצוגה מקדימה
• *${BOT_PREFIX}דילים בחר* — בחירת קבוצות
• *${BOT_PREFIX}דילים הפעל / כבה*
• *${BOT_PREFIX}דילים מחיר 50*
• *${BOT_PREFIX}דילים רשימה* — הקבוצות שנבחרו`;
}

function helpText() {
  return `🛒 *פקודות בוט הדילים*

*${BOT_PREFIX}דילים* — מצב
*${BOT_PREFIX}דילים שלח* — שליחת דיל אקראי עכשיו לכל הקבוצות שנבחרו
*${BOT_PREFIX}דילים בדיקה* — מוצר לדוגמה (לא נשלח לקבוצות)
*${BOT_PREFIX}דילים בחר* — רשימת קבוצות עם מספרים
*${BOT_PREFIX}דילים בחר 3* — סימון/ביטול קבוצה 3
*${BOT_PREFIX}דילים עמוד 2* — מעבר לעמוד
*${BOT_PREFIX}דילים רענן* — רענון רשימת הקבוצות מוואטסאפ
*${BOT_PREFIX}דילים הוסף <שם>* — הוספת קבוצה
*${BOT_PREFIX}דילים הסר <שם>* — הסרת קבוצה
*${BOT_PREFIX}דילים נקה* — ניקוי כל הקבוצות
*${BOT_PREFIX}דילים הפעל* / *${BOT_PREFIX}דילים כבה*
*${BOT_PREFIX}דילים מחיר 50* — שינוי תקרת מחיר
*${BOT_PREFIX}דילים רשימה* — הקבוצות שנבחרו

⚠️ שליחה לקבוצות מתבצעת רק אחרי בחירה מפורשת.`;
}

function groupsPageText(page = 1) {
  const all = listGroups();
  const pages = Math.max(1, Math.ceil(all.length / GROUP_PAGE_SIZE));
  const p = Math.max(1, Math.min(pages, parseInt(page, 10) || 1));
  const start = (p - 1) * GROUP_PAGE_SIZE;
  const slice = all.slice(start, start + GROUP_PAGE_SIZE);
  const selected = new Set(getDealTargets().targets);
  const lines = slice.map((g, i) => {
    const n = start + i + 1;
    return `${n}. ${selected.has(g.jid) ? '✅' : '⬜'} ${cleanText(g.subject, 46)}`;
  });
  const nav = [];
  if (p > 1) nav.push(`${BOT_PREFIX}דילים עמוד ${p - 1}`);
  if (p < pages) nav.push(`${BOT_PREFIX}דילים עמוד ${p + 1}`);
  return `🛒 *בחירת קבוצות לדילים*  (עמוד ${p}/${pages})

${lines.join('\n') || 'אין קבוצות'}

נבחרו: *${selected.size}* מתוך ${all.length}
• לסימון/ביטול: *${BOT_PREFIX}דילים בחר <מספר>*
${nav.length ? `• ניווט: ${nav.join(' · ')}` : ''}`;
}

function findGroupByQuery(query) {
  const q = cleanText(query, 80).toLowerCase();
  if (!q) return [];
  const digits = q.replace(/\D/g, '');
  const all = listGroups();
  return all.filter((g) => {
    if (String(g.subject).toLowerCase().includes(q)) return true;
    if (digits.length >= 5 && g.jid.includes(digits)) return true;
    return false;
  });
}

function toggleGroup(index) {
  const all = listGroups();
  const i = parseInt(index, 10) - 1;
  if (!Number.isFinite(i) || i < 0 || i >= all.length) return { ok: false, error: 'מספר קבוצה לא קיים' };
  const g = all[i];
  const cur = getDealTargets();
  const set = new Set(cur.targets);
  let added = false;
  if (set.has(g.jid)) set.delete(g.jid);
  else { set.add(g.jid); added = true; }
  saveDealTargets({ targets: [...set] });
  return { ok: true, group: g, added, index: i + 1, count: set.size };
}

function addGroupByQuery(query) {
  const matches = findGroupByQuery(query);
  if (!matches.length) return { ok: false, error: 'לא נמצאה קבוצה מתאימה' };
  if (matches.length > 1) {
    const all = listGroups();
    const nums = matches.slice(0, 10).map((g) => {
      const n = all.findIndex((x) => x.jid === g.jid) + 1;
      return `${n}. ${cleanText(g.subject, 50)}`;
    });
    return { ok: false, error: `נמצאו כמה קבוצות — בחר מספר:\n${nums.join('\n')}` };
  }
  const g = matches[0];
  const cur = getDealTargets();
  const set = new Set(cur.targets);
  set.add(g.jid);
  saveDealTargets({ targets: [...set] });
  return { ok: true, group: g, added: true, count: set.size };
}

function removeGroupByQuery(query) {
  const matches = findGroupByQuery(query);
  if (!matches.length) return { ok: false, error: 'לא נמצאה קבוצה מתאימה' };
  if (matches.length > 1) {
    const all = listGroups();
    const nums = matches.slice(0, 10).map((g) => {
      const n = all.findIndex((x) => x.jid === g.jid) + 1;
      return `${n}. ${cleanText(g.subject, 50)}`;
    });
    return { ok: false, error: `נמצאו כמה קבוצות — בחר מספר:\n${nums.join('\n')}` };
  }
  const g = matches[0];
  const cur = getDealTargets();
  const set = new Set(cur.targets);
  set.delete(g.jid);
  saveDealTargets({ targets: [...set] });
  return { ok: true, group: g, added: false, count: set.size };
}

function selectedGroupsText() {
  const selected = new Set(getDealTargets().targets);
  const all = listGroups();
  const byJid = new Map(all.map((g) => [g.jid, g.subject]));
  const lines = [...selected].map((jid, i) => `${i + 1}. ${cleanText(byJid.get(jid) || jid, 60)}`);
  return `🛒 *קבוצות הדילים שנבחרו* (${selected.size})\n\n${lines.join('\n') || `אין קבוצות — ${BOT_PREFIX}דילים בחר`}`;
}

/**
 * מטפל בפקודות !דילים. מחזיר true אם הפקודה טופלה.
 * מיועד להיקרא רק אחרי בדיקת הרשאת ניהול.
 */
export async function handleDealsCommand({ sock, remoteJid, text, prefix = '!', msg = null } = {}) {
  const raw = cleanText(text, 1200);
  const m = raw.match(/^(דילים|דיל|deals)(?:\s+([\s\S]*))?$/i);
  if (!m) return false;
  const arg = cleanText(m[2] || '', 800);
  const reply = async (t) => {
    try { await sock.sendMessage(remoteJid, { text: String(t).slice(0, 4000) }); } catch {}
  };

  if (!arg || /^(סטטוס|מצב|status)$/i.test(arg)) {
    await reply(statusText());
    return true;
  }
  if (/^(עזרה|help|\?)$/i.test(arg)) {
    await reply(helpText());
    return true;
  }
  if (/^(שלח|עכשיו|send)$/i.test(arg)) {
    await reply(`🔎 מחפש מוצר אקראי עד ${formatNis(loadDealsConfig().maxPrice)}...`);
    const r = await sendDealNow(sock, { force: true });
    if (!r.ok) {
      await reply(`⚠️ ${r.error || 'השליחה נכשלה'}`);
      return true;
    }
    await reply(`✅ נשלח דיל ל-*${r.sent}/${r.total}* קבוצות.\n*${cleanText(r.product?.title, 90)}*\n💰 ${r.product?.price || ''}\n🔗 ${r.product?.url || ''}${r.skippedMuted ? `\n🔇 דולגו ${r.skippedMuted} קבוצות מושתקות` : ''}`);
    return true;
  }
  if (/^(בדיקה|תצוגה|preview)$/i.test(arg)) {
    await reply(`🔎 מביא מוצר לדוגמה (לא נשלח לקבוצות)...`);
    try {
      const r = await sendDealNow(sock, { dryRun: true });
      if (!r.ok) { await reply(`⚠️ ${r.error || 'לא נמצא מוצר'}`); return true; }
      const caption = `🧪 *תצוגה מקדימה — לא נשלח לקבוצות*\n\n${r.caption}`;
      let sent = false;
      const img = await dealImageBuffer(r.product);
      if (img) {
        try { await sock.sendMessage(remoteJid, { image: img, caption }); sent = true; } catch {}
      }
      if (!sent) await reply(caption);
    } catch (e) {
      await reply(`⚠️ ${e?.message || e}`);
    }
    return true;
  }
  if (/^(הפעל|on)$/i.test(arg)) {
    saveDealsConfig({ enabled: true });
    await reply(`🛒 בוט הדילים *הופעל* ✅\nנשלח לקבוצות: ${getDealTargets().targets.length}`);
    return true;
  }
  if (/^(כבה|off)$/i.test(arg)) {
    saveDealsConfig({ enabled: false });
    await reply(`🛒 בוט הדילים *כובה* ⛔`);
    return true;
  }
  if (/^(רשימה|list|קבוצות)$/i.test(arg)) {
    await reply(selectedGroupsText());
    return true;
  }
  if (/^(רענן|refresh|סרוק)$/i.test(arg)) {
    await reply('🔄 מרענן את רשימת הקבוצות מוואטסאפ...');
    await refreshLiveGroups(sock, { force: true });
    await reply(`✅ נמצאו *${listGroups().length}* קבוצות. לשליחה: *${BOT_PREFIX}דילים בחר*`);
    return true;
  }
  if (/^(נקה|clear)$/i.test(arg)) {
    saveDealTargets({ targets: [] });
    await reply('🧹 כל הקבוצות הוסרו מבחירת הדילים.');
    return true;
  }
  if (/^(בחר|select)$/i.test(arg)) {
    await reply(groupsPageText(1));
    return true;
  }
  {
    const mPage = arg.match(/^(?:עמוד|page)\s+(\d+)$/i);
    if (mPage) {
      await reply(groupsPageText(mPage[1]));
      return true;
    }
  }
  {
    const mSel = arg.match(/^(?:בחר|select)\s+(\d+)$/i);
    if (mSel) {
      const r = toggleGroup(mSel[1]);
      if (!r.ok) { await reply(`⚠️ ${r.error}`); return true; }
      await reply(`${r.added ? '✅ נוסף' : '➖ הוסר'}: *${cleanText(r.group.subject, 60)}*\nנבחרו: *${r.count}*`);
      const page = Math.floor((r.index - 1) / GROUP_PAGE_SIZE) + 1;
      await reply(groupsPageText(page));
      return true;
    }
  }
  {
    const mPrice = arg.match(/^(?:מחיר|price)\s+([\d.,]+)$/i);
    if (mPrice) {
      const n = clamp(String(mPrice[1]).replace(',', '.'), 1, 5000, 50);
      saveDealsConfig({ maxPrice: n });
      await reply(`💰 תקרת המחיר עודכנה ל-*${formatNis(n)}*`);
      return true;
    }
  }
  {
    const mAdd = arg.match(/^(?:הוסף|add)\s+([\s\S]+)$/i);
    if (mAdd) {
      const r = addGroupByQuery(mAdd[1]);
      await reply(r.ok ? `✅ נוסף: *${cleanText(r.group.subject, 60)}*\nנבחרו: *${r.count}*` : `⚠️ ${r.error}`);
      return true;
    }
  }
  {
    const mDel = arg.match(/^(?:הסר|remove|delete)\s+([\s\S]+)$/i);
    if (mDel) {
      const r = removeGroupByQuery(mDel[1]);
      await reply(r.ok ? `➖ הוסר: *${cleanText(r.group.subject, 60)}*\nנבחרו: *${r.count}*` : `⚠️ ${r.error}`);
      return true;
    }
  }

  await reply(helpText());
  return true;
}
