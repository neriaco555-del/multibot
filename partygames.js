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
  const creationId = pu.pollCreationMessageKey?.id;
  const rec = creationId && polls.get(creationId);
  if (!rec) return false;

  const voter = await voterJid(sock, msg);
  const voterDigits = String(voter).split('@')[0].split(':')[0];
  if (rec.answered.has(voterDigits)) return true;

  const meId = sock.user?.id || '';
  const pollCreatorJid = meId.split(':')[0].includes('@') ? meId.split(':')[0] : `${meId.split(':')[0]}@s.whatsapp.net`;
  const pollEncKey = rec.message?.messageContextInfo?.messageSecret;
  let selected = null;
  if (pollEncKey && pu.vote) {
    const attempts = [
      { pollCreatorJid, pollMsgId: rec.pollId, pollEncKey, voterJid: voter },
      { pollCreatorJid, pollMsgId: rec.pollId, pollEncKey, voterJid: String(voter).replace('@s.whatsapp.net', '@lid') },
    ];
    for (const args of attempts) {
      try {
        const vote = decryptPollVote(pu.vote, args);
        if (vote?.selectedOptions?.length) { selected = vote.selectedOptions; break; }
      } catch {}
    }
  }

  let idx = -1;
  if (selected) {
    const hashes = rec.options.map((o) => sha256(o));
    for (const h of selected) {
      const i = hashes.indexOf(String(h));
      if (i >= 0) { idx = i; break; }
    }
  }

  if (idx < 0) {
    // לא הצלחנו לפענח — לא מסגירים כלום, רק מעודדים לענות בטקסט
    return true;
  }

  rec.answered.set(voterDigits, idx);
  const tagName = `@${voterDigits}`;
  if (idx === rec.correctIdx) {
    xpGain(rec.jid, voter, msg.pushName || '', 5);
    await sock.sendMessage(rec.jid, {
      text: `✅ ${tagName} צדק/ה! התשובה הנכונה: *${rec.correct}) ${rec.options[rec.correctIdx]}* (+5 XP)`,
      mentions: [voter],
    }).catch(() => {});
  } else {
    await sock.sendMessage(rec.jid, {
      text: `❌ ${tagName} לא צדק/ה — התשובה הנכונה היתה *${rec.correct}) ${rec.options[rec.correctIdx]}*`,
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
  return [
    ART[Math.min(wrong.length, MAX_MISTAKES)],
    `*איש תלוי* 🪢`,
    `${maskWord(st.word, new Set(st.found))}`,
    `❌ אותיות שגויות (${wrong.length}/${MAX_MISTAKES}): ${wrong.length ? wrong.join(', ') : '—'}`,
    `לניחוש: פשוט כתבו אות (בלי !).`,
  ].join('\n');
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
    return { text: `${ART[MAX_MISTAKES]}\n😵 *האיש נתלה!* המילה היתה *${word}*\nלמשחק חדש: !איש-תלוי`, done: true, won: false };
  }
  saveStore();
  return { text: `❌ אין *${ch}*.\n\n${hangmanView(st)}`, done: false };
}

/* ================= 📊 טבלאות כטקסט ================= */

/** האם רוחב הטבלה מתאים למונוספייס בוואצאפ (עד ~34 תווים לשורה) */
const cellLen = (s) => [...String(s ?? '')].length;

/**
 * ממיר טבלה לטקסט מונוספייס עם יישור עמודות, ואם היא רחבה מדי — לרשימת שורות.
 * (וואצאפ לא תומך בטבלה מקורית; זו הדרך שמוצגת נכון בכל מכשיר.)
 */
export function tableToWhatsAppText({ title, headers = [], rows = [] }, maxWidth = 34) {
  const head = headers.length ? headers.map((h) => String(h ?? '')) : [];
  let cols = Math.max(head.length, ...rows.map((r) => r.length), 1);
  const widths = [];
  for (let i = 0; i < cols; i++) {
    widths[i] = Math.max(cellLen(head[i] || ''), ...rows.map((r) => cellLen(r[i] || '')));
  }
  const total = widths.reduce((a, b) => a + b + 3, 0);
  const headLine = `📊 *${title || 'הטבלה'}*`;
  if (total > maxWidth) {
    const lines = [headLine];
    for (const r of rows) {
      lines.push('• ' + r.map((c, i) => (head[i] ? `${head[i]}: ${c}` : String(c ?? ''))).join(' | '));
    }
    return lines.join('\n').slice(0, 3500);
  }
  const pad = (v, w) => String(v ?? '') + ' '.repeat(Math.max(0, w - cellLen(v)));
  const ROWSEP = '  ';
  const mk = (r) => widths.map((w, i) => pad(r[i] ?? '', w)).join(ROWSEP).trimEnd();
  const headRow = head.length ? mk(head) : '';
  const line = '─'.repeat(widths.reduce((a, b) => a + b, 0) + ROWSEP.length * (widths.length - 1));
  const body = [headRow, headRow ? line : '', ...rows.map(mk)].filter((x) => x !== null && x !== '' || false).join('\n');
  return `${headLine}\n\`\`\`\n${body}\n\`\`\``;
}
