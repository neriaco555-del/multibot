import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';

fs.mkdirSync(config.MEDIA_DIR, { recursive: true });

export function sniffExt(buf) {
  if (!buf || buf.length < 12) return 'bin';
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'jpg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return 'webp';
  if (buf.slice(0, 3).toString('ascii') === 'GIF') return 'gif';
  return 'jpg';
}

export function saveMedia(buffer, { prompt = '', source = 'local', ext } = {}) {
  const id = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
  const finalExt = ext || sniffExt(buffer);
  const filename = `${id}.${finalExt}`;
  fs.writeFileSync(path.join(config.MEDIA_DIR, filename), buffer);
  const meta = {
    id,
    filename,
    url: `/media/${filename}`,
    prompt: String(prompt || '').slice(0, 500),
    source,
    size: buffer.length,
    createdAt: new Date().toISOString(),
  };
  try { fs.appendFileSync(path.join(config.MEDIA_DIR, 'index.jsonl'), `${JSON.stringify(meta)}\n`); } catch { /* ignore */ }
  return meta;
}

function readIndex() {
  const map = new Map();
  try {
    const lines = fs.readFileSync(path.join(config.MEDIA_DIR, 'index.jsonl'), 'utf8').split('\n');
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const item = JSON.parse(line);
        if (item?.filename) map.set(item.filename, item);
      } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
  return map;
}

export function listMedia(limit = 120) {
  let files = [];
  const index = readIndex();
  try {
    files = fs.readdirSync(config.MEDIA_DIR)
      .filter((f) => /\.(jpe?g|png|webp|gif)$/i.test(f))
      .map((f) => {
        const st = fs.statSync(path.join(config.MEDIA_DIR, f));
        const meta = index.get(f) || {};
        return {
          id: meta.id || f.replace(/\.[^.]+$/, ''),
          filename: f,
          url: `/media/${f}`,
          prompt: meta.prompt || '',
          source: meta.source || '',
          size: st.size,
          createdAt: meta.createdAt || st.mtime.toISOString(),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  } catch { /* ignore */ }
  return files;
}

export function mediaPath(name) {
  const safe = path.basename(String(name || ''));
  if (!safe || safe.includes('..')) return null;
  const full = path.join(config.MEDIA_DIR, safe);
  return full.startsWith(config.MEDIA_DIR) && fs.existsSync(full) ? full : null;
}
