/**
 * ⭐ רמות — סטיקר לכל עליית רמה.
 *
 * הסטיקרים שהבעלים שולח נשמרים בתיקייה `stickers/levels/` לצד הבוט:
 *   • קובץ לפי מספר הרמה: `5.webp` (או .png/.jpg) — לשדרוג נקודתי
 *   • `map.json` — מיפוי טווחים: { "1-9": "start.webp", "10-24": "mid.webp" }
 *   • אם אין קובץ מתאים — הבוט מייצר סטיקר מקורי עם מספר הרמה.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const DIR = fileURLToPath(new URL('./stickers/levels/', import.meta.url));
const A = ['png', 'jpg', 'jpeg', 'webp'];

let mapCache = null;
let mapAt = 0;

function mapJson() {
  if (mapCache && Date.now() - mapAt < 60 * 1000) return mapCache;
  try {
    mapCache = JSON.parse(fs.readFileSync(path.join(DIR, 'map.json'), 'utf-8')) || {};
  } catch {
    mapCache = {};
  }
  mapAt = Date.now();
  return mapCache;
}

function findFile(base) {
  for (const ext of A) {
    const p = path.join(DIR, `${base}.${ext}`);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

let generatedCache = new Map();

/** סטיקר לפי רמה — קובץ של הבעלים, או סטיקר שנוצר בקוד */
export async function levelSticker(level) {
  const lv = Math.max(1, Math.round(Number(level) || 1));

  const direct = findFile(String(lv));
  if (direct) return toWebp(fs.readFileSync(direct));

  for (const [key, file] of Object.entries(mapJson())) {
    const m = String(key).match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if (m && lv >= Number(m[1]) && lv <= Number(m[2])) {
      const p = path.join(DIR, String(file));
      if (fs.existsSync(p)) return toWebp(fs.readFileSync(p));
    }
    if (String(key) === String(lv)) {
      const p = path.join(DIR, String(file));
      if (fs.existsSync(p)) return toWebp(fs.readFileSync(p));
    }
  }

  if (generatedCache.has(lv)) return generatedCache.get(lv);
  const hue = (lv * 37) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <defs>
      <radialGradient id="g" cx="50%" cy="35%" r="75%">
        <stop offset="0%" stop-color="hsl(${hue}, 90%, 62%)"/>
        <stop offset="100%" stop-color="hsl(${(hue + 40) % 360}, 85%, 32%)"/>
      </radialGradient>
    </defs>
    <rect width="512" height="512" fill="url(#g)"/>
    <circle cx="256" cy="256" r="196" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="10"/>
    <text x="256" y="300" font-family="Arial, Helvetica, sans-serif" font-size="${lv > 99 ? 150 : lv > 9 ? 190 : 220}"
      font-weight="bold" fill="#ffffff" text-anchor="middle">${lv}</text>
    <text x="256" y="380" font-family="Arial, Helvetica, sans-serif" font-size="46" letter-spacing="6"
      fill="#ffffff" fill-opacity="0.85" text-anchor="middle">LEVEL</text>
  </svg>`;
  const buf = await sharp(Buffer.from(svg)).resize(512, 512, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
  generatedCache.set(lv, buf);
  if (generatedCache.size > 200) generatedCache = new Map([...generatedCache].slice(-100));
  return buf;
}

async function toWebp(raw) {
  try {
    const meta = await sharp(raw).metadata();
    // סטיקר שכבר מוכן (WebP 512x512) נשלח כמו שהוא — בלי אובדן איכות נוסף
    if (meta.format === 'webp' && meta.width === 512 && meta.height === 512 && raw.length <= 900 * 1024) return raw;
    return await sharp(raw).resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 92 }).toBuffer();
  } catch {
    return raw;
  }
}

/** רשימת הסטיקרים שהועלו — לאבחון/פקודה */
export function stickerInfo() {
  try {
    const files = fs.readdirSync(DIR).filter((f) => A.some((e) => f.toLowerCase().endsWith(`.${e}`)));
    return { dir: DIR, files, map: mapJson() };
  } catch {
    return { dir: DIR, files: [], map: {} };
  }
}
