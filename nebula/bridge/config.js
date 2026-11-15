import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

dotenv.config({ path: path.join(__dirname, '.env') });
dotenv.config({ path: path.join(__dirname, '..', '..', '.env'), override: false });

const list = (v) => String(v || '').split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
const digits = (v) => String(v || '').replace(/\D/g, '');
const num = (v, d) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};

function opencodeKey() {
  if (process.env.OPENCODE_API_KEY) return process.env.OPENCODE_API_KEY.trim();
  const candidates = [
    path.join(os.homedir(), '.local', 'share', 'opencode', 'auth.json'),
    process.env.OPENCODE_AUTH_FILE || '',
  ].filter(Boolean);
  for (const p of candidates) {
    try {
      const a = JSON.parse(fs.readFileSync(p, 'utf8'));
      const k = a?.['opencode-go']?.key || a?.opencode?.key || a?.opencode?.access || '';
      if (k) return String(k).trim();
    } catch { /* לא נמצא */ }
  }
  return '';
}

export const config = {
  HOST: process.env.HOST || '0.0.0.0',
  PORT: num(process.env.PORT, 8899),
  BRIDGE_TOKEN: (process.env.BRIDGE_TOKEN || '').trim(),
  PUBLIC_URL: (process.env.PUBLIC_URL || '').replace(/\/$/, ''),

  OPENCODE_BASE_URL: (process.env.OPENCODE_BASE_URL || 'https://opencode.ai/inference/go/openai/v1').replace(/\/$/, ''),
  OPENCODE_API_KEY: opencodeKey(),
  OPENCODE_MODEL: process.env.OPENCODE_MODEL || 'deepseek-v4.1-flash',
  OPENCODE_TIMEOUT_MS: num(process.env.OPENCODE_TIMEOUT_MS, 120000),

  WHATSAPP_ENABLED: String(process.env.WHATSAPP_ENABLED || 'true').toLowerCase() !== 'false',

  // ── Existing bot relay (index.js on this machine) ──
  // Uses the bot's already-linked WhatsApp account (0503651436) to reach +1 650 870 2892.
  BOT_RELAY_ENABLED: String(process.env.BOT_RELAY_ENABLED || 'true').toLowerCase() !== 'false',
  BOT_RELAY_URL: (process.env.BOT_RELAY_URL || `http://127.0.0.1:${process.env.RELAY_PORT || 3888}`).replace(/\/$/, ''),
  BOT_RELAY_SECRET: (process.env.BOT_RELAY_SECRET || process.env.RELAY_SECRET || '').trim(),
  BOT_RELAY_TIMEOUT_MS: num(process.env.BOT_RELAY_TIMEOUT_MS, 260000),
  AUTH_DIR: path.resolve(__dirname, process.env.AUTH_DIR || 'auth'),
  MEDIA_DIR: path.resolve(__dirname, process.env.MEDIA_DIR || 'media'),
  APP_WWW: path.resolve(__dirname, '..', 'app', 'www'),

  IMAGE_BOT_JIDS: list(process.env.IMAGE_BOT_JIDS || '16508702892@s.whatsapp.net,12512765320@s.whatsapp.net'),
  IMAGE_BOT_LIDS: list(process.env.IMAGE_BOT_LIDS || '23949492670633,70713146904747'),
  IMAGE_BOT_ANY: String(process.env.IMAGE_BOT_ANY || 'false').toLowerCase() === 'true',
  IMAGE_BOT_TIMEOUT_MS: num(process.env.IMAGE_BOT_TIMEOUT_MS, 210000),
  IMAGE_BOT_DELAY_MS: num(process.env.IMAGE_BOT_DELAY_MS, 2500),
  IMAGE_BOT_AUTO_ANSWER: String(process.env.IMAGE_BOT_AUTO_ANSWER || 'true').toLowerCase() !== 'false',
  IMAGE_BOT_MAX_ANSWERS: Math.max(0, num(process.env.IMAGE_BOT_MAX_ANSWERS, 3)),

  DISCOVERY_ENABLED: String(process.env.DISCOVERY_ENABLED || 'true').toLowerCase() !== 'false',
  DISCOVERY_PORT: num(process.env.DISCOVERY_PORT, 8898),

  IMAGE_SOURCE: process.env.IMAGE_SOURCE || 'auto',
  POLLINATIONS_MODEL: process.env.POLLINATIONS_MODEL || 'flux',
  POLLINATIONS_TIMEOUT_MS: num(process.env.POLLINATIONS_TIMEOUT_MS, 120000),
  IMAGE_SIZE: Math.max(256, Math.min(1536, num(process.env.IMAGE_SIZE, 1024))),

  MAX_HISTORY: Math.max(2, num(process.env.MAX_HISTORY, 40)),
};

export const bareJid = (v) => String(v || '').split('@')[0].split(':')[0].replace(/\D/g, '');
export const toJid = (v) => {
  const s = String(v || '').trim();
  if (s.includes('@')) return s;
  let d = digits(s);
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = `972${d.slice(1)}`;
  return `${d}@s.whatsapp.net`;
};

export const IMAGE_BOT_BARES = new Set([
  ...config.IMAGE_BOT_JIDS.map(bareJid),
  ...config.IMAGE_BOT_LIDS.map(bareJid),
].filter(Boolean));
