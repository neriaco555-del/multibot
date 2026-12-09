/**
 * 🛒 חיפוש מוצרי AliExpress — בלי מפתח ובלי הרשמה (דף החיפוש הציבורי).
 * מחזיר כותרת + מחיר (₪) + תמונה + קישור.
 *
 * כולל שני מפענחים:
 *  1. JSON מובנה מתוך `window._dida_config_._init_data_` (הכי מדויק).
 *  2. גיבוי: כרטיסי המוצרים ב-HTML (אם העמוד השתנה / JSON לא זמין).
 */
import { config } from './config.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
const SEARCH_ORIGIN = 'https://www.aliexpress.com';
const CURRENCY_COOKIE = 'aep_usuc_f=site=glo&c_tp=ILS&region=IL&b_locale=he_IL';

function unesc(s) {
  return String(s || '')
    .replace(/&#x27;/g, "'").replace(/&#39;/g, "'").replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/<!--.*?-->/g, '').replace(/\s+/g, ' ')
    .trim();
}

function cleanTitle(s) {
  return unesc(s)
    .replace(/[\u200e\u200f\u200b\u200c\u200d\ufeff]/g, '')
    .replace(/\s*[\-–—]\s*AliExpress.*$/i, '')
    .slice(0, 180)
    .trim();
}

function asNumber(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(/[^\d.,-]/g, '').replace(/,/g, '.'));
  return Number.isFinite(n) ? n : null;
}

function formatPrice(value, currency = 'ILS') {
  const n = asNumber(value);
  if (n === null) return '—';
  const num = n >= 100 ? Math.round(n).toString() : n.toFixed(2).replace(/\.00$/, '');
  if (String(currency).toUpperCase() === 'ILS') return `₪${num}`;
  return `${num} ${String(currency || '').toUpperCase()}`.trim();
}

function normalizeImage(url) {
  let s = unesc(url);
  if (!s) return '';
  if (s.startsWith('//')) s = `https:${s}`;
  else if (s.startsWith('http://')) s = `https://${s.slice(7)}`;
  // AliExpress sometimes wraps a JPG/PNG in a resized .avif/.webp suffix.
  // WhatsApp לא אוהב AVIF — מחזירים את הקובץ המקורי (JPG/PNG).
  const m = s.match(/^(.*\.(?:jpe?g|png|webp))_\d+x\d+[^/]*$/i);
  if (m) s = m[1];
  s = s.replace(/\.avif(?:$|\?)/i, '.jpg');
  return s;
}

function mapProduct(node, currencyHint = 'ILS') {
  try {
    const id = String(node?.productId || node?.productID || node?.id || '').match(/\d{8,}/)?.[0] || '';
    if (!id) return null;

    const title = cleanTitle(
      node?.title?.displayTitle ||
      node?.title?.seoTitle ||
      node?.title?.title ||
      node?.title ||
      node?.subject ||
      ''
    );
    if (!title || title.length < 5) return null;

    const prices = node?.prices || node?.price || {};
    const sale = prices?.salePrice || prices?.sale_price || prices;
    const original = prices?.originalPrice || prices?.original_price || null;
    const currency = String(sale?.currencyCode || original?.currencyCode || prices?.currencyCode || currencyHint || 'ILS').toUpperCase();

    let value = asNumber(sale?.minPrice);
    if (value === null) value = asNumber(sale?.maxPrice);
    if (value === null) value = asNumber(sale?.cent != null ? Number(sale.cent) / 100 : null);
    if (value === null) value = asNumber(original?.minPrice);
    if (value === null) value = asNumber(original?.cent != null ? Number(original.cent) / 100 : null);

    const img = normalizeImage(
      node?.image?.imgUrl ||
      node?.image?.url ||
      node?.productImage?.imgUrl ||
      node?.productDetail?.imageUrl ||
      node?.imgUrl ||
      ''
    );

    const direct = String(node?.productDetailUrl || node?.productUrl || node?.url || '');
    const url = /\/item\/\d+/.test(direct) ? direct : `${SEARCH_ORIGIN}/item/${id}.html`;

    return {
      id,
      title,
      price: formatPrice(value, currency),
      priceValue: value,
      currency,
      originalPrice: formatPrice(original?.minPrice ?? original?.cent / 100, currency),
      img,
      url,
    };
  } catch {
    return null;
  }
}

/** מוציא את ה-JSON המובנה של AliExpress מתוך ה-HTML (עם ספירת סוגריים בטוחה). */
function extractInitData(html) {
  const marker = /_dida_config_\._init_data_\s*=\s*/.exec(html);
  if (!marker) return null;
  let start = marker.index + marker[0].length;
  while (start < html.length && /\s/.test(html[start])) start++;
  if (html[start] !== '{') return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/** אוסף מוצרים מתוך עץ ה-JSON (כל אובייקט שיש בו productId + prices). */
function collectProducts(node, out, seen, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 14) return;
  if (Array.isArray(node)) {
    for (const item of node) collectProducts(item, out, seen, depth + 1);
    return;
  }
  const p = mapProduct(node);
  if (p && !seen.has(p.id)) {
    seen.add(p.id);
    out.push(p);
  }
  for (const value of Object.values(node)) {
    if (value && typeof value === 'object') collectProducts(value, out, seen, depth + 1);
  }
}

/** גיבוי: פירוש כרטיסי HTML (אם ה-JSON השתנה או חסר). */
function parseCardProducts(html, limit = 60) {
  const out = [];
  const seen = new Set();
  const chunks = html.split(/<div[^>]+data-TTICheck[^>]*>/i).slice(1);
  const candidates = chunks.length ? chunks : html.split(/<a\s/).slice(1);
  for (const raw of candidates) {
    try {
      const block = raw.slice(0, 20000);
      if (!/search-card-item|search-item-card-wrapper|productId/i.test(block)) continue;

      const href = (block.match(/href="([^"]+)"/) || [])[1] || '';
      const id = (
        href.match(/\/item\/(\d+)\.html/) ||
        href.match(/productIds=(\d+)/) ||
        block.match(/"productId"\s*:\s*"(\d+)"/) ||
        []
      )[1];
      if (!id || seen.has(id)) continue;

      const title = cleanTitle(
        (block.match(/<h3[^>]*>([\s\S]{5,300}?)<\/h3>/i) || [])[1] ||
        (block.match(/\btitle="([^"]{5,300})"/i) || [])[1] ||
        (block.match(/"displayTitle"\s*:\s*"([^"]+)"/) || [])[1] ||
        ''
      );
      if (!title) continue;

      const priceRaw =
        (block.match(/aria-label="([^"]*₪[^"]*)"/) || [])[1] ||
        (block.match(/aria-label="([^"]*ILS[^"]*)"/) || [])[1] ||
        (block.match(/"salePrice"\s*:\s*\{[^}]*?"minPrice"\s*:\s*([\d.]+)/) || [])[1] ||
        '';
      const priceValue = priceRaw
        ? asNumber((priceRaw.match(/[\d.,]+/) || [])[0])
        : asNumber((block.match(/"salePrice"\s*:\s*\{[^}]*?"minPrice"\s*:\s*([\d.]+)/) || [])[1]);

      const img = normalizeImage(
        (block.match(/<img[^>]+src="([^"]+)"/i) || [])[1] ||
        (block.match(/"imgUrl"\s*:\s*"([^"]+)"/) || [])[1] ||
        ''
      );

      seen.add(id);
      out.push({
        id,
        title,
        price: formatPrice(priceValue, 'ILS'),
        priceValue,
        currency: 'ILS',
        originalPrice: '—',
        img,
        url: `${SEARCH_ORIGIN}/item/${id}.html`,
      });
      if (out.length >= limit) break;
    } catch {}
  }
  return out;
}

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

async function fetchSearchPage(q, page = 1) {
  const url = new URL(`${SEARCH_ORIGIN}/w/wholesale-${encodeURIComponent(String(q).replace(/\s+/g, '-'))}.html`);
  url.searchParams.set('searchText', q);
  if (page > 1) url.searchParams.set('page', String(page));
  const res = await fetch(url, {
    headers: {
      'User-Agent': UA,
      'Accept-Language': 'he-IL,he;q=0.9,en;q=0.8',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Cookie': CURRENCY_COOKIE,
      'Referer': `${SEARCH_ORIGIN}/`,
    },
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`ALIEXPRESS ${res.status}`);
  const html = await res.text();
  if (/captcha|punish|slide to verify|unusual traffic/i.test(html.slice(0, 6000))) {
    throw new Error('ALIEXPRESS CAPTCHA');
  }
  return html;
}

/**
 * חיפוש מוצרים. מחזיר מערך של {id,title,price,priceValue,currency,img,url}.
 * opts.page — עמוד תוצאות (ברירת מחדל 1).
 */
export async function searchProducts(query, limit = 5, opts = {}) {
  const q = String(query || '').trim().slice(0, 80);
  if (q.length < 2) throw new Error('חיפוש קצר מדי');
  const page = Math.max(1, Math.min(5, parseInt(opts.page, 10) || 1));
  const wanted = Math.max(1, Math.min(60, parseInt(limit, 10) || 5));

  const html = await fetchSearchPage(q, page);
  const out = [];
  const seen = new Set();

  const data = extractInitData(html);
  if (data) collectProducts(data, out, seen);

  if (out.length < wanted) {
    for (const p of parseCardProducts(html, 60)) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        out.push(p);
      }
    }
  }

  const usable = out.filter((p) => p && p.id && p.title);
  if (!usable.length) throw new Error('לא נמצאו מוצרים — נסה מילים אחרות');
  return usable.slice(0, wanted);
}

/**
 * בוחר מוצר אקראי עד תקרת מחיר (₪ כברירת מחדל).
 * מנסה כמה שאילתות/עמודים, מסנן לפי מחיר ומעדיף מוצרים שלא נשלחו לאחרונה.
 */
export async function findRandomDeal({
  queries = [],
  maxPrice = 50,
  excludeIds = [],
  attempts = 4,
  perQuery = 40,
} = {}) {
  const cap = Math.max(1, Number(maxPrice) || 50);
  const exclude = new Set((excludeIds || []).map((x) => String(x)));
  const list = shuffle((queries || []).filter(Boolean));
  if (!list.length) list.push('גאדג׳טים', 'home gadgets');
  const pool = [];
  const seen = new Set();
  const errors = [];

  for (let i = 0; i < Math.min(attempts, list.length); i++) {
    const q = list[i];
    const page = Math.random() < 0.72 ? 1 : 2;
    try {
      const items = await searchProducts(q, perQuery, { page });
      for (const p of items) {
        if (!p || !p.id || seen.has(p.id)) continue;
        if (exclude.has(p.id)) continue;
        if (!Number.isFinite(Number(p.priceValue))) continue;
        const value = Number(p.priceValue);
        if (value <= 0 || value > cap) continue;
        seen.add(p.id);
        pool.push({ ...p, searchQuery: q });
      }
    } catch (e) {
      errors.push(`${q}: ${e?.message || e}`);
    }
    if (pool.length >= 12) break;
  }

  // אם כל התוצאות היו "כבדות" — ניסיון אחרון עם שאילתת חירום רחבה.
  if (!pool.length && !list.includes('מוצרים זולים')) {
    try {
      const items = await searchProducts('מוצרים זולים', perQuery, { page: 1 });
      for (const p of items) {
        if (!p || !p.id || seen.has(p.id) || exclude.has(p.id)) continue;
        const value = Number(p.priceValue);
        if (!Number.isFinite(value) || value <= 0 || value > cap) continue;
        seen.add(p.id);
        pool.push({ ...p, searchQuery: 'מוצרים זולים' });
      }
    } catch (e) {
      errors.push(`מוצרים זולים: ${e?.message || e}`);
    }
  }

  if (!pool.length) {
    const detail = errors.length ? ` (${errors.slice(0, 2).join(' · ')})` : '';
    throw new Error(`לא נמצא מוצר עד ₪${cap}${detail}`);
  }

  return pool[Math.floor(Math.random() * pool.length)];
}

/** עיטוף קישור במזהה שותפים — כשיהיה (כרגע מחזיר כמו שהוא). */
export function affiliateUrl(url) {
  const tag = (config.ALI_TAG || '').trim();
  if (!tag || !url.includes('aliexpress.com')) return url;
  try {
    const u = new URL(url);
    u.searchParams.set('aff_fcid', tag);
    return u.toString();
  } catch {
    return url;
  }
}
