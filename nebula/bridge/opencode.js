import crypto from 'node:crypto';
import { config } from './config.js';

function headers(sessionId) {
  return {
    Authorization: `Bearer ${config.OPENCODE_API_KEY}`,
    'Content-Type': 'application/json',
    'User-Agent': 'Nebula/1.0',
    'x-opencode-session': sessionId || newSessionId(),
  };
}

export function newSessionId() {
  return `nebula-${crypto.randomUUID()}`;
}

export function hasOpencodeKey() {
  return !!config.OPENCODE_API_KEY;
}

function assertKey() {
  if (!config.OPENCODE_API_KEY) {
    throw new Error('חסר מפתח OpenCode. הוסף OPENCODE_API_KEY ל-nebula/bridge/.env');
  }
}

/**
 * Streams text deltas from the OpenCode Go OpenAI-compatible endpoint.
 * Reasoning tokens are intentionally ignored — only the visible answer is yielded.
 */
export async function* streamChat({ messages, sessionId, model, maxTokens = 2048, temperature = 0.7, signal }) {
  assertKey();
  const res = await fetch(`${config.OPENCODE_BASE_URL}/chat/completions`, {
    method: 'POST',
    signal,
    headers: headers(sessionId),
    body: JSON.stringify({
      model: model || config.OPENCODE_MODEL,
      messages,
      stream: true,
      max_tokens: maxTokens,
      temperature,
      reasoning_effort: 'low',
    }),
  });

  if (!res.ok) {
    let detail = '';
    try { detail = (await res.text()).slice(0, 300); } catch { /* ריק */ }
    throw new Error(`OpenCode HTTP ${res.status} ${detail}`.trim());
  }
  if (!res.body) throw new Error('OpenCode: אין גוף תשובה');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl;
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (!data || data === '[DONE]') continue;
        try {
          const json = JSON.parse(data);
          const delta = json.choices?.[0]?.delta;
          const piece = delta?.content;
          if (piece) yield piece;
        } catch { /* שורת SSE לא שלמה */ }
      }
    }
  } finally {
    try { reader.releaseLock(); } catch { /* ignore */ }
  }
}

/** Non-streaming completion — used for small internal tasks (prompt translation, bot answers). */
export async function completeChat({ messages, sessionId, model, maxTokens = 600, temperature = 0.5, signal }) {
  assertKey();
  const res = await fetch(`${config.OPENCODE_BASE_URL}/chat/completions`, {
    method: 'POST',
    signal,
    headers: headers(sessionId),
    body: JSON.stringify({
      model: model || config.OPENCODE_MODEL,
      messages,
      stream: false,
      max_tokens: maxTokens,
      temperature,
      reasoning_effort: 'low',
    }),
  });
  if (!res.ok) {
    let detail = '';
    try { detail = (await res.text()).slice(0, 300); } catch { /* ריק */ }
    throw new Error(`OpenCode HTTP ${res.status} ${detail}`.trim());
  }
  const data = await res.json();
  const msg = data.choices?.[0]?.message || {};
  return { text: String(msg.content || '').trim(), model: data.model || model };
}
