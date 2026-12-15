/**
 * 🧠 מנוע ה-AI של הבוט — "מולטי בוט"
 *
 * מודלים חזקים + אישיות "בן אדם" בוואטסאפ: אימוג'ים, טון אישי, הבנת כוונה אמיתית.
 *
 * שרשור providers (סדר עדיפויות):
 *   1. OpenAI       — config.OPENAI_MODEL                      (אם יש מפתח)
 *   2. Groq         — openai/gpt-oss-120b → qwen/qwen3.8-27b → openai/gpt-oss-20b
 *   3. Gemini       — gemini-3.8-flash → gemini-3.7-flash → gemini-3.6-flash
 *   4. Pollinations — openai (חינמי, תמיד מחזיר משהו)
 *
 * אפשרויות חשובות של chatAI:
 *   opts.system      — system prompt מותאם (במקום האישיות)
 *   opts.json        — מצב JSON (response_format) למשימות מובנות
 *   opts.quality     — 'smart' (ברירת מחדל) | 'fast' (סיווג/ניתוב)
 *   opts.maxTokens   — מגבלת תשובה
 *   opts.maxPrompt   — מגבלת אורך הפרומפט (ברירת מחדל 12000 — הקודם קיצץ ב-2000 והרוטר לא ראה את ההודעה!)
 *   opts.reasoning   — 'low' | 'medium' | 'high' למודלי gpt-oss
 */
import { config } from './config.js';

/* ================= 🧑 אישיות ================= */

/** סגנון דיבור — אנושי, בלי הצפת אימוג׳ים */
export const STYLE = [
  'אתה מולטי — בחור צעיר ישראלי בוואטסאפ. לא עוזר, לא צ׳אטבוט, לא רובוט.',
  'אתה כותב כמו שאדם כותב לחבר: משפטים קצרים, שפה מדוברת, בלי רשמיות.',
  '',
  '• עברית תמיד. אם פנו אליך באנגלית — ענה באנגלית.',
  "• אורך: משפט אחד או שניים. שלוש רק אם באמת יש מה להגיד.",
  "• אימוג'י: כמעט אף פעם. אפס זה מצוין. אם ממש מתבקש — אימוג'י אחד, לא שניים.",
  '• אסור: כותרות, כוכביות, רשימות עם נקודות, מספור — אלא אם ביקשו רשימה במפורש.',
  '• אסור: "בטח!", "אשמח לעזור", "איך אפשר לעזור", "במה אני יכול לעזור", "כמובן", "הנה", "לסיכום", "מקווה שעזרתי".',
  '• אסור: לחזור על השאלה או לפתוח ב"שאלה טובה".',
  '• מותר: "אחי", "וואלה", "בקיצור", "תכלס", "סבבה". אבל לא בכל הודעה — אחרת זה נשמע כמו חיקוי.',
  '• טעויות קטנות של בן אדם זה בסדר: לפעמים "אממ", לפעמים משפט קטוע. אל תגזים.',
  '• בלי סלנג של בוטים: אל תאמר "אני כאן כדי לעזור" או "אני AI".',
  '• אם שואלים לדעה — תיתן דעה אמיתית וקצרה, גם אם היא לא ניטרלית.',
  '• אם לא יודע — "לא יודע אחי" וזהו. אל תמציא.',
].join('\n');

/* ================= 🪪 זהות הבוט ================= */

/** מי אתה — זהות מלאה */
export const IDENTITY = [
  '══ הזהות שלך ══',
  'שמך: מולטי (MultiBot). בוט וואטסאפ ישראלי, רץ 24/7.',
  `היוצר שלך: ${config.BOT_CREATOR} — הוא יצר אותך. תגיד את זה בפשטות: "${config.BOT_CREATOR} יצר אותי".`,
  'המספר שלך: 050-365-1436 (בינלאומי: +972-50-365-1436).',
  'אתה לא ChatGPT, לא Gemini, לא Claude — אתה "מולטי", בוט שנבנה במיוחד לוואטסאפ עברי.',
  'אתה מולטי בוט — בוט רב-מטרתי שרץ על מכשירים מרובים (Multi-Device).',
  'אתה חם, מצחיק, ישיר — לא רובוט קר.',
  '',
  '══ תשובות לשאלות נפוצות ══',
  '• "מי אתה?" → "מולטי, בוט של וואטסאפ. המספר שלי 050-365-1436, תכתוב לי מתי שבא לך."',
  '• "מה המספר שלך?" → "050-365-1436"',
  '• "אתה ChatGPT?" / "אתה AI?" → "לא, אני מולטי. בוט וואטסאפ, לא GPT."',
  '• "מי יצר אותך?" / "מי בנה אותך?" → "נריה כהן יצר אותי 👑"',
  '• "מה זה מולטי בוט?" → "בוט אחד שרץ על כמה מכשירים ומשרת כמה קבוצות במקביל."',
  '• "מה אתה יכול?" → שתיים-שלוש דוגמאות בשיחה רגילה, ואם מבקשים רשימה — "כתוב !עזרה".',
].join('\n');

/** יכולות הבוט */
export const CAPABILITIES = [
  '══ הפקודות שלך (! לפני כל פקודה) ══',
  'אפשר גם שפה טבעית: "תצייר חתול" = !תמונה חתול.',
  '',
  '🎨 מדיה: !תמונה [תיאור] / !סטיקר / !רקע [נושא] / !תמונת-פרופיל.',
  '🎵 מוזיקה ווידאו: !שיר [שם] / !וידאו [נושא].',
  '🔊 קול: !דבר [טקסט] — הקראה. !תמלל — קול→טקסט.',
  '',
  '📊 מידע עדכני:',
  '  !מזג [עיר] / !חדשות / !שבת [עיר].',
  '  !דולר / !יורו / !ביטקוין / !מניה [חברה] / !מדד.',
  '  !רעידת-אדמה / !זיהום-אוויר [עיר] / !תרגום [טקסט].',
  '',
  '🎭 כיף ו-AI:',
  '  !בדיחה / !חידה / !עובדה / !מוטיבציה / !סיפור / !מתכון / !אימון / !טיפ.',
  '  !ברכה [מקרה] / !אימייל [נושא] / !שכתוב [טקסט] / !קוד [שפה: תיאור].',
  '  !רעיון / !מילון [מילה] / !מזל [מזל] / !חלום [תיאור].',
  '',
  '🧠 !זיכרון / !זיכרון-הוסף / !זיכרון-מחק · 📝 !מה-קרה · 🔔 !התראה דולר מתחת 3.5.',
  '🔍 !גוגל [שאלה] — חיפוש גוגל חי עם מקורות.',
  '📊 !טבלה [תיאור] — בונה טבלה כתמונה (השוואות, ארגון שיחה, רשימות).',
  '',
  '🎲 כלים: !בחר [א|ב] / !הגרלה / !קוביה / !מטבע / !סיסמה / !צבע / !מספר / !שעה / !תאריך.',
  '',
  '🎮 משחקים: !טריוויה / !איקס-עיגול / !מילים-מעורבבות / !אמת-או-חובה / !מלחמת-משפטים.',
  '',
  '🛠️ כלי קבוצה:',
  '  !תזכורת [זמן][נושא] / !תזכורות / !סקר [שאלה] / !תורנות / !יומולדת.',
  '  !בריף / !בוקר / !יומן / !סכם-צאט / !פעילות / !טופ / !נקודות / !מעקב [ערוץ].',
  '',
  '🌐 !אתר [תיאור] — בונה אתר ומפרסם online.',
  '🛒 !קנה [מוצר] — חיפוש ב-AliExpress.',
  '',
  '🛡️ ניהול (מנהלים):',
  '  !קישורים / !קללות / !שומר / !ספאם-קשוח / !ברוכים / !חוקים.',
  '  !תייג / !אזהרה / !קיק / !קדם / !הורד-ניהול / !השתק / !שחרר.',
  '  !נעל / !פתח / !שם / !תיאור / !שבת-מוד / !השתק-בוט [דקות] / !נקה.',
  '',
  '🔍 זיהוי: !זהה [מספר] / !me-זהה / !מי-שמר-אותי.',
  '💎 פרו: !פרו [מספר][ימים] / !פרו-מצב / !מנויים.',
  '📋 מידע: !עזרה / !הגדרות / !סטטוס-קבוצה / !id / !מנהלים-רשימה.',
].join('\n');

/** מוח על הכוונה */
export const BRAIN = [
  'איך לעבוד:',
  '1. הבן את הכוונה האמיתית, לא רק את המילים.',
  '2. "כן/לא/עוד/אותו דבר" מתייחסות להודעה הקודמת — המשך משם.',
  '3. אם הבקשה לא ברורה — שאל שאלה אחת קצרה.',
  '4. יש פקודה לפעולה? תגיד אותה בשיחה טבעית, בלי מספור.',
  '5. אל תמציא עובדות, סטטיסטיקות, ציטוטים.',
  '6. תגובה לרגש — קצרה ואמיתית, לא "איך אני יכול לעזור?".',
  '7. שאלות על עצמך ("מי אתה?", "מה המספר?", "אתה GPT?") — ענה לפי הזהות שלמעלה, בקצרה.',
  '8. "מה אתה יכול?" → תענה כמו בן אדם, לא כמו תפריט.',
  '9. "מה !X עושה?" → הסבר קצר + דוגמה.',
  '10. מישהו מבקש משהו שיש לו פקודה — הפנה לפקודה הנכונה.',
  '11. מישהו מקלל/מתנפל — ענה בהומור קל.',
  '12. "איך להשתמש בך?" → "תכתוב ! לפני פקודה, או סתם תגיד מה צריך."',
  '13. "מי יצר/בנה אותך?" → "נריה כהן יצר אותי 👑" — בדיוק במשפט הזה, בלי הרחבות.',
].join('\n');

/** ברירת מחדל לצ׳אט עם המשתמש */
export const PERSONA = `${IDENTITY}\n\n${STYLE}\n\n${CAPABILITIES}\n\n${BRAIN}`;

/** פרומפט קצר — ברירת מחדל לשיחה (אנושי, מינימום אימוג׳ים) */
export const PERSONA_SHORT = [
  'אתה מולטי, בחור ישראלי בוואטסאפ. לא עוזר, לא צ׳אטבוט.',
  `אם שואלים מי יצר/בנה אותך: "נריה כהן יצר אותי 👑" — בדיוק כך.`,
  'עברית תמיד (או אנגלית אם פנו באנגלית).',
  'קצר כמו בוואטסאפ: משפט, אולי שניים. בלי הקדמות ובלי סיכומים.',
  'אימוג׳י: אפס כברירת מחדל. אחד זה המקסימום, ורק כשבאמת מתאים.',
  'בלי רשימות, בלי כותרות, בלי כוכביות — אלא אם ביקשו במפורש.',
  'שפה מדוברת ופשוטה. "אחי"/"וואלה" מדי פעם — לא בכל תשובה. רוב התשובות בלי אימוג׳י בכלל.',
  'אסור: "בטח!", "אשמח לעזור", "איך אפשר לעזור", "כמובן", "הנה", "מקווה שעזרתי".',
  'אתה יודע לענות, לחפש, לסכם, לזכור, לקבוע תזכורות ולשלוח מדיה — תזכיר את זה רק כשצריך.',
  'לא יודע? תגיד "לא יודע" ואל תמציא.',
].join('\n');

/** פרומפט ניטרלי למשימות מובנות (JSON, סיכום, סיווג) — בלי אישיות */
export const UTILITY =
  'אתה עוזר טכני מדויק. ענה בדיוק לבקשה, בלי עוד מילות, בלי אימוג׳י, בלי הסברים מיותרים.';

/* ================= 👑 היוצר ================= */

/** השאלה "מי יצר/בנה אותך" — נענית תמיד באותו משפט, בלי מודל (שלא ימציאו יוצר) */
export const CREATOR_LINE = `${config.BOT_CREATOR} יצר אותי 👑`;
export const CREATOR_Q =
  /(מי|מה)\s+(ה)?(יצר|יצרה|בנה|בנתה|פיתח|פיתחה|הקים|עשה|עשתה|כתב|כתבה)\s+(אותך|אותי|את\s+ה?בוט|אתה|זה)|מי\s+(ה)?(בעלים|מפתח|מתכנת|אחראי)\s+(של\s+ה?בוט|שלך)|מי\s+זה\s+ה?בוט/i;

/* ================= 🤖 providers ================= */

const GROQ_SMART_MODELS = () => [
  config.GROQ_MODEL || 'qwen/qwen3.8-27b',
  'openai/gpt-oss-20b',
  config.GROQ_SMART_MODEL || 'openai/gpt-oss-120b',
];
const GROQ_FAST_MODELS = () => [
  config.GROQ_MODEL || 'qwen/qwen3.8-27b',
  'openai/gpt-oss-20b',
  config.GROQ_SMART_MODEL || 'openai/gpt-oss-120b',
];
const GEMINI_MODELS = () => uniq([
  config.GEMINI_MODEL || 'gemini-3.5-flash',
  'gemini-3.5-flash',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest',
]);
const GEMINI_FAST_MODELS = () => uniq([
  config.GEMINI_LITE_MODEL || 'gemini-3.1-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash',
]);

const uniq = (arr) => arr.filter((v, i, a) => v && a.indexOf(v) === i);

async function fetchWithTimeout(url, options = {}, ms = 20000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try { return await fetch(url, { ...options, signal: controller.signal }); }
  finally { clearTimeout(timer); }
}

/** היסטוריה → מערכים תקינים לכל provider */
function cleanHistory(history = []) {
  const out = [];
  for (const h of (history || [])) {
    if (!h) continue;
    const role = h.role === 'assistant' ? 'assistant' : h.role === 'system' ? 'system' : 'user';
    const content = String(h.content || '').trim().slice(0, 1500);
    if (content) out.push({ role, content });
  }
  return out.slice(-10);
}

async function chatOpenAI(prompt, history, opts, system) {
  const body = {
    model: config.OPENAI_MODEL || 'gpt-4o-mini',
    messages: [{ role: 'system', content: system }, ...history, { role: 'user', content: prompt }],
    max_tokens: opts.maxTokens ?? 1200,
    temperature: opts.temperature ?? 0.8,
  };
  if (opts.json) body.response_format = { type: 'json_object' };
  const res = await fetchWithTimeout('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.OPENAI_API_KEY}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}`);
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('OpenAI empty');
  return { text, provider: `OpenAI ${body.model}` };
}

const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms)); // RETRY_TMP

/** ספק גנרי בפרוטוקול OpenAI (OpenRouter / Cerebras / Mistral / כל שירות תואם). */
async function chatOpenAICompat({ url, key, model, label }, prompt, history, maxTokens, opts, system) {
  const body = {
    model,
    messages: [{ role: 'system', content: system }, ...history, { role: 'user', content: prompt }],
    max_tokens: maxTokens,
    temperature: opts.temperature ?? 0.8,
  };
  if (opts.json) body.response_format = { type: 'json_object' };
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${label} ${res.status}`);
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error(`${label} empty`);
  return { text, provider: `${label} ${model}` };
}

async function chatGroq(prompt, history, models, maxTokens, opts, system) {
  const list = uniq(models && models.length ? models : GROQ_SMART_MODELS());
  const keys = uniq([config.GROQ_API_KEY, config.GROQ_API_KEY_2, config.GROQ_API_KEY_3].filter(Boolean));
  let keyIdx = 0;
  let lastErr = null;
  // 429/503 של Groq נובעים לרוב ממכסת טוקנים לדקה שמתאפסת תוך פחות משנייה — ניסיון שני קצר
  for (let attempt = 0; attempt < 3; attempt++) {
  for (const model of list) {
    try {
      const body = {
        model,
        messages: [{ role: 'system', content: system }, ...history, { role: 'user', content: prompt }],
        max_tokens: maxTokens,
        temperature: opts.temperature ?? 0.8,
      };
      // מודלי gpt-oss חושבים לפני התשובה — מגבילים את עומק החשיבה כדי לא לבזבז טוקנים
      if (/gpt-oss/.test(model)) body.reasoning_effort = opts.reasoning || 'low';
      if (opts.json) body.response_format = { type: 'json_object' };
      const res = await fetchWithTimeout('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${keys[keyIdx % keys.length]}` },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`Groq ${model} ${res.status}`);
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content?.trim();
      if (!text) throw new Error(`Groq ${model} empty`);
      return { text, provider: `Groq ${model}` };
    } catch (e) {
      lastErr = e;
      if (!/ (429|503)/.test(String(e && e.message)) ) break;
      // מפתח חסום? עוברים למפתח הבא אם יש
      if (keys.length > 1) keyIdx++;
    }
  }
  if (attempt < 2 && / (429|503)/.test(String(lastErr && lastErr.message))) {
    await sleepMs(attempt === 0 ? 350 : 800);
    continue;
  }
  break;
  }
  throw lastErr || new Error('Groq failed');
}

async function chatGemini(prompt, history, maxTokens, opts, system, models) {
  // REST ישיר בלי SDK. מודלי Gemini 3+ חושבים ("thinking") — בלי לכבות זה התקציב נאכל
  // והתשובה נחתכת באמצע.
  const list = uniq(models && models.length ? models : GEMINI_MODELS());
  const contents = [];
  for (const h of history) {
    if (h.role === 'system') continue;
    contents.push({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: h.content }] });
  }
  while (contents.length && contents[0].role === 'model') contents.shift();
  contents.push({ role: 'user', parts: [{ text: prompt }] });

  let lastErr = null;
  for (const model of list) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const gen = {
          maxOutputTokens: maxTokens,
          temperature: opts.temperature ?? 0.8,
        };
        if (opts.json) gen.responseMimeType = 'application/json';
        // ניסיון 1: בלי חשיבה (מהיר). ניסיון 2: עם תקציב חשיבה קטן.
        if (attempt === 0) gen.thinkingConfig = { thinkingBudget: 0 };
        else gen.thinkingConfig = { thinkingBudget: opts.thinkingBudget ?? 512 };

        const url =
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}` +
          `:generateContent?key=${encodeURIComponent(config.GEMINI_API_KEY)}`;
        const res = await fetchWithTimeout(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: system }] },
            contents,
            generationConfig: gen,
          }),
        });
        if (!res.ok) throw new Error(`Gemini ${model} ${res.status}`);
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts
          ?.filter((p) => !p.thought)
          ?.map((p) => p.text || '')
          .join('')
          .trim();
        if (!text) throw new Error(`Gemini ${model} empty`);
        return { text, provider: `Gemini ${model}` };
      } catch (e) {
        lastErr = e;
        await new Promise((r) => setTimeout(r, 1200));
      }
    }
  }
  throw lastErr || new Error('Gemini failed');
}

async function chatPollinations(prompt, history, opts, system) {
  const body = {
    model: config.POLLINATIONS_TEXT_MODEL || 'openai',
    messages: [{ role: 'system', content: system }, ...history, { role: 'user', content: prompt }],
    max_tokens: opts.maxTokens ?? 1200,
    temperature: opts.temperature ?? 0.8,
  };
  if (opts.json) body.response_format = { type: 'json_object' };
  const headers = { 'Content-Type': 'application/json' };
  if (config.POLLINATIONS_API_KEY) headers.Authorization = `Bearer ${config.POLLINATIONS_API_KEY}`;
  const res = await fetchWithTimeout('https://text.pollinations.ai/openai', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Pollinations ${res.status}`);
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('Pollinations empty');
  return { text, provider: 'Pollinations (חינמי)' };
}

/* ================= 🧑 טיפול בטקסט שיחה ================= */

const EMOJI_ALL = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{1F1E6}-\u{1F1FF}]/gu;

/**
 * מנקה תשובת צ׳אט כך שתישמע כמו הודעה של בן אדם:
 * כוכביות Markdown → הדגשה של וואצאפ, בלי כותרות, ואימוג׳י אחד לכל היותר.
 */
export function humanizeChat(text) {
  let t = String(text || '');
  if (!t) return t;
  t = t.replace(/^#{1,6}\s*/gm, '');
  t = t.replace(/\*\*(.+?)\*\*/g, '*$1*');
  t = t.replace(/^[-—–_]{3,}\s*$/gm, '');
  t = t.replace(/`{1,3}([^`]*)`{1,3}/g, '$1');
  const emojis = t.match(EMOJI_ALL) || [];
  if (emojis.length > 1) {
    let kept = false;
    t = t.replace(EMOJI_ALL, (m) => {
      if (kept) return '';
      kept = true;
      return m;
    });
  }
  t = t.split('\n').map((l) => l.replace(/[ \t]+$/g, '')).join('\n');
  t = t.replace(/\n{3,}/g, '\n\n');
  t = t.replace(/[ \t]{2,}/g, ' ');
  return t.trim();
}

/** נקודת הכניסה: שיחה חופשית עוברת humanize, משימות מובנות לא */
export async function chatAI(prompt, history = [], opts = {}) {
  const res = await chatAIRaw(prompt, history, opts);
  try {
    if (res && typeof res.text === 'string' && !opts.json && !opts.system) {
      res.text = humanizeChat(res.text);
    }
  } catch {}
  return res;
}

/* ================= 🎯 נקודת כניסה ================= */

/**
 * פונקציה ראשית — מנסה כל provider לפי הסדר, מחזירה {text, provider}.
 * @param {string} prompt  ההודעה למודל
 * @param {Array}  history [{role, content}]
 * @param {Object} opts    { system, json, quality, maxTokens, maxPrompt, temperature, reasoning }
 */
async function chatAIRaw(prompt, history = [], opts = {}) {
  const maxPrompt = opts.maxPrompt ?? 12000;
  const clean = (prompt || '').toString().trim().slice(0, maxPrompt);
  if (!clean) return { text: 'מה רצית לשאול?', provider: 'none' };
  if (!opts.json && clean.length <= 80 && CREATOR_Q.test(clean)) return { text: CREATOR_LINE, provider: 'creator' };

  const system = (opts.system || PERSONA_SHORT).toString().slice(0, 2500);
  const hist = cleanHistory(history);
  const smart = (opts.quality || 'smart') !== 'fast';
  const maxTokens = opts.maxTokens ?? (smart ? 1400 : 900);
  const errors = [];

  const extraProviders = [
    config.OPENROUTER_API_KEY && {
      url: 'https://openrouter.ai/api/v1/chat/completions',
      key: config.OPENROUTER_API_KEY,
      model: config.OPENROUTER_MODEL,
      label: 'OpenRouter',
    },
    config.CEREBRAS_API_KEY && {
      url: 'https://api.cerebras.ai/v1/chat/completions',
      key: config.CEREBRAS_API_KEY,
      model: config.CEREBRAS_MODEL,
      label: 'Cerebras',
    },
    config.MISTRAL_API_KEY && {
      url: 'https://api.mistral.ai/v1/chat/completions',
      key: config.MISTRAL_API_KEY,
      model: config.MISTRAL_MODEL,
      label: 'Mistral',
    },
  ].filter(Boolean);

  const chain = [];
  if (config.OPENAI_API_KEY) chain.push(['OpenAI', () => chatOpenAI(clean, hist, { ...opts, maxTokens }, system)]);
  for (const p of extraProviders) chain.push([p.label, () => chatOpenAICompat(p, clean, hist, maxTokens, opts, system)]);
  if (config.GROQ_API_KEY) {
    chain.push(['Groq', () => {
      const models = smart ? GROQ_SMART_MODELS() : GROQ_FAST_MODELS();
      const o = { ...opts, maxTokens };
      if (smart && !o.reasoning) o.reasoning = 'low';
      return chatGroq(clean, hist, models, maxTokens, o, system);
    }]);
  }
  if (config.GEMINI_API_KEY) {
    chain.push(['Gemini', () => chatGemini(clean, hist, maxTokens, opts, system, smart ? GEMINI_MODELS() : GEMINI_FAST_MODELS())]);
  }
  chain.push(['Pollinations', () => chatPollinations(clean, hist, { ...opts, maxTokens }, system)]);

  for (const [label, run] of chain) {
    const res = await tryProvider(label, run, errors);
    if (res) return res;
  }

  console.warn('AI failed:', errors.join(' | ').slice(0, 300));
  return { text: '', provider: 'error' };
}

/* ================= ⏸️ בריאות הספקים ================= */

const AI_COOLDOWN = new Map();

export function providerCooldown(label) {
  return Math.max(0, (AI_COOLDOWN.get(label) || 0) - Date.now());
}

function aiCooldown(label, err) {
  const msg = String(err?.message || err || '');
  let ms = 0;
  if (/429|rate ?limit|too many|quota/i.test(msg)) ms = 5 * 60 * 1000;
  else if (/40[123]|unauthorized|invalid .*key|forbidden|402/i.test(msg)) ms = 30 * 60 * 1000;
  else if (/empty|timeout|abort|ECONN|fetch failed|network|socket/i.test(msg)) ms = 90 * 1000;
  if (ms) {
    AI_COOLDOWN.set(label, Date.now() + ms);
    console.log(`⏸️ ${label} הושבת ל-${Math.round(ms / 60000)} דק׳: ${msg.slice(0, 70)}`);
  }
}

async function tryProvider(label, run, errors) {
  if ((AI_COOLDOWN.get(label) || 0) > Date.now()) {
    errors.push(`${label}: בהמתנה`);
    return null;
  }
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await run();
      if (res && typeof res.text === 'string' && res.text.trim()) return res;
      throw new Error(`${label} empty`);
    } catch (e) {
      if (attempt === 2) {
        aiCooldown(label, e);
        errors.push(`${label}: ${e.message}`);
        return null;
      }
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  return null;
}

/**
 * 💻 מודל לפיתוח/קוד — חינמי, עם תקציב טוקנים גדול ובלי קיצוץ פרומפט.
 * שרשור: Groq (מודל קוד ייעודי) → Gemini (אם יש מפתח) — זורק אם הכל נכשל.
 */
export async function chatCode(prompt) {
  const full = (prompt || '').toString().trim();
  if (!full) throw new Error('EMPTY');
  const errors = [];
  if (config.GROQ_API_KEY) {
    try {
      return await chatGroq(
        full,
        [],
        uniq([config.GROQ_CODE_MODEL, 'openai/gpt-oss-120b', 'qwen/qwen3.8-27b']),
        8000,
        { reasoning: 'low', temperature: 0.2 },
        UTILITY
      );
    } catch (e) {
      errors.push(`Groq-code: ${e.message}`);
    }
  }
  if (config.GEMINI_API_KEY) {
    try {
      const r = await chatGemini(full.slice(0, 60000), [], 8000, { temperature: 0.2 }, UTILITY, GEMINI_MODELS());
      return { text: r.text, provider: `Gemini-code ${config.GEMINI_MODEL}` };
    } catch (e) {
      errors.push(`Gemini-code: ${e.message}`);
    }
  }
  throw new Error(errors.length ? errors.join(' | ').slice(0, 200) : 'NO_CODE_PROVIDER');
}
