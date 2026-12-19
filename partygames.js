/**
 * 🎮 משחקים תוספתיים: איש תלוי, טריוויה כסקר ואצאפ עם משוב אישי, וטבלאות כטקסט.
 *
 * סקר טריוויה: הבוט שולחpoll אמיתי (לוחצים על אפשרות), שומר אצלו את התשובה הנכונה
 * בלי לפרסם אותה, מפענח את ההצבעה (decryptPollVote) ועונה לכל מצביע אם צדק.
 */
import crypto from 'node:crypto';
import { decryptPollVote } from '@whiskeysockets/baileys';
import { gdata, save as saveStore, newTrivia } from './advanced.js';
import { xpGain } from './wallet.js';

const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const LETTERS = ['א', 'ב', 'ג', 'ד'];

/* ================= 🎯 טריוויה ================= */

/* שאלות גיבוי — עובדות גם בלי AI */
const BANK = [
  { question: 'מהי עיר הבירה של צרפת?', options: ['ליון', 'פריז', 'מרסיי', 'ניס'], correctIdx: 1 },
  { question: 'כמה ימים יש בשנה מעוברת?', options: ['365', '366', '364', '367'], correctIdx: 1 },
  { question: 'מי כתב את "התקווה"?', options: ['נפתלי הרץ אימבר', 'חיים נחמן ביאליק', 'זאב ז׳בוטינסקי', 'שאול טשרניחובסקי'], correctIdx: 0 },
  { question: 'מהו היסוד הכימי שמסומן Fe?', options: ['זהב', 'כסף', 'ברזל', 'נחושת'], correctIdx: 2 },
  { question: 'מהי המדינה הגדולה בעולם בשטח?', options: ['סין', 'קנדה', 'רוסיה', 'ארה״ב'], correctIdx: 2 },
  { question: 'כמה שחקנים בקבוצת כדורגל על המגרש?', options: ['10', '11', '12', '9'], correctIdx: 1 },
  { question: 'מהו האוקיינוס הגדול בעולם?', options: ['האטלנטי', 'ההודי', 'השקט', 'הצפוני'], correctIdx: 2 },
  { question: 'מי צייר את המונה ליזה?', options: ['מיכלאנג׳לו', 'לאונרדו דה וינצ׳י', 'ואן גוך', 'פיקאסו'], correctIdx: 1 },
  { question: 'מהי היבשת היבשה היחידה?', options: ['אנטארקטיקה', 'אוסטרליה', 'אפריקה', 'אסיה'], correctIdx: 0 },
  { question: 'באיזו שנה הוקמה מדינת ישראל?', options: ['1945', '1948', '1950', '1947'], correctIdx: 1 },
];
const bankPick = () => {
  const b = BANK[Math.floor(Math.random() * BANK.length)];
  return { question: b.question, options: b.options.slice(), correct: LETTERS[b.correctIdx], correctIdx: b.correctIdx };
};


const polls = new Map(); // pollMsgId -> { jid, message, options, correctIdx, until, answered: Map }
const POLL_TTL = 30 * 60 * 1000;

function gcPolls() {
  const now = Date.now();
  for (const [id, r] of polls) if (now - r.at > POLL_TTL) polls.delete(id);
}

/** מפרסר את פלט ה-AI לשאלה + 4 אפשרויות */
export function parseTrivia(text) {
  const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const qLine = (lines.find((l) => /^שאלה\s*:/.test(l)) || lines[0] || '').replace(/^שאלה\s*:\s*/, '');
  const options = [];
  for (const l of lines) {
    const m = l.match(/^[א-דA-D][\s).:\-]+\s*(.+)$/);
    if (m) options.push(m[1].trim());
  }
  const cm = String(text || '').match(/תשובה נכונה\s*:\s*([א-דA-D])/);
  const correct = cm ? (cm[1].toUpperCase().match(/[A-D]/) ? LETTERS[['A', 'B', 'C', 'D'].indexOf(cm[1].toUpperCase())] : cm[1]) : '';
  const correctIdx = LETTERS.indexOf(correct);
  if (!qLine || options.length < 2 || correctIdx < 0 || correctIdx >= options.length) return null;
  return { question: qLine, options, correct, correctIdx };
}

/**
 * שולח שאלת טריוויה כסקר ואצאפ אמיתי.
 * @returns {Promise<{question:string, correct:string}|null>}
 */
export async function startTriviaPoll({ sock, jid, prefix = '!', timeoutMs = 120000 }) {
  let t = null;
  try {
    const { text } = await newTrivia(async (prompt, history) => {
      const { chatAI } = await import('./ai-chat.js');
      return chatAI(prompt, history);
    });
    t = parseTrivia(text);
  } catch (e) {
    console.warn('trivia gen:', String(e?.message || e).slice(0, 120));
  }
  if (!t) t = bankPick(); // גיבוי מקומי אם ה-AI לא זמין
  if (!t) return null;

  let sent = null;
  try {
    sent = await sock.sendMessage(jid, {
      poll: {
        name: `🎯 ${t.question}`.slice(0, 250),
        values: t.options.map((o) => o.slice(0, 100)),
        selectableCount: 1,
      },
    });
  } catch (e) {
    console.warn('trivia poll send:', String(e?.message || e).slice(0, 120));
  }

  const gd = gdata(jid);
  gd.trivia = { question: t.question, correct: t.correct, options: t.options, until: Date.now() + timeoutMs };
  saveStore();

  if (sent?.key?.id) {
    gcPolls();
    polls.set(sent.key.id, {
      jid,
      pollId: sent.key.id,
      message: sent.message,
      options: t.options,
      correctIdx: t.correctIdx,
      correct: t.correct,
      at: Date.now(),
      until: Date.now() + timeoutMs,
      answered: new Map(),
    });
  }
  return { question: t.question, correct: t.correct, options: t.options };
}

async function voterJid(sock, msg) {
  const raw = msg.key.participant || msg.key.remoteJid || '';
  if (!raw.includes('@lid')) return raw;
  try {
    const pn = await sock.signalRepository?.lidMapping?.getPNForLID?.(raw);
    if (pn) return pn;
  } catch {}
  return raw;
}

/** מפענח הצבעה בסקר טריוויה ומחזיר משוב למצביע. מחזיר true אם טופל. */
export async function handlePollVote({ sock, msg }) {
  const pu = msg?.message?.pollUpdateMessage;
  if (!pu) return false;
  const jid = msg?.key?.remoteJid || '';
  const creationId = pu.pollCreationMessageKey?.id || '';
  const rec = creationId ? polls.get(creationId) : null;
  const live = jid ? gdata(jid)?.trivia : null;
  const liveOk = !!(live && Date.now() < (live.until || 0) + 5 * 60000);
  if (!rec && !liveOk) return false;

  const options = rec?.options || live?.options || [];
  const correctIdx = Number.isFinite(rec?.correctIdx) ? rec.correctIdx : LETTERS.indexOf(live?.correct || '');
  const correctLetter = rec?.correct || live?.correct || LETTERS[correctIdx] || '';
  const correctText = options[correctIdx] != null ? `${correctLetter}) ${options[correctIdx]}` : correctLetter;
  const targetJid = rec?.jid || jid;

  const rawVoter = msg.key?.participant || msg.key?.participantAlt || jid;
  const voter = await voterJid(sock, msg);
  const voterDigits = String(voter).split('@')[0].split(':')[0];
  if (rec?.answered?.has(voterDigits)) return true;

  const meId = String(sock.user?.id || '');
  const mePn = meId.split(':')[0].split('@')[0];
  const creators = new Set();
  if (mePn) creators.add(`${mePn}@s.whatsapp.net`);
  try {
    const lid = await sock.signalRepository?.lidMapping?.getLIDForPN?.(`${mePn}@s.whatsapp.net`);
    if (lid) creators.add(lid);
  } catch {}
  const voters = new Set([voter, rawVoter, msg.key?.participantAlt, msg.key?.remoteJidAlt, `${voterDigits}@s.whatsapp.net`, `${voterDigits}@lid`].filter(Boolean));

  const pollEncKey = rec?.message?.messageContextInfo?.messageSecret;
  let selected = null;
  if (pollEncKey && pu.vote) {
    outer: for (const creator of creators) {
      for (const v of voters) {
        try {
          const vote = decryptPollVote(pu.vote, { pollCreatorJid: creator, pollMsgId: creationId, pollEncKey, voterJid: v });
          if (vote?.selectedOptions?.length) { selected = vote.selectedOptions; break outer; }
        } catch {}
      }
    }
  }

  let idx = -1;
  if (selected && options.length) {
    const hashes = options.map((o) => sha256(o));
    for (const h of selected) {
      const i = hashes.indexOf(String(h));
      if (i >= 0) { idx = i; break; }
    }
  }

  const tagName = `@${voterDigits}`;
  if (idx < 0) {
    console.warn(`poll vote: לא פוענח (jid=${jid} creator=${creationId} rec=${!!rec} live=${liveOk} key=${!!pollEncKey} vote=${String(pu.vote || '').length}B)`);
    rec?.answered?.set(voterDigits, -1);
    await sock.sendMessage(targetJid, {
      text: `🎯 ${tagName} הצבעת! התשובה הנכונה: *${correctText}*`,
      mentions: [voter],
    }).catch(() => {});
    return true;
  }

  rec?.answered?.set(voterDigits, idx);
  if (idx === correctIdx) {
    xpGain(targetJid, voter, msg.pushName || '', 5);
    await sock.sendMessage(targetJid, {
      text: `✅ ${tagName} צדק/ה! *${correctText}* — התשובה הנכונה (+5 XP)`,
      mentions: [voter],
    }).catch(() => {});
  } else {
    await sock.sendMessage(targetJid, {
      text: `❌ ${tagName} בחר/ה *${LETTERS[idx]}) ${options[idx]}* — לא נכון.\n✅ התשובה הנכונה: *${correctText}*`,
      mentions: [voter],
    }).catch(() => {});
  }
  return true;
}

/* ================= 🪢 איש תלוי ================= */

const HANGMAN_WORDS = [
  'מחשב', 'שמש', 'תפוח', 'ים', 'כוכב', 'מטוס', 'ספריה', 'גיטרה', 'חורף', 'תל אביב',
  'פיל', 'מכונית', 'שוקולד', 'כדורגל', 'ירח', 'ענן', 'ארנב', 'דלת', 'מסעדה', 'טלפון',
  'מקלדת', 'עיפרון', 'חלון', 'גינה', 'מדבר', 'אופניים', 'קפה', 'לחם', 'גבינה', 'מלך',
  'חתול', 'שעון', 'מזוודה', 'בריכה', 'מטרייה', 'ספר', 'משקפיים', 'תמונה', 'מטבח', 'כיסא',
];

const ART = [
  '```\n +---+\n |   |\n     |\n     |\n     |\n     |\n=========\n```',
  '```\n +---+\n |   |\n O   |\n     |\n     |\n     |\n=========\n```',
  '```\n +---+\n |   |\n O   |\n |   |\n     |\n     |\n=========\n```',
  '```\n +---+\n |   |\n O   |\n/|   |\n     |\n     |\n=========\n```',
  '```\n +---+\n |   |\n O   |\n/|\\  |\n     |\n     |\n=========\n```',
  '```\n +---+\n |   |\n O   |\n/|\\  |\n/    |\n     |\n=========\n```',
  '```\n +---+\n |   |\n O   |\n/|\\  |\n/ \\  |\n     |\n=========\n```',
];

const MAX_MISTAKES = 6;

function maskWord(word, guessed) {
  return [...word].map((ch) => (/\s/.test(ch) ? ' ' : guessed.has(ch) ? ch : '_')).join(' ');
}

export function hangmanView(st) {
  const wrong = [...st.wrong];
  const found = [...(st.found || [])];
  const lives = Math.max(0, MAX_MISTAKES - wrong.length);
  const hearts = '❤️'.repeat(lives) + '🖤'.repeat(wrong.length);
  const tried = [...new Set([...found, ...wrong])];
  const word = String(st.word || '');
  return [
    ART[Math.min(wrong.length, MAX_MISTAKES)],
    `🪢 *איש תלוי*`,
    '',
    `${hearts} · נשארו ${lives} ניסיונות`,
    '',
    `*${maskWord(word, new Set(found))}*`,
    `📏 ${[...word].filter((c) => /\S/.test(c)).length} אותיות`,
    '',
    `🔤 אותיות שנוסו: ${tried.length ? tried.join(' · ') : '—'}`,
    '',
    '✍️ כתבו אות (בלי !) או את המילה השלמה.',
  ].filter((l) => l !== undefined).join('\n');
}

/** מתחיל משחק בקבוצה. מחזיר הודעת פתיחה. */
export function startHangman(jid, sender, name) {
  const gd = gdata(jid);
  const pool = HANGMAN_WORDS.filter((w) => w !== gd.hangman?.word);
  const word = pool[Math.floor(Math.random() * pool.length)];
  gd.hangman = { word, found: [], wrong: [], owner: sender, at: Date.now(), tries: 0 };
  saveStore();
  return hangmanView(gd.hangman);
}

export function hangmanActive(jid) {
  const gd = gdata(jid);
  if (!gd.hangman) return false;
  if (Date.now() - (gd.hangman.at || 0) > 30 * 60 * 1000) { gd.hangman = null; saveStore(); return false; }
  return true;
}

/**
 * ניחוש אות/מילה במשחק הפעיל.
 * @returns {{text:string, done:boolean, won?:boolean}|null}
 */
export function hangmanGuess(jid, sender, name, raw) {
  const gd = gdata(jid);
  const st = gd.hangman;
  if (!st) return null;
  const guess = String(raw || '').replace(/[\u200e\u200f\u200b\u200c\u200d\ufeff]/g, '').replace(/@\d+/g, '').trim();
  if (!guess) return null;

  // ניחוש המילה השלמה
  if ([...guess].length > 1) {
    if (guess === st.word) {
      gd.hangman = null;
      saveStore();
      xpGain(jid, sender, name, 12);
      import('./missions.js').then((m) => m.bumpMission(jid, sender, 'hangman')).catch(() => {});
      return { text: `🎉 *פיצוח!* ${name || 'שחקן'} ניחש/ה נכון: *${st.word}* (+12 XP)`, done: true, won: true };
    }
    return null; // משפט רגיל — לא מתייחסים
  }

  const ch = guess;
  if (!/[\u05d0-\u05eaA-Za-z]/.test(ch)) return null;
  if (st.found.includes(ch) || st.wrong.includes(ch)) {
    return { text: `כבר ניחשת את *${ch}* 🙂`, done: false };
  }
  const letters = [...new Set([...st.word].filter((c) => /\S/.test(c)))];
  if (letters.includes(ch)) {
    st.found.push(ch);
    if (letters.every((c) => st.found.includes(c))) {
      gd.hangman = null;
      saveStore();
      xpGain(jid, sender, name, 10);
      return { text: `🎉 *ניצחון!* ${name || 'שחקן'} השלים/ה את *${st.word}* (+10 XP)`, done: true, won: true };
    }
    saveStore();
    return { text: `✅ *${ch}* נכונה!\n\n${hangmanView(st)}`, done: false };
  }
  st.wrong.push(ch);
  if (st.wrong.length >= MAX_MISTAKES) {
    const word = st.word;
    gd.hangman = null;
    saveStore();
    return {
      text: `${ART[MAX_MISTAKES]}\n😵 *המשחק הסתיים* — האיש נתלה.\n🔤 המילה היתה *${word}*\n\nלמשחק חדש: !איש-תלוי`,
      done: true,
      won: false,
    };
  }
  saveStore();
  return { text: `❌ אין *${ch}*.\n\n${hangmanView(st)}`, done: false };
}

/** תזכורות זמן לסקר הטריוויה הפעיל — מחזיר הודעות לשליחה. */
export function triviaCountdown(jid) {
  const gd = gdata(jid);
  const tr = gd.trivia;
  if (!tr || !tr.until) return [];
  const left = Math.round((tr.until - Date.now()) / 1000);
  if (left <= 0) return [];
  gd.trivia.warned = tr.warned || [];
  const out = [];
  for (const mark of [45, 15]) {
    if (left <= mark && !gd.trivia.warned.includes(mark)) {
      gd.trivia.warned.push(mark);
      out.push(mark === 45 ? '⏳ נשארו 45 שניות לענות על הסקר' : '⏰ עוד 15 שניות — מהרו להצביע!');
    }
  }
  if (out.length) saveStore();
  return out;
}

/* ================= 📊 טבלאות כטקסט ================= */

/* ================= 📊 טבלאות כטקסט ================= */

const EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}]/gu;
const HEB_RE = /[\u0590-\u05FF]/;

const KEEP_EMOJI_RE = /[🪙💰💎📈📉➖]/u;
const clean = (v) => String(v ?? '')
  .replace(EMOJI_RE, (m) => (KEEP_EMOJI_RE.test(m) ? m : ''))
  .replace(/\s+/g, ' ')
  .trim();

/** רוחב תצוגה — תווי מסגרת/עברית/לטינית = 1 */
function dispLen(str) {
  let n = 0;
  for (const ch of String(str)) {
    const c = ch.codePointAt(0);
    if (c >= 0x1f000) n += 2;
    else if (c === 0xfe0f) n += 0;
    else n += 1;
  }
  return n;
}
function cut(str, max) {
  if (dispLen(str) <= max) return str;
  let out = '';
  for (const ch of String(str)) {
    if (dispLen(out + ch) > max - 1) break;
    out += ch;
  }
  return out + '…';
}
const isNumeric = (v) => /^[-+]?[\d.,%/:₪$]*\d[\d.,%/:₪$]*$/.test(clean(v).replace(KEEP_EMOJI_RE, '').trim());

/**
 * טבלת מונוספייס עם מסגרת — הדרך היחידה בוואצאפ לעמודות ישרות.
 * (וואצאפ לא תומך בטבלה מקורית; בלוק ``` מוצג בפונט ברוחב אחיד.)
 * שומר על ≤ 30 עמודות תצוגה כדי שלא יישבר במסך טלפון; אם אי אפשר — רשימת כרטיסים.
 */
export function tableToWhatsAppText({ title, headers = [], rows = [] }, maxInner = 46) {
  const headLine = `📊 *${clean(title) || 'הטבלה'}*`;
  const head = (headers || []).map(clean);
  const body = (rows || []).map((r) => (r || []).map(clean));
  let cols = Math.max(head.length, ...body.map((r) => r.length), 1);
  if (cols > 4) cols = 4; // 4 עמודות מקסימום — אחרת אין סיכוי שיישבר יפה
  const cell = (r, i) => (r && r[i] != null ? String(r[i]) : '');

  // רוחב התחלתי לכל עמודה
  const widths = [];
  for (let i = 0; i < cols; i++) {
    const vals = [cell(head, i), ...body.map((r) => cell(r, i))];
    widths[i] = Math.max(1, ...vals.map((v) => dispLen(cut(v, 18))));
  }
  // אם רחב מדי — מקצרים את העמודות הרחבות ביותר עד שמתכנסים
  const nat = widths.slice();
  const innerTotal = () => widths.reduce((a, b) => a + b, 0) + 3 * (cols - 1);
  let guard = 0;
  while (innerTotal() > maxInner && guard++ < 200) {
    let widest = 0;
    for (let i = 1; i < cols; i++) if (widths[i] > widths[widest]) widest = i;
    if (widths[widest] <= 5) break;
    widths[widest] -= 1;
  }
  const truncated = widths.some((w, i) => w < nat[i]);
  if (innerTotal() > maxInner || cols < 2 || truncated) {
    // עדיין אין מקום לטבלה מסודרת — כרטיסים
    const lines = [headLine];
    for (const r of body) {
      const parts = r.map((v, i) => (head[i] ? `${head[i]}: ${v}` : v)).filter(Boolean);
      lines.push(`• ${parts.join(' · ')}`);
    }
    return lines.join('\n').slice(0, 3500);
  }

  const alignRight = (i) => {
    const vals = [cell(head, i), ...body.map((r) => cell(r, i))].filter((v) => v !== '');
    if (!vals.length) return false;
    const numeric = vals.filter(isNumeric).length >= vals.length / 2;
    const heb = vals.some((v) => HEB_RE.test(v));
    return numeric || heb; // עברית מיושרת לימין, כמו בטבלה בעברית
  };
  const pad = (v, w, right) => {
    const t = cut(v, w);
    const gap = ' '.repeat(Math.max(0, w - dispLen(t)));
    return right ? gap + t : t + gap;
  };
  const rowLine = (r) => '│ ' + widths.map((w, i) => pad(cell(r, i), w, alignRight(i))).join(' │ ') + ' │';
  const top = '┌' + widths.map((w) => '─'.repeat(w + 2)).join('┬') + '┐';
  const mid = '├' + widths.map((w) => '─'.repeat(w + 2)).join('┼') + '┤';
  const bot = '└' + widths.map((w) => '─'.repeat(w + 2)).join('┴') + '┘';
  const out = [top];
  if (head.some((h) => h)) {
    out.push(rowLine(head));
    out.push(mid);
  }
  for (const r of body) out.push(rowLine(r));
  out.push(bot);
  return `${headLine}\n\`\`\`\n${out.join('\n')}\n\`\`\``;
}

/** סגירת סקרי טריוויה שזמנם עבר — מחזיר רשימת {jid, correct}. */
export function expireTrivia() {
  const out = [];
  const s = (() => { try { return gdata; } catch { return null; } })();
  for (const jid of (globalThis.__triviaJids || [])) {
    const gd = gdata(jid);
    const tr = gd.trivia;
    if (tr && tr.until && Date.now() >= tr.until) {
      out.push({ jid, correct: tr.correct, question: tr.question });
      gd.trivia = null;
      saveStore();
    }
  }
  return out;
}
