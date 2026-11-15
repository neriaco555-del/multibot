import crypto from 'node:crypto';
import sharp from 'sharp';
import { config } from './config.js';
import { completeChat } from './opencode.js';
import * as whatsapp from './whatsapp.js';

const HEBREW = /[\u0590-\u05FF]/;

const STYLE_HINTS = [
  [/אנימה|anime/i, 'anime style, vibrant colors, detailed illustration'],
  [/קריקטור|cartoon|קומיקס/i, 'cartoon illustration, bold outlines, playful'],
  [/פיקסאר|pixar|תלת.?ממד|3d/i, '3d render, pixar style, soft lighting, highly detailed'],
  [/ריאל|realistic|צילום|photo/i, 'photorealistic, professional photography, natural lighting, sharp focus'],
  [/לוגו|logo/i, 'minimalist logo design, flat vector, clean background, centered'],
  [/פוסטר|poster|כרזה/i, 'poster design, bold composition, graphic layout'],
  [/ציור|painting|illustration|איור/i, 'digital painting, artistic, rich textures'],
];

function styleHint(prompt) {
  for (const [re, hint] of STYLE_HINTS) if (re.test(prompt)) return hint;
  return 'high quality, highly detailed, beautiful composition, cinematic lighting';
}

export async function enhancePrompt(prompt) {
  const original = String(prompt || '').trim();
  if (!original) return '';
  let english = original;
  if (HEBREW.test(original)) {
    try {
      const { text } = await completeChat({
        messages: [
          {
            role: 'system',
            content: 'Convert the user idea into ONE vivid English text-to-image prompt. Preserve intent, add useful visual detail (subject, setting, colors, style, lighting). Output only the English prompt, no quotes, no explanation.',
          },
          { role: 'user', content: original },
        ],
        maxTokens: 260,
        temperature: 0.4,
      });
      if (text) english = text.replace(/^["'`]+|["'`]+$/g, '').trim();
    } catch { /* משתמשים בעברית כמו שהיא */ }
  }
  const suffix = styleHint(original);
  if (!new RegExp(suffix.split(',')[0], 'i').test(english)) english = `${english}, ${suffix}`;
  return english.slice(0, 950);
}

/** Pollinations stamps a small logo on the bottom edge — trim it cleanly. */
async function trimFooter(buf) {
  try {
    const img = sharp(buf);
    const meta = await img.metadata();
    if (!meta.width || !meta.height) return buf;
    const cut = Math.max(1, Math.round(meta.height * 0.045));
    return await img
      .extract({ left: 0, top: 0, width: meta.width, height: meta.height - cut })
      .jpeg({ quality: 93 })
      .toBuffer();
  } catch {
    return buf;
  }
}

async function fetchImage(url, timeoutMs) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'Nebula/1.0' } });
    if (!res.ok) {
      let d = '';
      try { d = (await res.text()).slice(0, 120); } catch { /* ignore */ }
      throw new Error(`HTTP ${res.status} ${d}`);
    }
    const type = (res.headers.get('content-type') || '').toLowerCase();
    if (!type.startsWith('image/')) throw new Error(`תגובה לא תמונה (${type})`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 4000) throw new Error('תמונה קטנה מדי');
    return buf;
  } finally {
    clearTimeout(t);
  }
}

export async function generateLocal(prompt) {
  const enhanced = await enhancePrompt(prompt);
  const size = config.IMAGE_SIZE;
  const models = [config.POLLINATIONS_MODEL, 'flux', 'sana'].filter((m, i, a) => m && a.indexOf(m) === i);
  let lastError = null;

  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const seed = crypto.randomInt(1, 2_000_000_000);
      const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(enhanced)}`
        + `?width=${size}&height=${size}&nologo=true&private=true&enhance=true&model=${encodeURIComponent(model)}&seed=${seed}`;
      try {
        const raw = await fetchImage(url, config.POLLINATIONS_TIMEOUT_MS);
        const buffer = await trimFooter(raw);
        return { buffer, provider: `Pollinations ${model}`, prompt: enhanced, source: 'local' };
      } catch (e) {
        lastError = e;
        await new Promise((r) => setTimeout(r, 1200));
      }
    }
  }
  throw new Error(`יצירת התמונה נכשלה (${lastError?.message || 'שגיאה לא ידועה'})`);
}

/**
 * The main WhatsApp bot (index.js) is already linked to 0503651436 and exposes
 * a local relay on :3888. It forwards the prompt to +1 (650) 870-2892 and
 * returns the image — no extra QR is needed.
 */
async function relayViaExistingBot(prompt) {
  if (!config.BOT_RELAY_ENABLED || !config.BOT_RELAY_SECRET) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), config.BOT_RELAY_TIMEOUT_MS);
  try {
    const res = await fetch(`${config.BOT_RELAY_URL}/api/relay-image`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-relay-secret': config.BOT_RELAY_SECRET,
      },
      body: JSON.stringify({ prompt: String(prompt).slice(0, 300) }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`relay HTTP ${res.status}`);
    const data = await res.json();
    if (!data?.ok || !data?.image) throw new Error(data?.error || 'relay failed');
    const buffer = Buffer.from(String(data.image), 'base64');
    if (!buffer || buffer.length < 5000) throw new Error('relay image too small');
    return { buffer, provider: 'WhatsApp Bot (existing account)', prompt, source: 'whatsapp' };
  } finally {
    clearTimeout(timer);
  }
}

export async function relayHealth() {
  if (!config.BOT_RELAY_ENABLED || !config.BOT_RELAY_SECRET) return { enabled: false, connected: false };
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch(`${config.BOT_RELAY_URL}/api/relay-health`, {
      headers: { 'x-relay-secret': config.BOT_RELAY_SECRET },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    const data = await res.json();
    return { enabled: true, connected: !!data.connected, url: config.BOT_RELAY_URL };
  } catch {
    return { enabled: true, connected: false, url: config.BOT_RELAY_URL };
  }
}

/**
 * source:
 *  - whatsapp: only the external WhatsApp image bot
 *  - local:    only local generation
 *  - auto:     WhatsApp bot first, local fallback
 */
export async function generateImage({ prompt, source = config.IMAGE_SOURCE }) {
  const text = String(prompt || '').trim();
  if (text.length < 2) throw new Error('צריך תיאור לתמונה');

  const wantsWa = source === 'whatsapp' || source === 'auto';
  if (wantsWa) {
    // 1) Prefer the already-linked main bot relay.
    try {
      const relayed = await relayViaExistingBot(text);
      if (relayed) return relayed;
    } catch (e) {
      if (source === 'whatsapp') throw new Error(`הבוט בוואטסאפ לא זמין: ${e?.message || e}`);
      console.warn('bot relay failed, trying direct WhatsApp / local:', (e?.message || e).slice?.(0, 140) || e);
    }

    // 2) Fallback: a Whatsapp session linked directly to the NEBULA bridge.
    if (whatsapp.isReady() && whatsapp.hasImageBot()) {
      try {
        const result = await whatsapp.requestImage(text);
        const buffer = result?.buffer || result;
        return {
          buffer,
          provider: 'WhatsApp Image Bot',
          prompt: result?.prompt || text,
          source: 'whatsapp',
        };
      } catch (e) {
        if (source === 'whatsapp') throw e;
        console.warn('WhatsApp image bot failed, falling back to local:', (e?.message || e).slice?.(0, 140) || e);
      }
    }
  }
  if (source === 'whatsapp') throw new Error('הבוט בוואטסאפ לא זמין כרגע');
  return generateLocal(text);
}
