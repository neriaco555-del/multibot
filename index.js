/**
 * 🤖 בוט וואטסאפ AI משוכלל — גרסה 2.0
 *
 * יכולות:
 * - 💬 צ'אט AI (OpenAI → Groq → Gemini → Pollinations חינמי, אוטומטי)
 * - 🎨 יצירת תמונות (DALL-E 3 אם יש מפתח, אחרת FLUX חינמי)
 * - 🎵 שירים + 🎬 סרטונים — חיפוש YouTube והחזרת קישורים חוקיים
 * - ⭐ סטיקרים — מתמונה שנשלחת / בתגובה לתמונה
 * - 🔊 דיבור (TTS) — הופך טקסט להודעה קולית
 * - 👥 תמיכה מלאה בקבוצות (עם קידומת ! או תיוג) + צ'אט פרטי
 */
import qrcode from 'qrcode-terminal';
import pino from 'pino';
import http from 'node:http';
import { AsyncLocalStorage } from 'node:async_hooks';
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  fetchLatestWaWebVersion,
  downloadMediaMessage,
} from '@whiskeysockets/baileys';

import { config, isGroupAllowed } from './config.js';
import { chatAI } from './ai-chat.js';
import { generateImage } from './ai-image.js';
import { searchYouTube, formatMediaResults, rankVideos } from './media-search.js';
import { toStickerBuffer } from './sticker-utils.js';



import { sendAdNow, adsStatus, saveAdsConfig } from './ads.js';
import { dealsTick, sendDealNow, handleDealsCommand, isDealTarget, refreshLiveGroups } from './deals.js';
import { getShabbatRange, getShabbatCitiesTimes, SHABBAT_CITIES } from './more.js';
import { renderXO, xoApply, isScrambleAnswer } from './games.js';

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { translateText, searchWeb } from './web-search.js';

import { gdata, save as saveStore, logMessage, recentChat, addPoint, addPoints, spamCheck, mergeKnownGroups, learnPair, listLearned, forgetLearned, matchLearned, addContent, listContent, delContent, pickContent } from './advanced.js';
import { hasBlockedLink, hasCurse, cleanCurseWord, isMuted, deleteMsg, isSenderAdmin, isBotAdmin, listAdmins, extractTarget, addWarn, getWarns, clearWarns, clearWarnsAll, mergeWarnAlias, muteUser, unmuteUser, buildWelcome, invalidateMeta, resolveCanonical, kickParticipant, getGroupMeta } from './admin.js';
import { transcribeAudio, downloadYouTubeAudio, downloadVideoFromUrl, resolveMediaUrls, uploadToLitterbox, uploadToCatbox, compressVideoForWhatsApp, describeImage } from './aimedia.js';
import { isChatGroup, syncChatGroups } from './chatgroups.js';
import { isAssistantGroup, setAssistantGroup, assistantGate, markEngaged, stripBotName, buildTable, renderTablePng, tableToText,
  rateCheck, memAdd, memDel, memList, assistantContext, assistantMenu, callsBot, recapChat, summarizeVoice,
  parseAlertArgs, alertAdd, alertList, alertDel, fmtAlert, startAssistantJobs } from './assistant.js';
import { isArchiveGroup, syncArchiveGroups, archiveMessage } from './archive.js';
import { attachStatusAudience, startStatuses } from './statuses.js';
import { handleStatusSignup } from './status-signup.js';
import { startShorts, isShortsGroup } from './shorts.js';
import { startTgBridge, forwardGroupToBots, connectTgBot, disconnectTgBot, listTgBots } from './tgbridge.js';
import { publishFromGroup, publishText, isPublishGroup, isPublishContent } from './publish.js';
import { gateSync, gateOnParticipants, gateIsMember, GATE_URL } from './gate.js';


import { normPhone } from './subs.js';
import { normalizeNaturalCommand, aiUnderstand, aiChat, KNOWN_FIRST, parseSunoRequest } from './nlp.js';
import { handleGroupTools, tickGroupTools, phishingEnabled, isSuspiciousLink } from './grouptools.js';
import { smartGuard, guardCommands } from './smartguard.js';
import { sunoHasAuth, sunoGenerate, SUNO_SETUP_HELP } from './suno-mcp.js';

const HELP_1 = `🤖 *${config.BOT_NAME} — מדריך מלא (חלק 1: AI ומדיה)*

כל הפקודות מתחילות ב-${config.BOT_PREFIX}. הבוט עונה רק לפקודות מפורשות — הוא לא מתערב בשיחות רגילות.
כתוב פקודה *בלי תוכן* (למשל ${config.BOT_PREFIX}תמונה) להסבר נוסף.
💡 *טיפ:* אפשר לכתוב חופשי — למשל ${config.BOT_PREFIX}צור לי תמונה של חתול · ${config.BOT_PREFIX}תשמיע שיר · ${config.BOT_PREFIX}מה מזג האוויר בחיפה

━━━━━━━━━━━━━━
💬 *${config.BOT_PREFIX}שאל <שאלה> — צ'אט חכם בעברית*
שאל כל דבר: הסברים, רעיונות, עזרה בלימודים, מתכונים, כל נושא.
📅 כשזה שאלה לידע/חדשות/עובדות — הבוט מחפש בגוגל *אוטומטית* ועונה לפי התוצאות.
דוגמאות:
• ${config.BOT_PREFIX}שאל מה ההבדל בין חור שחור לחור תולעת?
• ${config.BOT_PREFIX}שאל תן לי רעיון למתנה לאמא
• ${config.BOT_PREFIX}שאל איך מכינים פנקייק?

━━━━━━━━━━━━━━
🎨 *${config.BOT_PREFIX}תמונה <תיאור> — יצירת תמונת AI*
מתאר מה רוצים לראות והבוט יוצר תמונה חדשה (Gemini Nano Banana אם יש מפתח, אחרת Pollinations חינמי).
אפשר בעברית — מתורגם אוטומטית לאנגלית לאיכות מקסימלית.
טיפים: הוסף צבעים, רקע וסגנון (ריאליסטי / מצויר / פיקסאר / אנימה).
לוקח כדקה (מודל איכותי וחינמי).
דוגמאות:
• ${config.BOT_PREFIX}תמונה ארנב לבן חמוד בדשא
• ${config.BOT_PREFIX}צייר טירת פנטזיה מעל עננים בשקיעה
• ${config.BOT_PREFIX}תמונה מכונית ספורט אדומה בגשם, ריאליסטי
מילים נרדפות: צייר, ציור, תצייר.

━━━━━━━━━━━━━━
🎵 *${config.BOT_PREFIX}שיר <שם + זמר> — חיפוש שיר*
מחפש ביוטיוב ומחזיר קישורים + תמונה (קישורים חוקיים בלבד).
דוגמאות:
• ${config.BOT_PREFIX}שיר עומר אדם מלכת הדור
• ${config.BOT_PREFIX}שיר Imagine Dragons Believer
מילים נרדפות: מוזיקה, נגן.

🎼 *יצירת שיר/מנגינה חדשה עם Suno — בשפה חופשית!*
פשוט כתבו מה אתם רוצים, בלי פקודה:
• "תעשה לי שיר על הים בסגנון פופ"
• "תעשה שיר עם המילים: ..." (המילים שלכם)
• "תעשה לי מנגינה רגועה של פסנתר"
Suno יוצר שיר אמיתי עם שירה 🎤 (נדרש חיבור חד-פעמי של הבעלים: npm run suno-login).

━━━━━━━━━━━━━━
🎬 *${config.BOT_PREFIX}וידאו <נושא> — חיפוש סרטון*
מחזיר 3 סרטונים מיוטיוב עם קישורים.
דוגמאות:
• ${config.BOT_PREFIX}וידאו איך מכינים חומוס
• ${config.BOT_PREFIX}סרטון שערים של מסי
מילים נרדפות: סרטון, סרטונים, יוטיוב.

🎬 *${config.BOT_PREFIX}סרט <שם> — הורדת סרטון*
מחזיר 5 אפשרויות; כותבים מספר 1-5 והבוט מוריד רק את הנבחר (עד ~100MB).
הבוט שולח באיכות מלאה. רק אם וואטסאפ דוחה את הקובץ — הוא דוחס ל~2MB וגם נותן קישור לאיכות מלאה.
🔗 אפשר גם לשלוח קישור ישיר (עמוד/קובץ וידאו מהאתר) — הבוט יוריד אותו.

━━━━━━━━━━━━━━
 ⭐ *${config.BOT_PREFIX}סטיקר — יצירת מדבקה*
 שלוש דרכים:
 1. שלח תמונה/סרטון קצר וכתוב בכיתוב: ${config.BOT_PREFIX}סטיקר
 2. הגב (Reply) לתמונה/סרטון וכתוב: ${config.BOT_PREFIX}סטיקר
 3. ${config.BOT_PREFIX}סטיקר חתול אסטרונאוט — יצירה מאפס עם מודל חינמי + רקע שקוף! ✨
 4. ${config.BOT_PREFIX}סטיקר חתול | יום יבוא / ותהיה מנגב כמוני — עם כיתוב! 💬
 תמונה → 512x512. יצירה מה-AI יוצאת עם רקע שקוף כמו סטיקר אמיתי. סרטון (עד 8 שניות) → מדבקה מונפשת! 🎞️

━━━━━━━━━━━━━━
🔊 *${config.BOT_PREFIX}דבר <טקסט> — הודעה קולית בעברית*
הבוט מקריא ושולח הקלטה (עד ~900 תווים).
דוגמאות:
• ${config.BOT_PREFIX}דבר שלום לכולם, מה נשמע?
• ${config.BOT_PREFIX}דבר מזל טוב ליום ההולדת!
אפשר לשנות קול: ${config.BOT_PREFIX}קול גברי / נשי / רגיל.


 ━━━━━━━━━━━━━━
 ℹ️ *${config.BOT_PREFIX}מצב — מה פעיל כרגע*
 מציג אילו מנועי AI, חיפוש ותמונות מחוברים עכשיו.`;

const HELP_2 = `🔍 *מדריך מלא (חלק 2: חיפושים, כלים ומידע חי)*

━━━━━━━━━━━━━━
🖼️ *${config.BOT_PREFIX}תמונות <נושא> — תמונות אמיתיות מהרשת*
חיפוש תמונות קיימות (רישיונות פתוחים), לא יצירה.
ליצירת תמונה חדשה עם AI: ${config.BOT_PREFIX}תמונה (יחיד).
דוגמאות:
• ${config.BOT_PREFIX}תמונות שקיעה בים
• ${config.BOT_PREFIX}תמונות ארנב חמוד

━━━━━━━━━━━━━━
🌍 *${config.BOT_PREFIX}תרגם <טקסט> — עברית↔אנגלית*
הכיוון אוטומטי לפי השפה שכתבת.
דוגמאות:
• ${config.BOT_PREFIX}תרגם שלום עולם
• ${config.BOT_PREFIX}תרגם Good morning

━━━━━━━━━━━━━━
🌤️ *${config.BOT_PREFIX}מזג <עיר> — מזג אוויר חי*
טמפרטורה עכשיו + מקסימום/מינימום היום + לחות + רוח. נתונים חיים.
עובד בעברית ובאנגלית.
דוגמאות:
• ${config.BOT_PREFIX}מזג תל אביב
• ${config.BOT_PREFIX}מזג ירושלים

━━━━━━━━━━━━━━
🔳 *${config.BOT_PREFIX}qr <טקסט> — יצירת ברקוד*
מחזיר תמונת QR לסריקה (טוב לקישורים).
דוגמאות:
• ${config.BOT_PREFIX}qr https://example.com
• ${config.BOT_PREFIX}ברקוד שלום לכולם

━━━━━━━━━━━━━━
📰 *${config.BOT_PREFIX}חדשות — החדשות החמות*
5 כותרות עדכניות מישראל עכשיו. בלי תוכן — פשוט ${config.BOT_PREFIX}חדשות.


━━━━━━━━━━━━━━
💵 *${config.BOT_PREFIX}דולר — שערי מטבע*
שערי דולר, יורו וליש״ט בשקלים (מתעדכן יומית). בלי תוכן.
אפשר גם: ${config.BOT_PREFIX}שערים-יומי on — עדכון אוטומטי כל בוקר 9:00.

 ━━━━━━━━━━━━━━
 🪙 *${config.BOT_PREFIX}ביטקוין — מחירי קריפטו*
 ביטקוין, את׳ריום, סולנה ודוג׳קוין בדולר ובשקל. בלי תוכן.

 ━━━━━━━━━━━━━━
 🕯️ *${config.BOT_PREFIX}שבת [עיר] — זמני שבת וחג*
 הדלקת נרות, הבדלה, פרשה וחג קרוב.
 דוגמאות:
 • ${config.BOT_PREFIX}שבת
 • ${config.BOT_PREFIX}שבת תל אביב

 ━━━━━━━━━━━━━━
 📈 *${config.BOT_PREFIX}מניה <סימול> — מחיר חי*
 מניות ארה״ב + תל אביב + קריפטו (BTC-USD).
 דוגמאות:
 • ${config.BOT_PREFIX}מניה AAPL
 • ${config.BOT_PREFIX}מניה TSLA

 ━━━━━━━━━━━━━━
 🔗 *${config.BOT_PREFIX}קצר <קישור> — קיצור קישורים*
 דוגמה: ${config.BOT_PREFIX}קצר https://example.com/abc/def

 ━━━━━━━━━━━━━━
 🌍 *${config.BOT_PREFIX}רעידת-אדמה [ישראל] — רעידות 24 שעות*
 • ${config.BOT_PREFIX}רעידת-אדמה — החזקות בעולם
 • ${config.BOT_PREFIX}רעידת-אדמה ישראל — רק בסביבת ישראל

 ━━━━━━━━━━━━━━
 😷 *${config.BOT_PREFIX}זיהום-אוויר [עיר] — מדד AQI חי*
 דוגמה: ${config.BOT_PREFIX}זיהום-אוויר תל אביב

 ━━━━━━━━━━━━━━
 📊 *${config.BOT_PREFIX}מדדים — TA-35 + S&P500*
 • ${config.BOT_PREFIX}מדד — שני המדדים המובילים
 • ${config.BOT_PREFIX}מדד זהב | נפט | נסד"ק | s&p`;

const HELP_3 = `✨ *מדריך מלא (חלק 3: כלי AI וכיף)*

כל הכלים רצים על ה-AI. חלק דורשים טקסט (מסומן <...>), חלק עובדים גם בלי.

━━━━━━━━━━━━━━
😂 *${config.BOT_PREFIX}בדיחה [נושא]* — בדיחה מצחיקה בעברית.
• ${config.BOT_PREFIX}בדיחה
• ${config.BOT_PREFIX}בדיחה על תכנתים

━━━━━━━━━━━━━━
🧩 *${config.BOT_PREFIX}חידה* — חידת היגיון עם רמזים + פתרון בסוף.

━━━━━━━━━━━━━━
🤯 *${config.BOT_PREFIX}עובדה [נושא]* — עובדה מפתיעה.
• ${config.BOT_PREFIX}עובדה
• ${config.BOT_PREFIX}עובדה על חלל

━━━━━━━━━━━━━━
💪 *${config.BOT_PREFIX}מוטיבציה [נושא]* — משפט מעורר השראה.

━━━━━━━━━━━━━━
📖 *${config.BOT_PREFIX}סיפור <נושא>* — סיפור קצר עד 150 מילים.
• ${config.BOT_PREFIX}סיפור דרקון חברותי

━━━━━━━━━━━━━━
🍳 *${config.BOT_PREFIX}מתכון <מנה>* — מצרכים עם כמויות + שלבי הכנה.
• ${config.BOT_PREFIX}מתכון פנקייק

━━━━━━━━━━━━━━
🏋️ *${config.BOT_PREFIX}אימון [מטרה]* — אימון ביתי עם חזרות.
• ${config.BOT_PREFIX}אימון בטן

━━━━━━━━━━━━━━
💡 *${config.BOT_PREFIX}טיפ [תחום]* — טיפ יומי מעשי.

━━━━━━━━━━━━━━
💌 *${config.BOT_PREFIX}ברכה <אירוע>* — ברכה חמה עד 100 מילים.
• ${config.BOT_PREFIX}ברכה יום הולדת לאבא

━━━━━━━━━━━━━━
📧 *${config.BOT_PREFIX}אימייל <נושא>* — ניסוח אימייל מנומס כולל שורת נושא.
מילה נרדפת: מייל.

━━━━━━━━━━━━━━
📝 *${config.BOT_PREFIX}סיכום <טקסט>* — סיכום ב-3-5 נקודות.
מילה נרדפת: סכם.

━━━━━━━━━━━━━━
✍️ *${config.BOT_PREFIX}שכתוב <טקסט>* — ניסוח מחדש יפה וברור.
מילה נרדפת: נסח.

━━━━━━━━━━━━━━
💻 *${config.BOT_PREFIX}קוד <בקשה>* — כתיבת קוד + הסבר שורה.
• ${config.BOT_PREFIX}קוד פונקציה שמחשבת עצרת בפייתון
מילה נרדפת: תכנת.

━━━━━━━━━━━━━━
🌟 *${config.BOT_PREFIX}רעיון <נושא>* — 3 רעיונות יצירתיים.

━━━━━━━━━━━━━━
🌙 *${config.BOT_PREFIX}חלום <תיאור>* — פירוש חיובי (לבידור בלבד ✨).

━━━━━━━━━━━━━━
🔮 *${config.BOT_PREFIX}מזל <מזל>* — הורוסקופ יומי משעשע (לבידור ✨).
• ${config.BOT_PREFIX}מזל אריה

━━━━━━━━━━━━━━
📖 *${config.BOT_PREFIX}מילון <מילה>* — פירוש + דוגמה במשפט + תרגום.
• ${config.BOT_PREFIX}מילון אהבה

━━━━━━━━━━━━━━
🌍 *${config.BOT_PREFIX}מדינה <שם>* — בירה, אוכלוסייה, שפה, מטבע + עובדה.
• ${config.BOT_PREFIX}מדינה יפן

━━━━━━━━━━━━━━
🎲 *כיף מקומי (בלי אינטרנט):*
• ${config.BOT_PREFIX}קוביה [פאות] — הטלת קוביה (ברירת מחדל 6)
• ${config.BOT_PREFIX}מטבע — עץ או פלי
• ${config.BOT_PREFIX}בחר א | ב | ג — בחירה רנדומלית (מפריד: | או פסיק או שורה)
• ${config.BOT_PREFIX}הגרלה דני, יוסי, נועה — הגרלה בין שמות
• ${config.BOT_PREFIX}סיסמה [אורך] — סיסמה חזקה (ברירת מחדל 12)
• ${config.BOT_PREFIX}מספר [מינימום מקסימום] — מספר רנדומלי
• ${config.BOT_PREFIX}צבע — צבע HEX + RGB
• ${config.BOT_PREFIX}תאריך — התאריך העברי/לועזי היום
• ${config.BOT_PREFIX}שעה <עיר> — שעה נוכחית בעולם (ירושלים, לונדון, ניו יורק, טוקיו ועוד)
 • ${config.BOT_PREFIX}עד <תאריך> — ספירה לאחור. דוגמה: ${config.BOT_PREFIX}עד 25.12.2026
 • ${config.BOT_PREFIX}תזכורת 30 <טקסט> — בעוד דקות
 • ${config.BOT_PREFIX}תזכורת 18:30 <טקסט> — היום/מחר בשעה
 • ${config.BOT_PREFIX}תזכורת 25.12 08:00 <טקסט> — בתאריך
 • ${config.BOT_PREFIX}תזכורת יומית 08:00 <טקסט> — כל יום! (נשמר תמיד)
 • ${config.BOT_PREFIX}תזכורות — רשימה | ${config.BOT_PREFIX}מחק-תזכורת 1 — מחיקה

━━━━━━━━━━━━━━
🐶 *חיות חמודות (בלי תוכן — תמונה מיד!):*
• ${config.BOT_PREFIX}כלב — תמונת כלב רנדומלית
• ${config.BOT_PREFIX}חתול — תמונת חתול רנדומלית
• ${config.BOT_PREFIX}שועל — תמונת שועל רנדומלית

━━━━━━━━━━━━━━
🎮 *${config.BOT_PREFIX}איקס-עיגול — משחק 3x3*
• ${config.BOT_PREFIX}איקס-עיגול @פלוני @אלמוני — משחק מיידי בין שניהם
• ${config.BOT_PREFIX}איקס-עיגול — מזמין למשחק, יריב כותב אותו דבר
• אחר כך: שולחים *מספר 1-9* לתא. המנצח/ת: 10 נקודות.
• ${config.BOT_PREFIX}איקס-עיגול ביטול — ביטול המשחק

━━━━━━━━━━━━━━
🧩 *${config.BOT_PREFIX}מילים-מעורבבות — פיענוח מהיר*
מילה בעברית מעורבבת. עונים *בלי !* — ראשון/ה: 3 נקודות. סבב 5 דקות.

━━━━━━━━━━━━━━
🫢 *${config.BOT_PREFIX}אמת-או-חובה [אמת|חובה]*
רנדומלי אם לא כותבים. בלי AI — מהיר ותמיד עובד.

━━━━━━━━━━━━━━
⚔️ *${config.BOT_PREFIX}מלחמת-משפטים — קרב משפטים קבוצתי*
1) ${config.BOT_PREFIX}מלחמת-משפטים — פתיחה מצחיקה
2) ${config.BOT_PREFIX}משפט <המשפט שלך> — הגשה (90 שניות, עד 4)
3) הצבעה עם *1 / 2 / 3*. המנצח/ת: 10 נקודות.`;
const HELP_TEXT = HELP_1; // תאימות לאחור

// עזרה קצרה: רשימת יכולות בלבד (בלי פירוט פקודות)
const HELP_SHORT = `🤖 *${config.BOT_NAME} — מה אני יודע לעשות?*

כתוב ${config.BOT_PREFIX} + מה שאתה רוצה במילים שלך — אני מבין לבד, לא צריך לזכור פקודות.
💡 *להמשך שיחה:* הגב (↩️ reply) להודעה שלי — גם בלי !, בכל נושא (כולל חיפוש סרטונים).

💬 *לשאול ולשוחח* — כל שאלה, הסבר, רעיון
🎨 *ליצור תמונות* — "תכין לי תמונה של…"
🎵 *מוזיקה וסרטונים* — חיפוש קישורים מיוטיוב
⭐ *סטיקרים* — מתמונה או יצירה מאפס
🔊 *הקראה בקול* — הופך טקסט להודעה קולית
🌤️ *מידע חי* — מזג אוויר, חדשות, מטבע, שבת, מניות
😂 *כיף* — בדיחות, חידות, טריוויה, משחקי קבוצה
📸 *תמונת פרופיל* — תייג מישהו והבוט חושף אותו 😂
⏰ *לקבוצה* — תזכורות, סקרים, תורנויות, ימי הולדת
💼 *עבודות* — משרות אמיתיות מכל הסוגים והגילאים (JobMaster + Job Scouter)
🌐 *יצירת אתרים* — תיאור במילים שלך, מקבל כתובת לאתר חי
🔍 *זיהוי מספרים* — רק בפרטי: ${config.BOT_PREFIX}זהה (מחזיר שם + קובץ אנשי קשר)
👀 *צפיות בסטטוס* — ${config.BOT_PREFIX}מי-צפה (מי שמר אותך ולא שמור אצלך + קובץ)
🕵️ *מי שמר אותי* — ${config.BOT_PREFIX}מי-שמר-אותי (דו״ח מסודר) · ${config.BOT_PREFIX}סריקה-עמוקה (חברי קבוצות) · ${config.BOT_PREFIX}בדוק-שמירה <מספרים>
📇 *רשת Me* — ${config.BOT_PREFIX}me-התחבר · ${config.BOT_PREFIX}me-זהה <מספרים> (זיהוי עולמי)

📌 דוגמאות:
• ${config.BOT_PREFIX}תכין לי תמונה של חתול אסטרונאוט
• ${config.BOT_PREFIX}מה מזג האוויר בחיפה?
• ${config.BOT_PREFIX}תזכיר לי בעוד שעה להוציא עוף

📖 למדריך המלא: ${config.BOT_PREFIX}מדריך | 🛡️ למנהלים: ${config.BOT_PREFIX}מנהלים`;

const HELP_4 = `🚀 *מדריך מלא (חלק 4: קבוצה מתקדמת)*

━━━━━━━━━━━━━━
🧠 *${config.BOT_PREFIX}אישיות <סגנון> — סגנון דיבור לבוט*
הבוט עונה בסגנון שתבחר עד לביטול.
• ${config.BOT_PREFIX}אישיות פיראט מצחיק
• ${config.BOT_PREFIX}אישיות פרופסור רציני
• ${config.BOT_PREFIX}אישיות — מציג נוכחית
• ${config.BOT_PREFIX}אישיות נקה — ביטול

━━━━━━━━━━━━━━
📝 *${config.BOT_PREFIX}סכם-צאט — סיכום השיחה*
מסכם את 50 ההודעות האחרונות בקבוצה: נושאים, החלטות, שאלות פתוחות.

━━━━━━━━━━━━━━
🎙️ *${config.BOT_PREFIX}תמלל — כתיבת הקלטה*
הגב (Reply) להודעה קולית עם ${config.BOT_PREFIX}תמלל והבוט יכתוב מילה במילה מה נאמר (עברית, Whisper AI).

━━━━━━━━━━━━━━
🎯 *${config.BOT_PREFIX}טריוויה — שאלת ניקוד*
שאלה אמריקאית עם 4 אפשרויות, 90 שניות, 5 נקודות למנצח.
עונים באות (א/ב/ג/ד) או מספר (1-4) — גם בלי !.
תשובה נכונה מקבלת ברכה, שגויה = שקט (לא מתערבים).

 ━━━━━━━━━━━━━━
 🏆 *${config.BOT_PREFIX}טופ — המובילים* | 🎖️ *${config.BOT_PREFIX}נקודות — שלי*
 נקודה לכל הודעה (עד אחת לדקה) + 5 לטריוויה. נשמר תמיד.

 ━━━━━━━━━━━━━━
 📊 *${config.BOT_PREFIX}פעילות — דוח שבועי*
 סיכום 7 ימים: סה״כ הודעות + 5 הכי פעילים.

━━━━━━━━━━━━━━
🎂 *${config.BOT_PREFIX}יומולדת <תאריך> — רישום*
• ${config.BOT_PREFIX}יומולדת 25.12 — רושם אותך, והבוט מברך אוטומטית בבוקר היום הגדול
• ${config.BOT_PREFIX}יומולדת — רשימת הרשומים

━━━━━━━━━━━━━━
📊 *${config.BOT_PREFIX}סקר <שאלה> | א | ב — סקר קבוצתי*
• יצירה: ${config.BOT_PREFIX}סקר איפה נפגשים? | פארק | קניון | ים
• הצבעה: שולחים את מספר האפשרות (1/2/3) — בלי !
• ${config.BOT_PREFIX}סקר-תוצאות — תוצאות | ${config.BOT_PREFIX}סקר-סגור — סגירה

━━━━━━━━━━━━━━
✂️ *${config.BOT_PREFIX}חתוך <שניות> — חיתוך הקלטה*
הגב להודעה קולית עם מספר שניות, מקבל את ההתחלה כהקלטה חדשה.
• ${config.BOT_PREFIX}חתוך 20

━━━━━━━━━━━━━━
⭐ *${config.BOT_PREFIX}אוטו-סטיקר on/off*
כשפעיל — כל תמונה בקבוצה הופכת לסטיקר אוטומטית (בלי פקודה).
• ${config.BOT_PREFIX}אוטו-סטיקר — מציג מצב

━━━━━━━━━━━━━━
🌍 *${config.BOT_PREFIX}אוטו-תרגם on/off*
כשפעיל — כל הודעה באנגלית מתורגמת אוטומטית לעברית.
(רק להודעות רגילות, לא לפקודות — ולא מתערב מעבר לזה).

━━━━━━━━━━━━━━
🎤 *${config.BOT_PREFIX}קול <רגיל|גברי|נשי> — קול ההקראה*
משפיע על ${config.BOT_PREFIX}דבר. בלי תוכן — מציג נוכחי.

━━━━━━━━━━━━━━
📅 *אירועים קבוצתיים*
• הוספה: ${config.BOT_PREFIX}אירוע 25.12 מסיבת חנוכה
• רשימה: ${config.BOT_PREFIX}אירועים (רק עתידיים, מסודר)

━━━━━━━━━━━━━━
🌅 *${config.BOT_PREFIX}בוקר on/off [עיר] — בוקר-טוב יומי*
כל בוקר 8:00: ברכה + מזג אוויר של העיר.
• ${config.BOT_PREFIX}בוקר on תל אביב
• ${config.BOT_PREFIX}בוקר — מציג מצב

 ━━━━━━━━━━━━━━
 💹 *${config.BOT_PREFIX}שערים-יומי on/off*
 כל בוקר 9:00: שערי מטבע + קריפטו אוטומטית.

 ━━━━━━━━━━━━━━
 📰 *${config.BOT_PREFIX}בריף on/off [עיר] — בריף בוקר יומי*
 כל בוקר 7:30: חדשות + מזג אוויר + שערים אוטומטית.
 • ${config.BOT_PREFIX}בריף on תל אביב
 • ${config.BOT_PREFIX}בריף — מציג מצב

 ━━━━━━━━━━━━━━
  🕯️ *${config.BOT_PREFIX}שבת-מוד on/off — שבת אוטומטית (מנהלים)*
 חצי שעה לפני כניסת שבת (ירושלים): הקבוצה ננעלת והבוט שותק לגמרי עד צאתה, ונפתח לבד + שולח תמונת AI של זמני שבת בערים נבחרות.
  • ${config.BOT_PREFIX}שבת-מוד — מצב + זמנים

━━━━━━━━━━━━━━
 🔔 *${config.BOT_PREFIX}מעקב <ערוץ> — התראה על סרטון חדש*
 • ${config.BOT_PREFIX}מעקב כאן 11 — הוספה לפי שם (גם לא מדויק!)
 • ${config.BOT_PREFIX}מעקב @KAN11 — לפי handle
 • ${config.BOT_PREFIX}מעקב UC_x5XG1OV2P6uZZ5FSM9Ttw — לפי מזהה (מתחיל ב-UC)
 • ${config.BOT_PREFIX}מעקב — רשימת מעקבים
 • ${config.BOT_PREFIX}הסר-מעקב <id> — הסרה
 הבוט בודק כל חצי שעה ומודיע על סרטונים חדשים.

━━━━━━━━━━━━━━
📋 *${config.BOT_PREFIX}תורנות — חלוקת תורנויות שבועית*
• ${config.BOT_PREFIX}תורנות הוסף @משתמש (או שם) — הוספה
• ${config.BOT_PREFIX}תורנות — הרשימה + מי עכשיו
• ${config.BOT_PREFIX}תורנות הבא | ${config.BOT_PREFIX}תורנות הסר | ${config.BOT_PREFIX}תורנות נקה

━━━━━━━━━━━━━━
🔕 *${config.BOT_PREFIX}השתק-בוט <דקות> — שקט זמני*
הבוט לא ענה לכלום ל-X דקות (בתורנות/סרט/אירוע זה נוח).
• ${config.BOT_PREFIX}השתק-בוט 30
• ${config.BOT_PREFIX}פתח-בוט — פתיחה מוקדמת

━━━━━━━━━━━━━━
🗑️ *${config.BOT_PREFIX}נקה — מחיקת תשובה אחרונה של הבוט*
 הגב (Reply) על הודעה של הבוט וכתוב ${config.BOT_PREFIX}נקה.
 (נדרש שהבוט מנהל בקבוצה)

━━━━━━━━━━━━━━
📊 *${config.BOT_PREFIX}סטטוס-קבוצה — מה קורה כאן*
חברים, מנהלים, תאריך יצירה, מעמד הבוט וכל מה שפועל כרגע.

━━━━━━━━━━━━━━
📔 *${config.BOT_PREFIX}יומן — סיכום שיחת היום*
5 שורות משעשעות על מה קרה בקבוצה היום.

━━━━━━━━━━━━━━
🛡️ *כללי התנהגות של הבוט:*
• עונה רק לפקודות עם ${config.BOT_PREFIX} (או תיוג) — לא מתערב בשיחות
• לא עונה בפרטי — רק בקבוצה המורשית
• לא עונה לעצמו — אין לופים
• שקט בתשובות שגויות בטריוויה, שקט בהצבעות — רק תוצאות כשמבקשים`;

// 🛡️ חלק 5 — ניהול קבוצה (חדש, לא שובר את הקיים). עזרה נפרדת: !מנהלים
const HELP_5 = `🛡️ *מדריך מנהלים (חלק 5 — רק למנהלי הקבוצה!)*

⚠️ *הגדרה — רק מנהלים.* צפייה (כמו ${config.BOT_PREFIX}הגדרות / ${config.BOT_PREFIX}חוקים) פתוחה לכולם.
🤖 לפעולות מחיקה / הרחקה / נעילה — *הבוט עצמו חייב להיות מנהל* בקבוצה.

━━━━━━━━━━━━━━
🔗 *הסרת קישורים אוטומטית*
• ${config.BOT_PREFIX}קישורים on — כל קישור מלא-מנהל נמחק + אזהרה (3 אזהרות = הרחקה)
• חוסם גם *תמונות ברקוד* עם קישורים (מפוענח אוטומטית!)
• ${config.BOT_PREFIX}קישורים off — כיבוי
• ${config.BOT_PREFIX}קישורים — מציג מצב

━━━━━━━━━━━━━━
🧷 *הסרת סטיקרים*
• ${config.BOT_PREFIX}סטיקרים on — כל סטיקר של חבר שאינו מנהל נמחק + אזהרה (3 אזהרות = הרחקה)
• ${config.BOT_PREFIX}סטיקרים off — כיבוי
• ${config.BOT_PREFIX}סטיקרים — מציג מצב
• מנהלים פטורים; הבוט עצמו פטור (סטיקרים שהוא שולח לא נמחקים)

━━━━━━━━━━━━━━
🤖 *שומר-AI (לא מוחק סתם!)*
• ${config.BOT_PREFIX}שומר on — ה-AI מאשר כל מחיקה, סורק תמונות (עירום/פוגעני),
  ותופס קללות וספאם שהפילטרים הרגילים מפספסים
• ${config.BOT_PREFIX}שומר off — כיבוי (חזרה לפילטרים מהירים בלבד)
• ${config.BOT_PREFIX}שומר — מציג מצב

━━━━━━━━━━━━━━
🤬 *סינון קללות* | 🌊 *אנטי-ספאם קשוח*
• ${config.BOT_PREFIX}קללות on / off
• ${config.BOT_PREFIX}מילה-אסורה <מילה> — הוספה לרשימה
• ${config.BOT_PREFIX}מחק-מילה <מילה> — הסרה | ${config.BOT_PREFIX}מילים-אסורות — רשימה
• ${config.BOT_PREFIX}ספאם-קשוח on / off — מחיקת הצפות + אזהרות (3 אזהרות = הרחקה)

━━━━━━━━━━━━━━
👋 *ברוכים הבאים* | 📜 *חוקים*
• ${config.BOT_PREFIX}ברוכים on — הודעה לכל מצטרף חדש (כולל הסבר פקודות)
• ${config.BOT_PREFIX}ברוכים on ברוך הבא {שם} ל{קבוצה}! — טקסט מותאם ({שם} / {קבוצה} / {פקודות})
• ${config.BOT_PREFIX}ברוכים off
• ${config.BOT_PREFIX}חוקים <טקסט> — קביעת חוקים (מנהלים) | ${config.BOT_PREFIX}חוקים — צפייה (כולם)
• ${config.BOT_PREFIX}חוקים נקה — מחיקה

━━━━━━━━━━━━━━
📣 *תיוג כולם (מנהלים)*
• ${config.BOT_PREFIX}תייג [טקסט] — מתייג את כל החברים (מילה נרדפת: ${config.BOT_PREFIX}כולם)

━━━━━━━━━━━━━━
⚠️ *אזהרות (מנהלים)*
• הגב להודעה או תייג: ${config.BOT_PREFIX}אזהרה — אזהרה +1 (3 = הרחקה אוטומטית)
• ${config.BOT_PREFIX}אזהרות — מצב אזהרות | ${config.BOT_PREFIX}נקה-אזהרות @משתמש — איפוס

━━━━━━━━━━━━━━
🔇 *השתקה מקומית (הבוט מוחק הודעות של מושתקים)*
• ${config.BOT_PREFIX}השתק (בתגובה/תיוג) | ${config.BOT_PREFIX}שחרר (בתגובה/תיוג) | ${config.BOT_PREFIX}מושתקים — רשימה

━━━━━━━━━━━━━━
🦵 *הרחקה / קידום (מנהלים + בוט-מנהל)*
• ${config.BOT_PREFIX}קיק (בתגובה/תיוג) — הרחקה מהקבוצה
• ${config.BOT_PREFIX}קדם (בתגובה/תיוג) — הפיכה למנהל
• ${config.BOT_PREFIX}הורד-ניהול (בתגובה/תיוג) — הסרת ניהול

━━━━━━━━━━━━━━
🔒 *נעילה / פתיחה (מנהלים + בוט-מנהל)*
• ${config.BOT_PREFIX}נעל — רק מנהלים יכולים לכתוב
• ${config.BOT_PREFIX}פתח — כולם יכולים לכתוב

━━━━━━━━━━━━━━
✏️ *שם ותיאור (מנהלים + בוט-מנהל)*
• ${config.BOT_PREFIX}שם <שם חדש> | ${config.BOT_PREFIX}תיאור <תיאור חדש>

━━━━━━━━━━━━━━
🧹 *מחיקת הודעה (מנהלים + בוט-מנהל)*
• הגב להודעה וכתוב: ${config.BOT_PREFIX}מחק

 ━━━━━━━━━━━━━━
 💎 *מנויי פרו (Google Sheets)*
 • ${config.BOT_PREFIX}פרו <מספר> <משך> — הענקה/הארכה (ימים/שעות/דקות/שניות)
 • ${config.BOT_PREFIX}פרו 0501234567 30 ימים
 • ${config.BOT_PREFIX}פרו-מצב <מספר> — בדיקה | ${config.BOT_PREFIX}מנויים — רשימה
 • ${config.BOT_PREFIX}פרו-בטל <מספר> — ביטול
 בסיום — הודעה אוטומטית בקבוצה. (בעלים/מנהלים)

 ━━━━━━━━━━━━━━
 👑 *ניהול מרחוק (רק בקבוצת הניהול!)*
 • ${config.BOT_PREFIX}קבוצות — רשימת כל הקבוצות (שמות + מספרים)
 • ${config.BOT_PREFIX}הצטרף <קישור> — צירוף הבוט + אישור · ${config.BOT_PREFIX}אשר / ${config.BOT_PREFIX}בטל-אישור / ${config.BOT_PREFIX}עזוב <שם>
 • ${config.BOT_PREFIX}לקבוצה <מספר/שם> הגדרות — צפייה בהגדרות קבוצה
 • ${config.BOT_PREFIX}לקבוצה 3 קישורים off — כיבוי/הפעלה (קישורים/קללות/ספאם/ברוכים)
 • ${config.BOT_PREFIX}לקבוצה 3 חוקים <טקסט> · פיצרים · פיצר <שם> on/off
 • ${config.BOT_PREFIX}לקבוצה 3 אזהרות · השתק @X · שחרר · נקה-אזהרות
 • ${config.BOT_PREFIX}מערכת · ${config.BOT_PREFIX}לוג [n] · ${config.BOT_PREFIX}גיבוי · ${config.BOT_PREFIX}הפעל-מחדש
 • ${config.BOT_PREFIX}שם-בוט <שם> · ${config.BOT_PREFIX}קידומת <תו> (עם הפעלה מחדש)

 ━━━━━━━━━━━━━━
 🛒 *דילים אוטומטיים מאלי אקספרס (קבוצת השליטה — למנהלים)*
• ${config.BOT_PREFIX}דילים — מצב הבוט + הקבוצות שנבחרו
• ${config.BOT_PREFIX}דילים שלח — שליחת מוצר אקראי עד ₪50 עכשיו
• ${config.BOT_PREFIX}דילים בדיקה — תצוגה מקדימה (לא נשלח לקבוצות)
• ${config.BOT_PREFIX}דילים בחר / בחר 3 / עמוד 2 — בחירת הצ'אטים
• ${config.BOT_PREFIX}דילים הוסף <שם> / הסר <שם> / נקה
• ${config.BOT_PREFIX}דילים הפעל / כבה / מחיר 50

━━━━━━━━━━━━━━
📊 *סטטוס ורשימות*
• ${config.BOT_PREFIX}הגדרות — כל מצבי הניהול (פתוח לכולם)
• ${config.BOT_PREFIX}מנהלים-רשימה — מי מנהל בקבוצה`;

const chatHistory = new Map(); // remoteJid -> [{role, content}]

// מזהי הודעות שהבוט עצמו שלח — כדי לא לענות לעצמו בלופ,
// אבל כן לענות להודעות שהבעלים הקליד מהחשבון של הבוט (fromMe שלא נשלחו ע"י הבוט)
const botSentIds = new Set();
const inSeenIds = new Set(); // מזהי הודעות נכנסות שכבר עובדו (מניעת כפילות)
// המפתח (key) של ההודעה האחרונה שה봇 שלח לכל צ'אט — לפקודה !נקה
const lastBotKey = new Map();
// 🏷️ תיוג מדויק לפי הודעה: כל הודעה נכנסת רצה בהקשר משלה (גם במקביל),
// והתשובה הראשונה בהקשר הזה פותחת בתיוג השולח — לעולם לא של מישהו אחר.
const tagALS = new AsyncLocalStorage(); // { sender, jid, at, used }
 // אנטי-ספאם: מתי הזהרנו כל משתמש
const proPromoAt = new Map(); // צ'אט פרטי: מתי שלחנו הזמנה למנוי לכל JID (קירור שעה)
let proTickFails = 0, proTickSkipUntil = 0; // backoff לטיק תפוגות כשהגשר נופל
let lastGroupScan = 0; // סריקת קבוצות שהבוט חבר בהן (לפאנל) — פעם בשעה

/* ---------- 🕯️ מצב שבת ירושלים — שקט + נעילה אוטומטית ---------- */
import { AsyncLocalStorage as ALS_SH } from 'node:async_hooks';
const shabbatALS = new ALS_SH();
let shabbatRangeCache = null;
async function shabbatRefresh() {
  try {
    const r = await getShabbatRange();
    if (r && r.start && r.end) shabbatRangeCache = r;
  } catch {}
}
function shabbatActive() {
  const r = shabbatRangeCache;
  if (!r) return null;
  const now = Date.now();
  return now >= r.start && now <= r.end;
}
function shabbatAutoFor(remoteJid) {
  try { return !!gdata(remoteJid).shabbatAuto; } catch { return false; }
}
function isOwnerMsg(msg, remoteJid) {
  try {
    if (msg.key.fromMe) return true;
    const k = msg.key || {};
    const cands = [k.participant, k.participantPn, k.participantAlt, k.senderPn, k.senderLid, k.remoteJid, remoteJid];
    const ownerTail = OWNER_DIGITS.slice(-9);
    for (const c of cands) {
      if (!c) continue;
      if (resolveOwnPhone(c) === OWNER_DIGITS) return true;
      const d = String(c).split('@')[0].split(':')[0].replace(/\D/g, '');
      if (!d) continue;
      if (d === OWNER_DIGITS || d.endsWith(ownerTail)) return true;
      const mapped = lidPnMap.get(d) || lidPnMap.get(`${d}@lid`);
      if (mapped === OWNER_DIGITS) return true;
    }
    return false;
  } catch { return false; }
}
// שליחה מורשית בזמן שבת (הודעות מעבר בלבד) — עוקפת את השקט הגלובלי
function shabbatSend(sock, jid, content) {
  return shabbatALS.run({ allow: true }, () => sock.sendMessage(jid, content));
}
// מונע שליחת תמונת שבת פעמיים לאותה שבת (לפי זמן כניסה)
const shabbatImgSent = new Map(); // jid -> startKey
// 🕯️ תמונת זמני שבת אוטומטית: מבקש מה-AI הטוב (+16508702892, Instinct) ומוסר בקבוצה
// אותו מסלול בדיוק כמו !תמונה: קודם Instinct, ואם נכשל — יצירה מקומית, ואם גם היא — טקסט
async function sendShabbatImage(sock, jid) {
  const key = String(shabbatRangeCache?.start || '');
  if (key && shabbatImgSent.get(jid) === key) return;
  if (key) shabbatImgSent.set(jid, key);
  try {
    // 1) זמני אמת לערים נבחרות (Hebcal) — לכיתוב מדויק + לפרומפט
    let cities = [];
    try { cities = await getShabbatCitiesTimes(SHABBAT_CITIES); } catch {}
    const lines = (cities || [])
      .filter((c) => c.candles || c.havdalah)
      .map((c) => `🕯️ ${c.city}: הדלקה ${c.candles || '?'} · הבדלה ${c.havdalah || '?'}`);
    const parsha = (cities || []).find((c) => c.parsha)?.parsha || '';
    const timesText = lines.length ? `\n\n${lines.join('\n')}` : '';
    const parshaText = parsha ? `\n📖 פרשת ${parsha}` : '';
    // הפרומפט — בתוספת הזמנים כדי שהתמונה תהיה רלוונטית
    const aiPrompt = `תן לי תמונה של זמני שבת בערים נבחרות${lines.length ? ': ' + lines.join(', ') : ''}` +
      `, עיצוב ברכת שבת שלום חגיגית עם נרות שבת, חלות ופרחים, סגנון חמים ומזמין`;
    const caption = `🕯️ *שבת שלום!* ✨${parshaText}${timesText}\n\nהקבוצה נסגרת אוטומטית עד צאת שבת (הבוט נכבה חצי שעה לפני הדלקת נרות). הבוט נח ולא עונה.\nנתראה במוצאי שבת! 🌟`;
    // 2) 🤖 קודם דרך ה-AI הטוב (+16508702892) — נשלח כפקודת !תמונה רגילה דרך התור
    console.log(`🕯️ shabbat image: מבקש מ-Instinct תמונה ל-${jid}`);
    try {
      if (instinctCold()) throw new Error('INSTINCT_COLD');
      const relayBuf = await requestInstinct(sock, `תמונה ${aiPrompt}`.slice(0, 500), jid);
      if (relayBuf && relayBuf.length > 5000) {
        // אם חזר סטיקר (webp) — ממירים לתמונה רגילה (כמו ב-!תמונה)
        let imgBuf = relayBuf;
        try {
          if (relayBuf[0] === 0x52 && relayBuf[1] === 0x49) {
            const { default: sharp } = await import('sharp');
            imgBuf = await sharp(relayBuf).jpeg({ quality: 88 }).toBuffer();
          }
        } catch {}
        await shabbatSend(sock, jid, { image: imgBuf, caption });
        try { const g = await import('./gallery-log.js'); g.logCreationWithFile({ type: 'image', prompt: aiPrompt.slice(0, 300), buffer: imgBuf, ext: 'jpg', source: 'shabbat-auto-instinct' }); } catch {}
        return;
      }
    } catch (e) {
      if (!/INSTINCT_COLD/.test(e?.message || '')) instinctBumpFail();
      console.warn('🕯️ shabbat instinct skip, עובר ליצירה מקומית:', (e?.message || '').slice(0, 100));
    }
    // 3) גיבוי: יצירה מקומית (Gemini/Pollinations)
    console.log(`🕯️ shabbat image: יצירה מקומית ל-${jid}`);
    try {
      const { buffer } = await generateImage(aiPrompt);
      if (buffer && buffer.length > 5000) {
        await shabbatSend(sock, jid, { image: buffer, caption });
        try { const g = await import('./gallery-log.js'); g.logCreationWithFile({ type: 'image', prompt: aiPrompt.slice(0, 300), buffer, ext: 'jpg', source: 'shabbat-auto' }); } catch {}
        return;
      }
    } catch (e) {
      console.warn('🕯️ shabbat image AI fail:', (e?.message || '').slice(0, 120));
    }
    // גיבוי אחרון: אם שום תמונה לא הצליחה — לפחות טקסט זמנים
    if (lines.length) {
      await shabbatSend(sock, jid, {
        text: `🕯️ *שבת שלום!* ✨${parshaText}${timesText}\n\n(תמונת ה-AI לא הצליחה להיווצר הפעם 😢)`,
      });
    }
  } catch (e) {
    console.warn('🕯️ shabbat image flow fail:', (e?.message || '').slice(0, 120));
  }
}
let subjQueue = []; // JIDs היסטוריים חסרי שם — משלימים כמה בכל טיק
const subjDone = new Set();
 // 🎨 בקשות תמונה שרצות כרגע (מניעת כפילות)
 // 🎬 בקשות סרטון שרצות כרגע (מניעת כפילות)
/* ---------- 🤖 ממסר Instinct (בוט תמונות חיצוני) ---------- */
const instBare = (j) => String(j || '').split('@')[0].replace(/\D/g, '');
// 🤖 שני בוטי-תמונות (Instinct) — כל בקשה עוברת לאחד מהם ברוטציה
const INSTINCT_KNOWN = [...new Set([
  ...(config.INSTINCT_JIDS || [config.INSTINCT_JID]),
  ...(config.INSTINCT_ACTIVE_JIDS || []),
].map(instBare).filter(Boolean))];
// רק המספרים הפעילים מקבלים בקשות. ברירת מחדל: הראשון בלבד (השני מוכר אך כבוי).
const INSTINCT_TARGETS = [...new Set((config.INSTINCT_ACTIVE_JIDS || [config.INSTINCT_JID]).map(instBare).filter(Boolean))];
// מיפויי LID ידועים של בוטי-התמונות (גיבוי גם אם lid-map.json חסר)
const INSTINCT_LID_PHONES = new Map([
  ['23949492670633', '16508702892'],
  ['70713146904747', '12512765320'],
]);
const INSTINCT_BARES = new Set([...INSTINCT_KNOWN, ...INSTINCT_LID_PHONES.keys()]);
const instinctSendJids = new Map(); // מספר -> JID אמיתי (LID/PN) לשליחה
for (const [lid, phone] of INSTINCT_LID_PHONES) {
  if (INSTINCT_KNOWN.includes(phone)) instinctSendJids.set(phone, `${lid}@lid`);
}
let instinctRr = 0;
let instinctPending = null;
let instinctLate = null; // 🤖 בקשה שפג תוקפה אבל התמונה עוד עשויה להגיע — תימסר באיחור
const instinctQueue = [];
let instinctRunning = false;
let instinctFails = 0; // כשלונות רצופים — אחרי 2 מדלגים זמנית על הממסר (עד הצלחה)
let instinctColdAt = 0;
let activeJob = null; // בקשת Instinct הפעילה כרגע {chatJid, waitingHuman, target, sendJid}
function instinctCold() {
  if (instinctFails < 2) return false;
  if (Date.now() - instinctColdAt > 5 * 60 * 1000) {
    instinctFails = 0; // ניסיון חוזר כל 5 דקות
    return false;
  }
  return true;
}
function instinctBumpFail() {
  instinctFails++;
  if (instinctFails === 2) instinctColdAt = Date.now();
}
let instinctSendJid = '23949492670633@lid'; // fallback ל-JID שכן עובד לשליחה
let instinctQTimer = null; // טיימאאוט לשאלת הבהרה — לא מחכים לנצח לתשובה אנושית
/** מספר הטלפון של אחד מבוטי-התמונות (גם אם ההודעה הגיעה כ-LID), או ''. */
function instinctPhone(jid) {
  try {
    const raw = String(jid || '');
    const b = instBare(raw);
    if (INSTINCT_KNOWN.includes(b)) return b;
    const lid = raw.split('@')[0];
    const mapped = lidPnMap.get(lid) || INSTINCT_LID_PHONES.get(lid) || lidPhoneCache.get(raw) || lidPhoneCache.get(`${lid}@lid`);
    const mb = instBare(mapped);
    return INSTINCT_KNOWN.includes(mb) ? mb : '';
  } catch { return ''; }
}
function isInstinctJid(jid) {
  try {
    if (instinctPhone(jid)) return true;
    return INSTINCT_BARES.has(instBare(jid));
  } catch { return false; }
}
/** בחירת בוט-התמונות הבא בתור (פעם זה ופעם זה). */
function nextInstinctTarget() {
  const list = INSTINCT_TARGETS.length ? INSTINCT_TARGETS : [instBare(config.INSTINCT_JID)].filter(Boolean);
  const t = list[instinctRr % list.length] || '';
  instinctRr++;
  return t;
}
function instinctTargetJid(phone) {
  const p = instBare(phone);
  return instinctSendJids.get(p) || (p ? `${p}@s.whatsapp.net` : config.INSTINCT_JID);
}
async function resolveInstinct(sock) {
  for (const t of INSTINCT_KNOWN) {
    try {
      const r = await sock.onWhatsApp(t);
      const j = r?.[0]?.jid;
      if (j) {
        INSTINCT_BARES.add(instBare(j));
        if (!instinctSendJids.has(t)) instinctSendJids.set(t, j);
      }
    } catch {}
  }
}
function requestInstinct(sock, prompt, chatJid, mediaBuf = null) {
  return new Promise((resolve, reject) => {
    const pos = instinctQueue.length + (instinctRunning ? 1 : 0);
    instinctQueue.push({ prompt: String(prompt || '').slice(0, 1000), chatJid, mediaBuf, resolve, reject, at: Date.now(), target: nextInstinctTarget() });
    // חיווי תור: אם יש בקשה פעילה/ממתינה לפנייך — אומרים, שלא ייראה תקוע
    // (shabbatSend כדי שלא ייחסם בקבוצת שבת-מוד — בהפעלה רגילה זהה לשליחה רגילה)
    if (pos > 0 && /@g\.us$|@s\.whatsapp\.net$|@lid$/.test(String(chatJid || ''))) {
      shabbatSend(sock, chatJid, { text: `🎨 בתור ליצירה (מקום ${pos + 1}) — אשלח כשמוכן, סבלנות 🙏` }).catch(() => {});
    }
    pumpInstinct(sock).catch(() => {});
  });
}
// תור FIFO: בקשה אחת בכל פעם — מחכה שהקודמת תסתיים (או timeout) לפני הבאה
async function pumpInstinct(sock) {
  if (instinctRunning) return;
  const job = instinctQueue.shift();
  if (!job) return;
  if (Date.now() - job.at > 10 * 60 * 1000) {
    job.reject(new Error('STALE'));
    return pumpInstinct(sock);
  }
  instinctRunning = true;
  const target = job.target || INSTINCT_TARGETS[0] || '';
  const sendJid = instinctTargetJid(target);
  activeJob = { chatJid: job.chatJid, waitingHuman: false, target, sendJid };
  try {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (instinctPending && instinctPending.id === id) {
          instinctPending = null;
          // שומרים למסירה מאוחרת — אם התמונה תגיע אחרי הטיימאאוט היא תישלח בכל זאת
          instinctLate = { chatJid: job.chatJid, at: Date.now(), prompt: job.prompt, target };
          reject(new Error('TIMEOUT'));
        }
      }, config.INSTINCT_TIMEOUT_MS);
      instinctPending = {
        id, timer, chatJid: job.chatJid, target, sendJid,
        resolve: (buf) => { clearTimeout(timer); try { clearTimeout(instinctQTimer); instinctQTimer = null; } catch {} resolve(buf); },
        reject: (e) => { clearTimeout(timer); try { clearTimeout(instinctQTimer); instinctQTimer = null; } catch {} reject(e); },
      };
      const sendPayload = job.mediaBuf
        ? { image: job.mediaBuf, caption: job.prompt }
        : { text: job.prompt };
      sock.sendMessage(sendJid || config.INSTINCT_JID, sendPayload).then(
        () => console.log(`🤖 instinct asked (queue) → ${target || sendJid}`),
        (e) => {
          instinctPending = null;
          clearTimeout(timer);
          reject(e);
        }
      );
    })
      .then(job.resolve, job.reject);
  } finally {
    instinctRunning = false;
    activeJob = null;
    if (instinctQueue.length) pumpInstinct(sock).catch(() => {});
  }
}
/* ---------- 🎬 ממסר יצירת סרטונים (בוט וידאו חיצוני בוואטסאפ) ---------- */
const VIDEO_STORE_PATH = new URL('./video-relay.json', import.meta.url);
const VIDEO_BOTS = [...new Set([config.VIDEO_JID, config.VIDEO_FALLBACK_JID].map(instBare).filter(Boolean))];
const VIDEO_PRIMARY = instBare(config.VIDEO_JID);
const VIDEO_LIDS = new Set(['70713146904747', '23949492670633']);
const VIDEO_BARES = new Set([...VIDEO_BOTS, ...VIDEO_LIDS]);
const videoSendJids = new Map(); // מספר -> JID אמיתי לשליחה
for (const [lid, phone] of INSTINCT_LID_PHONES) {
  if (VIDEO_BOTS.includes(phone)) videoSendJids.set(phone, `${lid}@lid`);
}
const videoQueue = [];
let videoRunning = false;
let videoPending = null; // { id, serial, target, chatJid, sendJid, prompt, resolve, reject }
let videoDeliveredResolve = null; // 🚦 ממתין שהסרטון יישלח למבקש לפני מעבר לבקשה הבאה
 // 👑 ה-JID של הבעלים בפרטי (נשמר כשהוא כותב לבוט)

// --- 🎬 אישורי בקשות סרטון ממשתמשים חדשים ---
const VIDEO_APPROVALS_PATH = new URL('./video-approvals.json', import.meta.url);



/** ה-JID לשליחת התראות לבעלים (עדיף הצ'אט שבו הוא כתב, אחרת LID/מספר). */


function videoLoad() {
  try {
    const db = JSON.parse(fs.readFileSync(VIDEO_STORE_PATH, 'utf-8'));
    const today = todayStr();
    if (db.date !== today) return { date: today, users: {}, bots: {} };
    if (!db.users || typeof db.users !== 'object') db.users = {};
    if (!db.bots || typeof db.bots !== 'object') db.bots = {};
    return db;
  } catch { return { date: todayStr(), users: {}, bots: {} }; }
}
function videoSave(db) {
  try { fs.writeFileSync(VIDEO_STORE_PATH, JSON.stringify(db)); } catch {}
}
function videoUserKey(jid) {
  return resolveOwnPhone(jid) || instBare(jid);
}
/** מספר הטלפון לתצוגה/לשליחה: ישראלי בפורמט מקומי (055...) או ספרות בינלאומיות. */

function videoNormPhone(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (/^0\d{8,9}$/.test(d)) d = '972' + d.slice(1);
  return d;
}
function videoPhone(jid) {
  try {
    const raw = String(jid || '');
    const b = instBare(raw);
    if (VIDEO_BOTS.includes(b)) return b;
    const lid = raw.split('@')[0];
    const mapped = lidPnMap.get(lid) || INSTINCT_LID_PHONES.get(lid) || lidPhoneCache.get(raw) || lidPhoneCache.get(`${lid}@lid`);
    const mb = instBare(mapped);
    return VIDEO_BOTS.includes(mb) ? mb : '';
  } catch { return ''; }
}
function isVideoBotJid(jid) {
  try { return !!videoPhone(jid) || VIDEO_BARES.has(instBare(jid)); } catch { return false; }
}
async function resolveVideoBots(sock) {
  for (const p of VIDEO_BOTS) {
    try {
      const r = await sock.onWhatsApp(p);
      const j = r?.[0]?.jid;
      if (j) {
        VIDEO_BARES.add(instBare(j));
        if (!videoSendJids.has(p)) videoSendJids.set(p, j);
      }
    } catch {}
  }
}


function finishVideoPending(res) {
  const p = videoPending;
  if (!p) return;
  videoPending = null;
  p.resolve(res);
}
function failVideoPending(err) {
  const p = videoPending;
  if (!p) return;
  videoPending = null;
  p.reject(err);
}
function videoAttempt(sock, job, target, serial) {
  return new Promise((resolve, reject) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const sendJid = videoSendJids.get(target) || `${target}@s.whatsapp.net`;
    let timer = null;
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (videoPending && videoPending.id === id) {
          videoPending = null;
          reject(new Error('TIMEOUT'));
        }
      }, config.VIDEO_TIMEOUT_MS);
    };
    videoPending = {
      id, serial, target, sendJid, chatJid: job.chatJid, prompt: job.prompt,
      phoneTag: job.phoneTag, phoneDigits: job.phoneDigits, unlimited: !!job.unlimited,
      waitingHuman: false, startedAt: Date.now(), extend: arm,
      resolve: (res) => { clearTimeout(timer); resolve(res); },
      reject: (e) => { clearTimeout(timer); reject(e); },
    };
    arm();
    sock.sendMessage(sendJid, { text: `#${job.phoneTag || serial} ${job.prompt}` }).then(
      () => console.log(`🎬 video asked #${job.phoneTag || serial} (${serial}) → ${target}`),
      (e) => {
        if (videoPending && videoPending.id === id) {
          videoPending = null;
          clearTimeout(timer);
          reject(e);
        }
      }
    );
  });
}
async function pumpVideos(sock) {
  if (videoRunning) return;
  const job = videoQueue.shift();
  if (!job) return;
  videoRunning = true;
  try {
    if (!job.unlimited && Date.now() - job.at > 8 * 60 * 60 * 1000) { job.reject(new Error('STALE')); return; }
    const db = videoLoad();
    const targets = job.unlimited
      ? VIDEO_BOTS.slice()
      : VIDEO_BOTS.filter((p) => (db.bots[p] || 0) < config.VIDEO_DAILY_PER_BOT);
    if (!targets.length) { job.reject(new Error('לא נותרו ניסיונות סרטון להיום')); return; }
    let lastErr = null;
    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      if (!job.unlimited) {
        const db2 = videoLoad();
        if ((db2.bots[target] || 0) >= config.VIDEO_DAILY_PER_BOT) continue;
        db2.bots[target] = (db2.bots[target] || 0) + 1;
        videoSave(db2);
      }
      if (i > 0) {
        await sock.sendMessage(job.chatJid, { text: `⏳ הבוט הראשי לא ענה — מנסה את בוט הגיבוי (#${job.phoneTag || job.serial})...` }).catch(() => {});
      }
      try {
        const res = await videoAttempt(sock, job, target, job.serial);
        const delivered = new Promise((resolve) => { videoDeliveredResolve = resolve; });
        job.resolve(res);
        // 🚦 לא שולחים את הבקשה הבאה לבוט הווידאו עד שהסרטון הקודם נשלח ללקוח
        await Promise.race([delivered, new Promise((r) => setTimeout(r, 10 * 60 * 1000))]);
        videoDeliveredResolve = null;
        return;
      } catch (e) {
        lastErr = e;
        console.warn(`🎬 video attempt failed (${target}):`, (e?.message || '').slice(0, 120));
      }
    }
    job.reject(lastErr || new Error('VIDEO_FAILED'));
  } finally {
    videoRunning = false;
    if (videoQueue.length) pumpVideos(sock).catch(() => {});
  }
}

/** מטפל בתשובה מבוט-הסרטונים. מחזיר true אם ההודעה טופלה (אין להעביר ל-Instinct). */
async function tryHandleVideoBotMessage(sock, msg, remoteJid) {
  if (!isVideoBotJid(remoteJid)) return false;
  const inPhone = videoPhone(remoteJid);
  if (inPhone) videoSendJids.set(inPhone, remoteJid);
  const dm = msg.message?.documentMessage;
  const docIsVideo = !!(dm && (/video/i.test(dm.mimetype || '') || /\.(mp4|mov|webm|mkv)$/i.test(dm.fileName || '')));
  const isVid = !!(msg.message?.videoMessage || msg.message?.ptvMessage || docIsVideo);
  const isImg = !!(msg.message?.imageMessage || msg.message?.stickerMessage);
  const text = (getTextMessage(msg) || msg.message?.videoMessage?.caption || dm?.caption || '').trim();
  const sm = text.match(/^\s*#?(\d{5,6})\b/);
  const serial = sm?.[1] || '';
  const pm = text.match(/^\s*#?\s*(\+?\d[\d\s-]{5,})/);
  const inDigits = pm ? videoNormPhone(pm[1]) : '';
  const p = videoPending;
  if (!p) {
    // אין בקשה ממתינה: וידאו מאוחר נבלע בשקט. תמונות של הגיבוי ממשיכות ל-Instinct.
    return isVid ? true : (inPhone === VIDEO_PRIMARY ? true : false);
  }
  const isTarget = !!inPhone && inPhone === p.target;
  const serialOk = !!serial && serial === p.serial;
  const phoneOk = !!inDigits && !!p.phoneDigits && inDigits === p.phoneDigits;
  if (!isTarget && !serialOk && !phoneOk) {
    // לא התשובה של הבקשה הנוכחית — תמונות/טקסט של הגיבוי ממשיכים ל-Instinct.
    return isVid ? true : false;
  }
  if (isVid) {
    try {
      const buf = await downloadMediaRetry(msg, 'video-relay', 4);
      if (buf && buf.length > 1000) finishVideoPending({ buffer: buf, url: '', caption: text, serial: serial || p.serial, phoneTag: p.phoneTag });
      else failVideoPending(new Error('קובץ וידאו ריק'));
    } catch (e) { failVideoPending(e); }
    return true;
  }
  if (isImg) return false; // תמונה אינה תוצאת וידאו — לא לצרוך את הבקשה
  if (text) {
    const url = (text.match(/https?:\/\/[^\s]+/i) || [])[0] || '';
    if (url) {
      finishVideoPending({ buffer: null, url, caption: text, serial: serial || p.serial, phoneTag: p.phoneTag });
      return true;
    }
    if (/(נכשל|כשל|שגיאה|error|failed|fail|לא ניתן|לא הצלחתי|לא מצליח|unable)/i.test(text)) {
      failVideoPending(new Error(text.slice(0, 120)));
      return true;
    }
    if (serialOk || phoneOk || inPhone === VIDEO_PRIMARY || !instinctPending) {
      // שאלה/בקשת הבהרה מהבוט — מעבירים למבקש, ממתינים לתשובתו (לא נספר במגבלה)
      const isQuestion = /[?？]/.test(text) ||
        /(?:מה|איזה|איך|האם|אנא|בבקשה|כתוב|כתבי|פרט|תאר|תארי|רוצה|תרצה)/.test(text) ||
        /(?:what|which|how|please|describe|specify|provide|tell me|would you|do you want)/i.test(text);
      const shown = (await videoToHebrew(text)).slice(0, 500);
      if (isQuestion) {
        p.waitingHuman = true;
        p.extend?.();
        await sock.sendMessage(p.chatJid, { text:
          `🎬 בוט הסרטונים (#${p.phoneTag || p.serial}) שואל:\n${shown}\n\n` +
          `השב/י כאן — התשובה תועבר אליו ולא תיחשב במגבלה.` }).catch(() => {});
      } else {
        await sock.sendMessage(p.chatJid, { text: `🎬 בוט הסרטונים (#${p.phoneTag || p.serial}): ${shown}` }).catch(() => {});
      }
      return true;
    }
  }
  return false;
}

/** מזהה בקשת יצירת סרטון בשפה חופשית. מחזיר פרומפט או null. */

/** פקודה מפורשת בלבד (עם קידומת): !צור-סרטון / !סרטון-ai / !צור סרטון ... */

async function videoToHebrew(text) {
  const t = String(text || '').trim();
  if (!t || /[\u0590-\u05FF]/.test(t)) return t;
  try { return (await translateText(t, 'he')) || t; } catch { return t; }
}


/** בקשת סרטון ממשתמש חדש — נשלחת לאישור הבעלים, לא נוצרת עדיין. */


/** אשר/דחה בקשת סרטון (רק הבעלים). מחזיר true אם טופל. */


const lastMedia = new Map(); // 🎬🎵🎨 פקודת מדיה אחרונה לכל צ'אט — ל"עוד" (remoteJid -> {kind, q, at, buffer?})

/* ---------- 🎬 בוט הורדת סרטונים: חיפוש → 5 אפשרויות → הורדת הנבחר בלבד ---------- */
const MOVIE_DL_LIMIT = 5;
const MOVIE_DL_TTL = 10 * 60 * 1000;
const MOVIE_MAX_SECONDS = 60 * 60; // עד שעה (מעל זה הקובץ גדול מדי גם לקישור)
// קבוצות סרטונים (MOVIE_GROUP יכול להכיל כמה JID-ים מופרדים בפסיק)
const movieGroupSet = new Set(String(config.MOVIE_GROUP || '').split(',').map((s) => s.trim()).filter(Boolean));
const isMovieGroup = (jid) => movieGroupSet.has(String(jid || ''));
// קבוצות שירים (SONG_GROUP): כל טקסט חופשי = חיפוש שיר. בקבוצות שירים/סרטונים הבוט עושה רק את זה — בלי AI ובלי שום דבר אחר
const songGroupSet = new Set(String(process.env.SONG_GROUP || '').split(',').map((x) => x.trim()).filter(Boolean));
const isSongGroup = (jid) => songGroupSet.has(String(jid || ''));
const isRestrictedGroup = (jid) => isSongGroup(jid) || isMovieGroup(jid);
// הודעות טקסט מותרות בקבוצות המוגבלות (רשימות בחירה / התקדמות / שגיאות הורדה / שער) — כל השאר נחסם
const RESTRICTED_TEXT_OK = /^\s*(🎵|🎬|⬇️|🔒|⏳|⌛|😢|☁️|🔗|🗜️)/u;
// מספרים מורשים להורדת סרטונים בפרטי
const moviePrivateUsers = new Set((config.MOVIE_PRIVATE_USERS || []).map((d) => String(d).replace(/\D/g, '')).filter(Boolean));

const movieDlPending = new Map(); // `${remoteJid}:${sender}` -> { q, items, at }
const movieDlActive = new Set(); // מפתחות של הורדות פעילות
// שיחות/ניהול בקבוצת ההורדות — לא מחפשים אותן כסרטון
const MOVIE_CHAT_NOISE = /^(?:היי|הי|שלום|אהלן|הלו|בוקר\s*טוב|ערב\s*טוב|לילה\s*טוב|תודה(?:\s*רבה)?|סבבה|אוקיי|אוקי|בסדר|חחח+|וואו+|וואוו+|יא|מה\s*קורה|מה\s*נשמע|אחלה|מגניב|יפה|כל\s*הכבוד|נכון|בטל|ביטול|עזרה|תפריט|התחל|מנהלים|מצב|הגדרות|אדמין|admin|help|menu)[\s!.,?]*$/i;
const movieDlKey = (remoteJid, sender) => `${remoteJid}:${sender}`;

// 🧹 ניקוי קבצי/תיקיות הורדה זמניות מהמחשב — שעה אחרי ההורדה
const MOVIE_TEMP_PREFIXES = ['ytdlv-', 'ytdlu-', 'ytdl-', 'wacompress-'];
function cleanupMovieTemp(maxAgeMs = 60 * 60 * 1000) {
  let removed = 0;
  try {
    const tmp = os.tmpdir();
    const now = Date.now();
    for (const name of fs.readdirSync(tmp)) {
      if (!MOVIE_TEMP_PREFIXES.some((p) => name.startsWith(p))) continue;
      const full = path.join(tmp, name);
      try {
        const st = fs.statSync(full);
        if (now - st.mtimeMs > maxAgeMs) {
          fs.rmSync(full, { recursive: true, force: true });
          removed++;
        }
      } catch {}
    }
  } catch {}
  if (removed) console.log(`🧹 נוקו ${removed} תיקיות הורדה זמניות (מעל שעה)`);
}
setInterval(() => cleanupMovieTemp(), 10 * 60 * 1000).unref?.();
setTimeout(() => cleanupMovieTemp(), 30 * 1000).unref?.();
const fmtMovieDur = (sec) => {
  const s = Number(sec) || 0;
  if (!s) return '';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return h
    ? `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
    : `${m}:${String(ss).padStart(2, '0')}`;
};

/** שליחת קובץ הווידאו שהורד (וידאו, ואם נכשל — כמסמך) עם ניסיונות חוזרים. */
async function deliverMovieFile(sock, remoteJid, buffer, title, prog, mime = 'video/mp4') {
  const cap = `🎬 ${String(title || '').slice(0, 200)}`;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let sent = false;
  for (let attempt = 0; attempt < 2 && !sent; attempt++) {
    try {
      await sock.sendMessage(remoteJid, { video: buffer, mimetype: mime, caption: cap });
      sent = true;
    } catch (e) {
      console.warn(`🎬 video send ${attempt + 1}/2 fail:`, String((e && e.message) || '').slice(0, 120));
      if (attempt === 0) await wait(3000);
    }
  }
  if (!sent) {
    const safeName = String(title || 'video').replace(/[\\/:*?"<>|]/g, '').slice(0, 60) || 'video';
    for (let attempt = 0; attempt < 2 && !sent; attempt++) {
      try {
        await sock.sendMessage(remoteJid, { document: buffer, mimetype: mime, fileName: `${safeName}.mp4`, caption: cap });
        sent = true;
      } catch (e) {
        console.warn(`🎬 doc send ${attempt + 1}/2 fail:`, String((e && e.message) || '').slice(0, 120));
        if (attempt === 0) await wait(3000);
      }
    }
  }
  if (!sent) throw new Error('Media upload failed on all hosts');
  if (prog?.key) { try { await sock.sendMessage(remoteJid, { delete: prog.key }); } catch {} }
}

/** קטן — שולחים ישירות; גדול — מעלים ל-Litterbox ושולחים קישור (תקף 72 שעות). */
async function deliverMovieResult(sock, remoteJid, buffer, title, prog, mime = 'video/mp4') {
  const DIRECT_MAX = (Number(config.MOVIE_MAX_MB) || 100) * 1024 * 1024;
  const mb = Math.round((buffer.length / 1048576) * 10) / 10;
  const safeName = String(title || 'video').replace(/[\\/:*?"<>|]/g, '').slice(0, 60) || 'video';
  let fullDelivered = false;
  let compressedDelivered = false;
  let linkDelivered = false;
  let lastErr = null;

  // 1) קודם כל — לנסות לשלוח את הסרטון המקורי באיכות מלאה (וידאו, ואם נדרש — מסמך)
  if (buffer.length <= DIRECT_MAX) {
    try {
      await deliverMovieFile(sock, remoteJid, buffer, title, prog, mime);
      fullDelivered = true;
    } catch (e) {
      lastErr = e;
      console.warn('🎬 full send fail:', String((e && e.message) || '').slice(0, 140));
    }
  }

  // 2) רק אם השליחה המלאה נכשלה — דחיסה ל~2MB כדי שתהיה לפחות גרסה בוואטסאפ
  if (!fullDelivered) {
    try {
      await sock.sendMessage(remoteJid, { text:
        `🗜️ וואטסאפ דחה את הקובץ המלא (${mb}MB) — מכווץ ל~2MB...` }).catch(() => {});
      const c = await compressVideoForWhatsApp(buffer, 2);
      await deliverMovieFile(sock, remoteJid, c.buffer, `🗜️ ${String(title || '').slice(0, 140)}`, prog, c.mime || 'video/mp4');
      compressedDelivered = true;
    } catch (e) {
      lastErr = e;
      console.warn('🎬 compress/send fail:', String((e && e.message) || '').slice(0, 160));
    }
  }

  // 3) אם לא הצלחנו לשלוח את המלא — קישור לאיכות מלאה
  if (!fullDelivered) {
    try {
      await sock.sendMessage(remoteJid, { text:
        `☁️ מעלה קישור לאיכות מלאה (${mb}MB, תקף 72 שעות)...` }).catch(() => {});
      let url = '';
      try {
        url = await uploadToLitterbox(buffer, `${safeName}.mp4`, '72h');
      } catch (e1) {
        console.warn('🎬 litterbox fail:', String((e1 && e1.message) || '').slice(0, 120));
        url = await uploadToCatbox(buffer, `${safeName}.mp4`);
      }
      await sock.sendMessage(remoteJid, { text: `🔗 *איכות מלאה (${mb}MB):*\n${url}` });
      linkDelivered = true;
    } catch (e) {
      console.warn('🎬 full-quality link fail:', String((e && e.message) || '').slice(0, 140));
    }
  }

  if (!fullDelivered && !compressedDelivered && !linkDelivered) throw lastErr || new Error('VIDEO_SEND_FAILED');
  if (fullDelivered && prog?.key) { try { await sock.sendMessage(remoteJid, { delete: prog.key }); } catch {} }
}


// 🔐 שער: רק חברי קבוצת השער מקבלים הורדות. לא חברים — הודעה עם קישור (לא יותר מפעם ב-2 דקות לאותו משתמש)
// הודעת הכוונה להורדות — פקודה כללית "הורד" לא מספיקה
const DOWNLOAD_DISABLED =
  `ℹ️ *להורדה — השתמש/י בפקודה מדויקת:*\n` +
  `• ${config.BOT_PREFIX}סרט <שם> — 5 אפשרויות ובחירה, ואז הורדת הנבחר בלבד\n` +
  `• ${config.BOT_PREFIX}שיר <שם> — 5 אפשרויות ובחירה, ואז הורדת השיר`;
const gateWarnAt = new Map();
async function gateAllows(sock, remoteJid, sender) {
  if (sender === 'me' || gateIsMember(sender, lidPnMap)) return true;
  const k = `${remoteJid}:${sender}`;
  if (Date.now() - (gateWarnAt.get(k) || 0) > 2 * 60 * 1000) {
    gateWarnAt.set(k, Date.now());
    await sock.sendMessage(remoteJid, { text:
      `🔒 כדי להוריד שירים וסרטונים חייבים להיכנס קודם לקבוצה הזאת:\n${GATE_URL}\n\nאחרי שנכנסת — שלח/י שוב את הבקשה ✅` }).catch(() => {});
  }
  return false;
}

/** חיפוש שיר → 5 אפשרויות → בחירה לפי מספר. */
async function offerSongDownloads(sock, remoteJid, sender, q, offset = 0) {
  const query = String(q || '').trim().slice(0, 100);
  if (!(await gateAllows(sock, remoteJid, sender))) return false;
  await sendTyping(sock, remoteJid, 1200);
  const results = await searchYouTube(`${query} שיר`, Math.min(30, offset + 10)).catch(() => []);
  const items = results.filter((v) => !v.live && (!v.seconds || v.seconds <= 20 * 60)).slice(offset, offset + 5);
  if (!items.length) {
    await sock.sendMessage(remoteJid, { text: offset ? '🎵 אין תוצאות נוספות — נסה לחדד את החיפוש.' : `😢 לא מצאתי שיר ל-"${query.slice(0, 60)}". נסה ניסוח אחר.` });
    return false;
  }
  movieDlPending.set(movieDlKey(remoteJid, sender), { kind: 'song', q: query, items, at: Date.now() });
  const lines = items.map((v, i) => `${i + 1}. *${String(v.title || '').slice(0, 90)}*${v.author ? ` — ${String(v.author).slice(0, 45)}` : ''}${v.duration ? ` (${v.duration})` : ''}`);
  await sock.sendMessage(remoteJid, { text:
    `🎵 *בחר שיר ל-"${query.slice(0, 60)}":*\n\n${lines.join('\n\n')}\n\n↩️ *כתוב מספר 1-${items.length}* ואשלח לך את השיר.\nלתוצאות נוספות כתוב "עוד" · לביטול 0 · בתוקף 10 דקות.` });
  lastMedia.set(remoteJid, { kind: 'song', q: query, at: Date.now(), offset });
  return true;
}

async function downloadSongChoice(sock, remoteJid, sender, nNum) {
  const key = movieDlKey(remoteJid, sender);
  const rec = movieDlPending.get(key);
  if (!rec || !(nNum >= 1 && nNum <= rec.items.length)) return false;
  const v = rec.items[nNum - 1];
  movieDlPending.delete(key);
  if (movieDlActive.has(key)) {
    await sock.sendMessage(remoteJid, { text: '⏳ ההורדה הקודמת שלך עדיין רצה — נסה שוב בעוד רגע.' }).catch(() => {});
    return true;
  }
  movieDlActive.add(key);
  const prog = await sock.sendMessage(remoteJid, { text: `⬇️ מוריד: *${String(v.title || '').slice(0, 100)}*...` }).catch(() => null);
  try {
    const dl = await downloadYouTubeAudio(v.url, 30);
    const fn = String(dl.title || v.title || 'song').replace(/[\\/:*?"<>|]/g, '').slice(0, 60) || 'song';
    await sock.sendMessage(remoteJid, { audio: dl.buffer, mimetype: 'audio/mpeg', fileName: `${fn}.mp3` });
    if (prog?.key) { try { await sock.sendMessage(remoteJid, { delete: prog.key }); } catch {} }
  } catch (e) {
    console.warn('song dl fail:', String(e?.message || '').slice(0, 150));
    await sock.sendMessage(remoteJid, { text: `😢 ההורדה נכשלה. נסה שיר אחר מהרשימה, או חפש שוב.\n🔗 ${v.url}` }).catch(() => {});
  } finally {
    movieDlActive.delete(key);
  }
  return true;
}

/** חיפוש ביוטיוב → 5 אפשרויות → שמירה לבחירה לפי מספר. */
async function offerMovieDownloads(sock, remoteJid, sender, q) {
  const query = String(q || '').trim().slice(0, 100);
  if (!(await gateAllows(sock, remoteJid, sender))) return false;
  if (query.length < 2) {
    await sock.sendMessage(remoteJid, { text:
      `🎬 *הורדת סרטון — איך משתמשים?*\n\n` +
      `כתוב: ${config.BOT_PREFIX}סרט ואחריו שם הסרטון.\n` +
      `הבוט מחזיר 5 אפשרויות, ואז כותבים מספר 1-5 — ומוריד רק את הנבחר.\n\n` +
      `📌 *דוגמאות:*\n` +
      `• ${config.BOT_PREFIX}סרט טריילר אווטאר 2\n` +
      `• ${config.BOT_PREFIX}סרט שיעור היסטוריה\n` +
      `• ${config.BOT_PREFIX}סרט רקע טבע 4K\n\n` +
      `🔗 *או פשוט שלח/י קישור* לעמוד/קובץ וידאו מהאתר — והבוט יוריד אותו (כל אתר ש-yt-dlp תומך בו).` });
    return false;
  }
  // 🔗 קישור ישיר (אתר/קובץ) — מורידים ישר בלי רשימת אפשרויות
  if (/^https?:\/\//i.test(query)) {
    console.log(`🎬 movie url: ${query.slice(0, 120)}`);
    const key = movieDlKey(remoteJid, sender);
    if (movieDlActive.has(key)) {
      await sock.sendMessage(remoteJid, { text: '⏳ ההורדה הקודמת שלך עדיין רצה — נסה שוב בעוד רגע.' }).catch(() => {});
      return true;
    }
    movieDlActive.add(key);
    const prog = await sock.sendMessage(remoteJid, { text:
      `⬇️ מוריד מהקישור...\n🔗 ${query.slice(0, 120)}\n⏳ עד ~${config.MOVIE_MAX_MB}MB, זה יכול לקחת כמה דקות.` }).catch(() => null);
    try {
      const { buffer, title, mime } = await Promise.race([
        downloadVideoFromUrl(query, config.MOVIE_MAX_MB),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 420000)),
      ]);
      if (!buffer || buffer.length < 50000) throw new Error('empty');
      console.log(`🎬 movie url OK: ${Math.round(buffer.length / 1024)}KB ${title || ''}`);
      await deliverMovieResult(sock, remoteJid, buffer, title || 'video', prog, mime || 'video/mp4');
    } catch (e) {
      console.warn('🎬 movie url fail:', String((e && e.message) || '').slice(0, 160));
      const why = String((e && e.message) || '').slice(0, 90);
      try {
        const links = await resolveMediaUrls(query);
        if (links.length) {
          await sock.sendMessage(remoteJid, { text: `🔗 קישור הורדה ישיר (נפתח בדפדפן):\n${links.slice(0, 2).join('\n')}` }).catch(() => {});
        }
      } catch {}
      await sock.sendMessage(remoteJid, { text:
        `😢 לא הצלחתי להוריד מהקישור (${why}).\n` +
        `• ודא/י שזה קישור ציבורי (לא דורש התחברות)\n` +
        `• אפשר לשלוח קישור ישיר לקובץ (mp4/mkv) או עמוד וידאו נתמך\n` +
        `• לחיפוש לפי שם: כתוב/י ${config.BOT_PREFIX}סרט <שם>` }).catch(() => {});
      if (prog?.key) { try { await sock.sendMessage(remoteJid, { delete: prog.key }); } catch {} }
    } finally {
      movieDlActive.delete(key);
    }
    return true;
  }
  await sendTyping(sock, remoteJid, 1200);
  const results = await searchYouTube(query, 10).catch(() => []);
  const ranked = rankVideos(results, query).filter((v) => !v.live);
  const shortEnough = ranked.filter((v) => !v.seconds || v.seconds <= MOVIE_MAX_SECONDS);
  const items = shortEnough.slice(0, MOVIE_DL_LIMIT);
  console.log(`🎬 movie search "${query.slice(0, 60)}": found ${results.length}, short ${shortEnough.length}, showing ${items.length}`);
  if (!items.length) {
    const allLong = ranked.length > 0 && ranked.every((v) => v.seconds > MOVIE_MAX_SECONDS);
    await sock.sendMessage(remoteJid, { text: allLong
      ? `⏱️ כל התוצאות ל-"${query.slice(0, 60)}" ארוכות מ-60 דקות.\nנסה/י משהו קצר יותר.`
      : `😢 לא מצאתי סרטון ל-"${query.slice(0, 60)}".\nנסה ניסוח אחר, או ${config.BOT_PREFIX}וידאו <נושא> לקישורים.` });
    return false;
  }
  const key = movieDlKey(remoteJid, sender);
  movieDlPending.set(key, { q: query, items, at: Date.now() });
  if (movieDlPending.size > 300) {
    const cut = Date.now() - MOVIE_DL_TTL;
    for (const [k, v] of movieDlPending) if (!v || v.at < cut) movieDlPending.delete(k);
  }
  const lines = items.map((v, i) => {
    const d = v.duration || fmtMovieDur(v.seconds);
    return `${i + 1}. *${String(v.title || '').slice(0, 90)}*${v.author ? ` — ${String(v.author).slice(0, 45)}` : ''}${d ? ` (${d})` : ''}`;
  });
  await sock.sendMessage(remoteJid, { text:
    `🎬 *5 האפשרויות הכי מתאימות ל-"${query.slice(0, 60)}":*\n\n` +
    lines.join('\n\n') +
    `\n\n↩️ *כתוב מספר 1-${items.length}* כדי שאוריד רק את הנבחר.\n` +
    `⏱️ עד 60 דקות · נשלח באיכות מלאה; רק אם וואטסאפ דוחה — דחיסה ל~2MB + קישור · הרשימה בתוקף ל-10 דקות. לביטול — כתוב 0.` });
  lastMedia.set(remoteJid, { kind: 'video', q: query, at: Date.now() });
  return true;
}

/** הורדת האפשרות שנבחרה בלבד ושליחתה. */
async function downloadMovieChoice(sock, remoteJid, sender, nNum) {
  const key = movieDlKey(remoteJid, sender);
  const rec = movieDlPending.get(key);
  if (!rec) return false;
  if (Date.now() - rec.at > MOVIE_DL_TTL) {
    movieDlPending.delete(key);
    await sock.sendMessage(remoteJid, { text: `⌛ הרשימה פגה — שלח/י שוב: ${config.BOT_PREFIX}סרט <שם>` }).catch(() => {});
    return true;
  }
  const idx = nNum - 1;
  if (!(idx >= 0 && idx < rec.items.length)) return false;
  const v = rec.items[idx];
  movieDlPending.delete(key);
  console.log(`🎬 movie pick ${nNum}: ${String(v.title || '').slice(0, 80)} (${v.url})`);
  if (movieDlActive.has(key)) {
    await sock.sendMessage(remoteJid, { text: '⏳ ההורדה הקודמת שלך עדיין רצה — נסה שוב בעוד רגע.' }).catch(() => {});
    return true;
  }
  movieDlActive.add(key);
  const prog = await sock.sendMessage(remoteJid, { text:
    `⬇️ מוריד רק את: *${String(v.title || '').slice(0, 100)}*\n⏳ זה יכול לקחת עד כמה דקות (עד ~${config.MOVIE_MAX_MB}MB)...` }).catch(() => null);
  try {
    const { buffer, title } = await Promise.race([
      downloadVideoFromUrl(v.url, config.MOVIE_MAX_MB),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 420000)),
    ]);
    if (!buffer || buffer.length < 50000) throw new Error('empty');
    console.log(`🎬 movie sent: ${Math.round(buffer.length / 1024)}KB ${title || v.title || ''}`);
    await deliverMovieResult(sock, remoteJid, buffer, title || v.title, prog, 'video/mp4');
  } catch (e) {
    console.warn('🎬 movie dl fail:', String((e && e.message) || '').slice(0, 160));
    try {
      const links = await resolveMediaUrls(v.url);
      if (links.length) {
        await sock.sendMessage(remoteJid, { text: `🔗 קישור הורדה ישיר (נפתח בדפדפן):\n${links.slice(0, 2).join('\n')}` }).catch(() => {});
      }
    } catch {}
    await sock.sendMessage(remoteJid, { text:
      `😢 ההורדה נכשלה (${String((e && e.message) || '').slice(0, 90)}).\nנסה סרטון אחר: ${config.BOT_PREFIX}סרט <שם>` }).catch(() => {});
  } finally {
    movieDlActive.delete(key);
  }
  return true;
}
// 🎨 זיהוי בקשת המשך/עריכה לתמונה קודמת (לפני שה-AI מפרש אותה בטעות כבקשה חדשה)
const IMG_EDIT_START = /^(ערוך|ערכי|תערוך|תערכי|שנה|שני|תשנה|תשני|החלף|החליפי|תחליף|הוסף|הוסיפי|תוסיף|הסר|הסירי|תסיר|תקן|תקני|תתקן|הפוך|הפכי|תהפוך|עשה|עשי|תעשה|תערוך|תוסיפי|שים|תשים|תצייר|צייר|יותר|פחות|שיהיה|שיהיו|יהיה|יהיו|בגדים|רקע|צבע|סגנון|אותו|אותה|אותם|אותן)(?=\s|$)/i;
const IMG_NEW_REQUEST = /(?:תמונה|ציור|צייר|image|draw).{0,25}(?:של|על|עם)|^(?:תמונה|צייר|ציור|image|draw|תצייר)(?=\s|$)|^(?:עשה|עשי|תעשה|תעשי)\s+לי\s+תמונה/i;
const IMG_FOLLOWUP_START = /^(יותר|פחות|שיהיה|שיהיו|יהיה|יהיו|אותו|אותה|אותם|אותן|תוסיף|תוסיפי|הוסף|הוסיפי|תעשה\s+(?:שיהיה|שיהיו|שתהיה|שתהיו|אותה|אותו|אותם|אותן|אחת|בתמונה))/i;
const IMG_CONTEXT_WORD = /תמונה|רקע|צבע|בגד|פנים|אותה|אותו|אותם|אותן|יותר|פחות|שיהיה|בתמונה/i;
const looksLikeImageEdit = (t) => IMG_EDIT_START.test(String(t || ''));
const looksLikeImageFollowUp = (t) => {
  const s = String(t || '').trim();
  if (!s) return false;
  if (IMG_FOLLOWUP_START.test(s)) return true;
  if (!IMG_EDIT_START.test(s)) return false;
  // מילים שהן גם פקודה בפני עצמן (רקע/צבע/סגנון) — לא עריכה אלא פקודה רגילה
  if (/^(?:רקע|צבע|סגנון)(?:\s|$)/i.test(s)) return false;
  return IMG_CONTEXT_WORD.test(s);
};
const looksLikeNewImage = (t) => IMG_NEW_REQUEST.test(String(t || ''));
const mgmtGroupList = new Map(); // 👑 רשימת קבוצות אחרונה לצ'אט ניהול (לבחירה מספרית)
 // 🔍 התחברות Truecaller ממתינה ל-OTP (remoteJid -> {phone, loginJson, at})
const mePending = new Map(); // 📇 חיבור Me ממתין לקוד (remoteJid -> {phone, at})
 // 🔒 מתי נשלחה תשובת "רק בקבוצות" לאחרונה לכל צ'אט פרטי (נגד ספאם)
const naLogAt = new Map(); // 🚫 לוג חד-פעמי לקבוצות לא מורשות (לזיהוי קבוצה חסרה)
const reactAt = new Map(); // 😀 מתי הגיב באימוג'י לאחרונה לכל קבוצה (שלא יציף)
const lidPnMap = new Map(); // 👀 LID -> ספרות טלפון בינלאומיות (מיפוי מצטבר)
const LIDMAP_PATH = new URL('./lid-map.json', import.meta.url);
const TEST_GROUP_JID = '120363412673174664@g.us'; // 🧪 ניסוי מולטי בוט — פקודות נעולות רק לכאן
const BOT_STATUS_PATH = new URL('./bot-status.json', import.meta.url);

/** כתיבת מצב החיבור לקובץ — הפאנל קורא אותו ומציג "מחובר / מנותק / ממתין ל-QR". */
function writeBotStatus(patch = {}) {
  try {
    let prev = {};
    try { prev = JSON.parse(fs.readFileSync(BOT_STATUS_PATH, 'utf-8')); } catch {}
    fs.writeFileSync(BOT_STATUS_PATH, JSON.stringify({ ...prev, ...patch, at: Date.now() }));
  } catch {}
}
 // 📱 המספר של הבוט (מולטי בוט)
const OWNER_DIGITS = '972555655217'; // 👑 המספר של הבעלים
try {
  const _lm = JSON.parse(fs.readFileSync(LIDMAP_PATH, 'utf-8'));
  for (const [k, v] of Object.entries(_lm || {})) {
    if (!/^\d+$/.test(k) || !/^\d{10,15}$/.test(String(v))) continue;
    lidPnMap.set(k, String(v));
    // 🤖 שמירת JID ידוע (LID) לשליחה לבוטי-התמונות
    if (INSTINCT_KNOWN.includes(String(v)) && !instinctSendJids.has(String(v))) {
      instinctSendJids.set(String(v), `${k}@lid`);
    }
  }
} catch {}
lidPnMap.set('173225392734366', '972555655217'); // ✅ מיפוי ידוע (נשמר גם לקובץ)
let _lidSaveT = null;
function lidMapSave() {
  try {
    clearTimeout(_lidSaveT);
    _lidSaveT = setTimeout(() => {
      try { fs.writeFileSync(LIDMAP_PATH, JSON.stringify(Object.fromEntries(lidPnMap))); } catch {}
    }, 5000);
  } catch {}
}
function lidMapSet(lid, digits) {
  const l = String(lid || '').split('@')[0], d = svDigits(digits);
  if (/^\d+$/.test(l) && d) { lidPnMap.set(l, d); lidMapSave(); }
}
const svNameCache = new Map(); // 👀 jid -> שם אחרון שנראה (pushname/contacts)
const presenceSeen = new Map(); // 🕵️ user -> {at, lastSeen} — נראות לאחרונה (לפי פרטיות הצד השני)
/** ספרות בינלאומיות ממספר/JID (972...), או null. */
function svDigits(raw) {
  let d = String(raw || '').split('@')[0].replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('972') && d.length >= 11) return d;
  if (/^0\d{8,9}$/.test(d)) return '972' + d.slice(1);
  if (d.length >= 10) return d;
  return null;
}
/** פתרון JID צופה -> {digits, lid}. */

/** שליפת כל ה-JIDים מאובייקט (סריקה עמוקה, בלי תלות במבנה). */
function scanJids(obj, out = new Set()) {
  try {
    if (typeof obj === 'string') {
      if (/^\d+@(lid|s\.whatsapp\.net)$/.test(obj)) out.add(obj);
    } else if (Array.isArray(obj)) {
      for (const x of obj) scanJids(x, out);
    } else if (obj && typeof obj === 'object') {
      for (const x of Object.values(obj)) scanJids(x, out);
    }
  } catch {}
  return out;
}
/** המספר של בעל הצ'אט הפרטי (PN ישיר או מיפוי LID מצטבר), או null. */
function resolveOwnPhone(jid) {
  const u = String(jid || '').split('@')[0];
  const dom = String(jid || '').split('@')[1] || '';
  if (dom === 'lid') return lidPnMap.get(u) || null;
  return svDigits(u);
}
/** האם המזהה הוא החשבון של הבוט עצמו (כולל LID / הודעה שנשלחה מהמכשיר הנוסף). */

const SV_VIEWS = new URL('./status-views.json', import.meta.url);
const MY_CONTACTS = new URL('./my-contacts.json', import.meta.url);
function svLoadViews() { try { return JSON.parse(fs.readFileSync(SV_VIEWS, 'utf-8')); } catch { return { items: {} }; } }
function svSaveViews(db) {
  try {
    const cut = Date.now() - 48 * 3600 * 1000;
    for (const [k, v] of Object.entries(db.items || {})) {
      if (!v || (v.firstAt || 0) < cut) delete db.items[k];
    }
    fs.writeFileSync(SV_VIEWS, JSON.stringify(db));
  } catch {}
}
function svRecordView(statusId, viewerJid) {
  try {
    const db = svLoadViews();
    db.items = db.items || {};
    const it = db.items[statusId] || (db.items[statusId] = { firstAt: Date.now(), viewers: {} });
    if (!it.viewers[viewerJid]) {
      it.viewers[viewerJid] = { at: Date.now() };
      svSaveViews(db);
      console.log(`👀 צפייה בסטטוס: ${viewerJid}`);
    }
  } catch {}
}


/** installationId של Truecaller אם חובר (שיתוף בין בלוק הזיהוי לסריקה). */

// --- 📇 Me bridge (Python meapi) ---

/** קריאה לגשר Me — מחזיר אובייקט JSON או null. session = ספרות הטלפון של בעל החיבור. */

/** סשן Me של שולח ההודעה (לפי מספר), או '' — כל אחד מתחבר עם המספר שלו. */


/** איש קשר מ-Me -> ספרות בינלאומיות או null. */

/** פענוח VCF -> {digits: name}. */

/** שמירת מפתח ל-.env (לקישור/שם/קידומת) — בלי לאבד שורות. */
function persistEnv(key, value) {
  try {
    const p = new URL('./.env', import.meta.url);
    let env = '';
    try { env = fs.readFileSync(p, 'utf-8'); } catch {}
    const line = `${key}=${value}`;
    if (new RegExp(`^${key}=.*$`, 'm').test(env)) env = env.replace(new RegExp(`^${key}=.*$`, 'm'), line);
    else env += (env.endsWith('\n') ? '' : '\n') + line + '\n';
    fs.writeFileSync(p, env);
  } catch {}
}
/* ---------- 🧩 פיצ'רים לקבוצה (וי בפאנל על כל פונקציה) ---------- */
const FEATURES = [
  ['chat', '💬 צ׳אט AI'],
  ['image', '🎨 תמונות'],
  ['song', '🎵 שירים'],
  ['video', '🎬 סרטונים והורדות'],
  ['sticker', '⭐ סטיקרים'],
  ['tts', '🔊 הקראה ותמלול'],
  ['info', '🌤️ מידע (מזג/חדשות/מטבע)'],
  ['qr', '🔳 ברקוד'],
  ['games', '🎮 משחקים'],
  ['fun', '😂 כיף'],
  ['bg', '🖼️ רקעים'],
  ['shop', '🛒 קניות'],
  ['site', '🌐 אתרים'],
  ['tools', '⏰ כלי קבוצה'],
];
const WORD2FEAT = {
  'שאל': 'chat', 'ai': 'chat', 'gpt': 'chat', "צ'אט": 'chat', 'בוט': 'chat',
  'תמונה': 'image', 'תמונות': 'image', 'צייר': 'image', 'ציור': 'image', 'תצייר': 'image',
  'פוסט': 'image', 'מודעה': 'image', 'פרסומת': 'image', 'באנר': 'image', 'פלייר': 'image',
  'שיר': 'song', 'מוזיקה': 'song', 'נגן': 'song', 'song': 'song', 'music': 'song',
  'תמונה': 'image', 'תמונות': 'image', 'צייר': 'image', 'ציור': 'image', 'תצייר': 'image', 'image': 'image', 'draw': 'image',
  'וידאו': 'video', 'סרטון': 'video', 'סרטונים': 'video', 'סרט': 'video', 'video': 'video', 'יוטיוב': 'video',
  'הורד-וידאו': 'video', 'הורד-סרטון': 'video', 'הורד סרטון': 'video', 'download-video': 'video',
  'סטיקר': 'sticker', 'מדבקה': 'sticker', 'sticker': 'sticker', 'אוטו-סטיקר': 'sticker',
  'דבר': 'tts', 'קול': 'tts', 'קריין': 'tts', 'תקריא': 'tts', 'say': 'tts', 'speak': 'tts', 'תמלל': 'tts',
  'מזג': 'info', 'חדשות': 'info', 'news': 'info', 'דולר': 'info', 'ביטקוין': 'info', 'שבת': 'info', 'מניה': 'info', 'stock': 'info', 'מדד': 'info', 'מדדים': 'info', 'קצר': 'info', 'רעידת-אדמה': 'info', 'זיהום-אוויר': 'info', 'תרגם': 'info', 'תרגום': 'info',
  'qr': 'qr', 'ברקוד': 'qr', 'קיואר': 'qr',
  'טריוויה': 'games', 'איקס-עיגול': 'games', 'xo': 'games', 'מילים-מעורבבות': 'games', 'scramble': 'games', 'אמת-או-חובה': 'games', 'truth': 'games', 'מלחמת-משפטים': 'games', 'battle': 'games', 'משפט': 'games', 'טופ': 'games', 'נקודות': 'games',
  'גוגל': 'info', 'google': 'info', 'טבלה': 'fun', 'בדיחה': 'fun', 'חידה': 'fun', 'עובדה': 'fun', 'מוטיבציה': 'fun', 'סיפור': 'fun', 'מתכון': 'fun', 'אימון': 'fun', 'טיפ': 'fun', 'ברכה': 'fun', 'אימייל': 'fun', 'מייל': 'fun', 'שכתוב': 'fun', 'נסח': 'fun', 'קוד': 'fun', 'תכנת': 'fun', 'רעיון': 'fun', 'חלום': 'fun', 'פירוש-חלום': 'fun', 'מזל': 'fun', 'הורוסקופ': 'fun', 'מילון': 'fun', 'פירוש': 'fun', 'מדינה': 'fun', 'קוביה': 'fun', 'מטבע': 'fun', 'בחר': 'fun', 'הגרלה': 'fun', 'סיסמה': 'fun', 'מספר': 'fun', 'צבע': 'fun', 'תאריך': 'fun', 'שעה': 'fun', 'עד': 'fun', 'כלב': 'fun', 'חתול': 'fun', 'שועל': 'fun',
  'רקע': 'bg', 'רקעים': 'bg', 'רשימת-רקעים': 'bg', 'טפט': 'bg', 'טפטים': 'bg', 'wallpaper': 'bg',
  'תמונת-פרופיל': 'fun', 'תמונה-פרופיל': 'fun', 'פרופיל': 'fun', 'pp': 'fun', 'avatar': 'fun',
  'קנה': 'shop', 'קניות': 'shop', 'קנייה': 'shop', 'קני': 'shop', 'aliexpress': 'shop', 'ali': 'shop',
  'אתר': 'site', 'אתרים': 'site', 'website': 'site', 'site': 'site',
  'תזכורת': 'tools', 'תזכורות': 'tools', 'מחק-תזכורת': 'tools', 'סקר': 'tools', 'סקר-תוצאות': 'tools', 'סקר-סגור': 'tools', 'תורנות': 'tools', 'יומולדת': 'tools', 'אירוע': 'tools', 'אירועים': 'tools', 'בוקר': 'tools', 'בריף': 'tools', 'מעקב': 'tools', 'הסר-מעקב': 'tools', 'סכם-צאט': 'tools', 'יומן': 'tools', 'שערים-יומי': 'tools', 'חתוך': 'tools', 'פעילות': 'tools',
  'עבודה': 'tools', 'עבודות': 'tools', 'jobs': 'tools',
};
// פקודות מטא/ניהול — תמיד פעילות (לא חלק מהפיצ'רים)
const META_ALWAYS = new Set(['עזרה', 'תפריט', 'help', 'menu', 'התחל', 'start', 'מדריך', 'מדריך-מלא', 'guide', 'מצב', 'status', 'id', 'מזהה', 'מנהלים', 'מנהלים-רשימה', 'רשימת-מנהלים', 'אדמין', 'ניהול', 'admin', 'הגדרות', 'הגדרות-ניהול', 'settings', 'מנוע', 'קישורים', 'אנטי-קישורים', 'antilink', 'סטיקרים', 'אנטי-סטיקר', 'antisticker', 'קישורים-מותרים', 'לינקים-מותרים', 'linkallow', 'שומר', 'שומר-ai', 'aiguard', 'קללות', 'אנטי-קללות', 'סינון-קללות', 'מילה-אסורה', 'מחק-מילה', 'מילים-אסורות', 'רשימה-אסורה', 'ספאם-קשוח', 'אנטי-ספאם', 'ברוכים', 'ברוכים-הבאים', 'welcome', 'חוקים', 'rules', 'תייג', 'כולם', 'tagall', 'אזהרה', 'אזהרות', 'נקה-אזהרות', 'נקה-אזהרה', 'שחרר', 'מושתקים', 'קיק', 'kick', 'קדם', 'promote', 'הורד-ניהול', 'הסר-ניהול', 'demote', 'נעל', 'lock', 'פתח', 'unlock', 'שם', 'תיאור', 'תיאור-קבוצה', 'נקה', 'מחק-תשובה', 'מחק', 'מחק-הודעה', 'delete', 'סטטוס-קבוצה', 'השתק', 'השתק-בוט', 'כבה-בוט', 'כבה', 'הדלק-בוט', 'הדלק', 'mute-bot', 'mute', 'אוטו-תמלול', 'תמלול-בלבד', 'פתח-בוט', 'בוט-פתח', 'unmute-bot', 'unmute', 'פרו', 'pro', 'פרו-בטל', 'פרו-ביטול', 'pro-cancel', 'פרו-מצב', 'מצב-פרו', 'פרו-סטטוס', 'סטטוס-פרו', 'pro-status', 'מנויים', 'מנוי-רשימה', 'pro-list', 'הורד', 'קבוצות', 'רשימת-קבוצות', 'groups', 'לקבוצה', 'לקבוצת', 'לקבוץ', 'togroup', 'מערכת', 'סטטוס-מערכת', 'system', 'לוג', 'יומן-מערכת', 'log', 'logs', 'גיבוי', 'גבה', 'backup', 'שם-בוט', 'botname', 'קידומת', 'פרפיקס', 'prefix', 'הפעל-מחדש', 'ריסטארט', 'restart', 'הצטרף', 'הצטרפות', 'join', 'אשר', 'אשר-קבוצה', 'approve', 'בטל-אישור', 'בטל-אישור-קבוצה', 'unapprove', 'עזוב', 'עזוב-קבוצה', 'leave', 'זהה', 'זיהוי', 'מי-זה', 'truecaller', 'tc', 'זהה-התחבר', 'זיהוי-התחבר', 'tc-login', 'זהה-קוד', 'זיהוי-קוד', 'tc-code', 'זהה-נתק', 'זיהוי-נתק', 'tc-logout', 'מי-צפה', 'מי-צפו', 'צפו', 'צפיות', 'סטטוס-צפיות', 'מי-ראה', 'status-views', 'נקה-צפיות', 'אפס-צפיות', 'נקה-צפיה', 'אנשי-קשר', 'רשימת-קשר', 'my-contacts', 'מי-שמר-אותי', 'מי-שמר', 'בדיקת-שמירה', 'בדוק-שמירה', 'בדוק-שמר', 'סריקה-עמוקה', 'סריקה-מעמיקה', 'deep-scan', 'אמור', 'אמור-בניסוי', 'כבוט', 'בתור-הבוט', 'as-bot', 'ערוץ-עוקבים', 'ערוץ', 'עוקבים', 'עוקבי-ערוץ', 'channel', 'me-התחבר', 'me-חבר', 'me-login', 'me-קוד', 'me-code', 'me-נתק', 'me-logout', 'me-מצב', 'me-סטטוס', 'me-status', 'me-זהה', 'me-זיהוי', 'me-search']);
const featLabel = (f) => (FEATURES.find((x) => x[0] === f) || [])[1] || f;
function isFeatureOn(gd, feat) {
  return ((gd && gd.features) || {})[feat] !== false;
}
 // תרגום שאילתות לאנגלית לחיפוש מאגר נוסף (query -> {en, at})

const lidPhoneCache = new Map(); // מיפוי LID פרטי -> טלפון (נלמד מרשימות קבוצות)
// 💎 מטמון מנויים (טלפונים + LID) — נרענן כל 5 דקות, כדי לא לקרוא לגיליון בכל הודעה
const proPhones = new Set();
const proLids = new Set();
let proRefreshAt = 0, proRefreshRun = false;

/** האם JID/טלפון מנוי (לפי מטמון). */
function isProCached(who) {
  try {
    const bare = String(who || '').split('@')[0];
    if (!bare) return false;
    if (proLids.has(bare)) return true;
    const ph = normPhone(bare);
    return !!(ph && proPhones.has(ph));
  } catch { return false; }
}
/** מכסת חינם יומית בקבוצות — מבוטלת: הבוט חינמי לגמרי, תמיד מותר. */
async function checkFreeQuota(sock, chatJid, sender, fromMe, isGroup) {
  return true;
}
function trackBotSent(res) {
  try {
    const id = res?.key?.id;
    if (id) {
      botSentIds.add(id);
      if (botSentIds.size > 500) botSentIds.delete(botSentIds.values().next().value);
    }
  } catch {}
  return res;
}
function pushHistory(jid, role, content, sender = '') {
  const arr = chatHistory.get(jid) || [];
  arr.push({ role, content: content.slice(0, 1000), sender: role === 'user' ? String(sender || '').slice(0, 40) : '' });
  while (arr.length > 10) arr.shift();
  chatHistory.set(jid, arr);
}

function getTextMessage(msg) {
  return (
    msg.message?.conversation ||
    msg.message?.extendedTextMessage?.text ||
    msg.message?.imageMessage?.caption ||
    msg.message?.videoMessage?.caption ||
    ''
  ).trim();
}

function getQuotedMessage(msg) {
  return (
    msg.message?.extendedTextMessage?.contextInfo?.quotedMessage || null
  );
}

/** תגובת אימוג'י על הודעת המשתמש (רק בקבוצות עוזר): "קיבלתי, עובד על זה". */
function ack(sock, msg, emoji) {
  try {
    const jid = msg.key.remoteJid;
    if (isAssistantGroup(jid)) sock.sendMessage(jid, { react: { text: emoji, key: msg.key } }).catch(() => {});
  } catch {}
}

/** בונה טבלה ושולח כתמונה (ואם הציור נכשל — כטקסט). */
async function sendTableReply(sock, jid, request, context) {
  const tbl = await buildTable(request, context);
  try {
    const png = await renderTablePng(tbl);
    const note = tbl.fromContext ? '' : '\n⚠️ הנתונים מהידע הכללי שלי — כדאי לוודא לפני שסומכים.';
    await sock.sendMessage(jid, { image: png, caption: `📊 ${tbl.title || 'הטבלה שביקשת'}${note}` });
  } catch (e) {
    console.warn('table render fail:', String(e?.message || '').slice(0, 100));
    await sock.sendMessage(jid, { text: tableToText(tbl) });
  }
}

function isMentioningBot(msg, botJid) {
  const ctx = msg.message?.extendedTextMessage?.contextInfo;
  const mentioned = ctx?.mentionedJid || [];
  if (botJid && mentioned.includes(botJid)) return true;
  return false;
}

/** האם ההודעה היא תשובה (reply/ציטוט) להודעה שהבוט שלח — להמשך שיחה בלי ! */
function isReplyToBot(msg) {
  try {
    const m = msg.message || {};
    const ctx =
      m.extendedTextMessage?.contextInfo ||
      m.imageMessage?.contextInfo ||
      m.videoMessage?.contextInfo ||
      m.audioMessage?.contextInfo ||
      m.pttMessage?.contextInfo ||
      m.documentMessage?.contextInfo ||
      m.stickerMessage?.contextInfo ||
      null;
    const sid = ctx?.stanzaId;
    return !!(sid && botSentIds.has(sid));
  } catch {
    return false;
  }
}

async function sendTyping(sock, jid, ms = 800) {
  try {
    await sock.sendPresenceUpdate('composing', jid);
    await new Promise((r) => setTimeout(r, ms));
  } catch { /* ignore */ }
}

// מהלך אחד באיקס-עיגול + הודעה לקבוצה. מחזיר true אם המהלך בוצע.


// עוטף שאלה בסגנון האישיות של הקבוצה (אם הוגדרה)


// --- שורת פרו בראש כל הודעת בוט (מוגדרת ב-PRO_PROMO) ---
function proHeader() {
  const promo = (config.PRO_PROMO || '').trim();
  if (!promo) return '';
  return `${promo}\n\n`;
}

// --- שורת קבוצה ראשית בסוף כל הודעת בוט (מוגדרת ב-MAIN_GROUP_URL) ---
function donateFooter() {
  const url = (config.MAIN_GROUP_URL || '').trim();
  if (!url) return '';
  return `\n\n━━━━━━━━━━━━━━\n👥 *הצטרפו לקבוצה הראשית של הבוט:*\n${url}`;
}

// --- חיפוש אינטרנט אוטומטי בשאלה (מחליף את הפקודה הנפרדת שהוסרה) ---
// 🔎 חיפוש רשת רק לשאלות עובדתיות/חדשותיות — לא לשיחת חולין.





// --- כיתוב מם: "עליון / תחתון" → {top, bottom} (בלי / = תחתון) ---


// הורדת מדיה עם ניסיונות חוזרים + לוג מפורט (אבחון כשלים כמו fetch failed)
async function downloadMediaRetry(target, label, tries = 3) {
  const mm = (target && target.message) || {};
  const kind = mm.imageMessage ? `image/${mm.imageMessage.mimetype || ''}`
    : mm.videoMessage ? `video/${mm.videoMessage.mimetype || ''}`
    : mm.stickerMessage ? 'sticker' : 'unknown';
  let lastErr = null;
  for (let i = 1; i <= tries; i++) {
    try {
      const buf = await downloadMediaMessage(target, 'buffer', {});
      console.log(`📥 מדיה (${label}, ${kind}): ${(buf && buf.length) || 0} bytes בניסיון ${i}`);
      if (buf && buf.length > 100) return buf;
      lastErr = new Error(`קובץ ריק (${(buf && buf.length) || 0} bytes)`);
    } catch (e) {
      lastErr = e;
      console.warn(`📥 ניסיון ${i} (${label}, ${kind}) נכשל:`, String((e && e.message) || e).slice(0, 160));
      await new Promise((r) => setTimeout(r, 2000 * i));
    }
  }
  throw lastErr || new Error('DOWNLOAD_FAIL');
}



let activeSock = null;
let restartTimer = null;
let pairRetryTimer = null; // ⏳ לולאת צימוד אוטומטית אחרי loggedOut
let pairRetryDelay = 3 * 60 * 1000; // מתחיל מ-3 דקות, גדל עד 30
let groupsListed = false;
let schedulerOn = false;

function todayStr() {
  const n = new Date();
  return `${n.getFullYear()}-${n.getMonth() + 1}-${n.getDate()}`;
}

let lastYtUpdate = '';
async function maybeUpdateYtDlp() {
  // עדכון שבועי (ימי ראשון) כדי שתמיד יעבוד מול יוטיוב
  const n = new Date();
  const week = `${n.getFullYear()}-W${Math.ceil(n.getDate() / 7)}-${n.getMonth() + 1}`;
  if (n.getDay() !== 0 || lastYtUpdate === week) return;
  lastYtUpdate = week;
  try {
    const { execFile } = await import('node:child_process');
    const { promisify } = await import('node:util');
    const ytdlp = [`${os.homedir()}/.local/bin/yt-dlp`, '/usr/local/bin/yt-dlp', '/usr/bin/yt-dlp'].find((p) => fs.existsSync(p)) || 'yt-dlp';
    await promisify(execFile)(ytdlp, ['--update-to', 'stable'], { timeout: 120000 });
    console.log('yt-dlp עודכן ✅');
  } catch (e) {
    console.warn('yt-dlp update:', e.message?.slice(0, 100));
  }
}

// --- 📊 סקר בעלים מהפרטי: שידור לכל הקבוצות + תוצאות כעבור 24 שעות ---
const BROADCAST_POLLS_PATH = new URL('./broadcast-polls.json', import.meta.url);
const BROADCAST_POLL_TTL_MS = 24 * 60 * 60 * 1000;
let broadcastPollsRunning = false;

function loadBroadcastPolls() {
  try {
    const db = JSON.parse(fs.readFileSync(BROADCAST_POLLS_PATH, 'utf-8'));
    if (!Array.isArray(db.polls)) db.polls = [];
    return db;
  } catch { return { polls: [] }; }
}
function saveBroadcastPolls(db) {
  try { fs.writeFileSync(BROADCAST_POLLS_PATH, JSON.stringify(db)); } catch {}
}
/** קבוצות שהבוט פועל בהן (ALLOWED_GROUPS, ואם אין — כל הקבוצות שהבוט חבר בהן). */

/** שולח סקר לכל הקבוצות וקובע שליחת תוצאות לבעלים בעוד 24 שעות. */

/** בשלות: סוגר את הסקרים בקבוצות ושולח לבעלים סיכום תוצאות. */
async function checkBroadcastPolls(sock) {
  if (broadcastPollsRunning) return;
  broadcastPollsRunning = true;
  try {
    const db = loadBroadcastPolls();
    const due = db.polls.filter((p) => !p.resultsSent && Date.now() >= (p.dueAt || 0));
    if (!due.length) return;
    for (const bp of due) {
      let out = `📊 *תוצאות הסקר*\n*${bp.question}*\n`;
      let grand = 0;
      for (const jid of bp.targets || []) {
        let gd = null;
        try { gd = gdata(jid); } catch { continue; }
        const poll = (gd.polls || []).find((p) => p.broadcastId === bp.id);
        if (!poll) continue;
        poll.open = false;
        const counts = poll.options.map(() => 0);
        for (const v of Object.values(poll.votes || {})) {
          const i = poll.options.indexOf(v);
          if (i >= 0) counts[i]++;
        }
        const total = counts.reduce((a, b) => a + b, 0);
        grand += total;
        const subject = (gd.subject || '').trim() || jid.split('@')[0];
        out += `\n🏷️ *${subject}* — ${total} מצביעים\n`;
        poll.options.forEach((o, i) => { out += `   ${i + 1}. ${o} — *${counts[i]}*\n`; });
      }
      out += `\n🗳️ סה״כ הצבעות: *${grand}*`;
      try {
        await sock.sendMessage(bp.ownerJid, { text: out });
        bp.resultsSent = true;
        bp.resultsSentAt = Date.now();
        console.log(`📊 poll results sent: ${bp.question} (${grand} votes)`);
      } catch (e) {
        console.warn('📊 poll results send fail:', (e?.message || '').slice(0, 100));
        bp.resultsAttempts = (bp.resultsAttempts || 0) + 1;
        if (bp.resultsAttempts >= 10) bp.resultsSent = true;
      }
    }
    saveStore();
    saveBroadcastPolls(db);
  } finally {
    broadcastPollsRunning = false;
  }
}


// 🖥️ יישום פקודות מהפאנל (admin-ops.json) — רץ כל 3 שניות, כך ששינוי בפאנל נכנס לתוקף כמעט מיד
function schedulerOps(sock) {
  if (!sock) return;
    try {
      const opsPath = new URL('./admin-ops.json', import.meta.url);
      let ops = null;
      try { ops = JSON.parse(fs.readFileSync(opsPath, 'utf-8')); } catch {}
      if (Array.isArray(ops) && ops.length) {
        try { fs.unlinkSync(opsPath); } catch {}
        const ADMIN_TOGGLES = ['antilink', 'antispam', 'anticurse', 'antiSticker', 'aiguard', 'welcome', 'autoSticker', 'autoTranslate', 'autoTranscribe', 'onlyTranscribe', 'morning', 'rates', 'brief'];
        for (const op of ops) {
          try {
            if (op && op.op === 'sendAd') {
              sendAdNow(sock, { force: !!op.force })
                .then((r) => console.log(`📣 panel sendAd: ${r.ok ? `${r.sent}/${r.total}` : r.error}`))
                .catch(() => {});
              continue;
            }
            if (op && op.op === 'publishText') {
              publishText(sock, op.text).then((r) => console.log(`📣 panel publishText: ${r.ok ? 'ok' : r.error}`)).catch(() => {});
              continue;
            }
            if (op && op.op === 'sendDeal') {
              sendDealNow(sock, { force: true, targets: op.jid ? [op.jid] : null })
                .then((r) => console.log(`🛒 panel sendDeal: ${r.ok ? `${r.sent}/${r.total}` : r.error}`))
                .catch(() => {});
              continue;
            }
            if (op && op.op === 'say' && op.jid) {
              sock.sendMessage(op.jid, { text: String(op.text || '').slice(0, 2000) })
                .then(() => console.log(`💬 panel say -> ${op.jid}`))
                .catch(() => {});
              continue;
            }
            if (op && op.op === 'listGroupsLive') {
              refreshLiveGroups(sock, { force: true })
                .then(() => console.log('👥 listGroupsLive done'))
                .catch(() => {});
              continue;
            }
            if (!op || !op.jid) continue;
            const gd = gdata(op.jid);
            if (op.op === 'toggle' && ADMIN_TOGGLES.includes(op.key)) {
              gd.toggles[op.key] = !!op.value;
            } else if (op.op === 'linkAllow' && Array.isArray(op.domains)) {
              gd.linkAllow = op.domains.map((d) => String(d || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].trim()).filter((d) => d.includes('.')).slice(0, 30);
            } else if (op.op === 'clearWarns') {
              if (op.user) clearWarns(gd, op.user);
              else gd.warns = {};
            } else if (op.op === 'mute' && op.user) {
              muteUser(gd, op.user);
            } else if (op.op === 'muteChat') {
              gd.botMutedUntil = Date.now() + 10 * 365 * 24 * 3600 * 1000;
            } else if (op.op === 'unmuteChat') {
              gd.botMutedUntil = 0;
            } else if (op.op === 'unmute' && op.user) {
              unmuteUser(gd, op.user);
            } else if (op.op === 'rules') {
              gd.rules = String(op.text || '').slice(0, 500);
            } else if (op.op === 'features' && op.features && typeof op.features === 'object') {
              const KNOWN = ['chat', 'image', 'song', 'video', 'sticker', 'tts', 'info', 'qr', 'games', 'fun', 'bg', 'site', 'tools', 'shop'];
              gd.features = gd.features || {};
              for (const k of KNOWN) {
                if (op.features[k] !== undefined) gd.features[k] = !!op.features[k];
              }
            } else if (op.op === 'welcome' && op.text !== undefined) {
              if (String(op.text || '').trim()) gd.welcomeText = String(op.text).slice(0, 300);
            }
            console.log(`🖥️ admin-op: ${op.op} ${op.jid}`);
          } catch {}
        }
        saveStore();
      }
    } catch {}
}

async function schedulerTick() {
  try {
    const sock = activeSock;
    if (!sock) return;
    writeBotStatus({ heartbeat: Date.now(), uptime: Math.round(process.uptime()), pid: process.pid });
    // 🧹 ניקוי זיכרון מדיה זמני (כולל תמונות אחרונות לעריכה) — מונע גדילה בלתי מוגבלת
    try {
      for (const [jid, lm] of lastMedia) {
        if (!lm || !lm.at || Date.now() - lm.at > 60 * 60000) lastMedia.delete(jid);
      }
    } catch {}
    checkBroadcastPolls(sock).catch(() => {});
    // 🛒 רענון רשימת הקבוצות החיות (פעם ב-6 שעות) + דילים אוטומטיים (פעם בדקה)
    refreshLiveGroups(sock).catch(() => {});
    dealsTick(sock).catch((e) => console.warn('deals tick:', (e?.message || '').slice(0, 120)));
    tickGroupTools(sock).catch(() => {});
    maybeUpdateYtDlp().catch(() => {});
    if (!globalThis.__instinctResolved) {
      globalThis.__instinctResolved = true;
      resolveInstinct(sock).catch(() => {});
      resolveVideoBots(sock).catch(() => {});
    }
    // 🕯️ מצב שבת: בדיקת מעברים (כניסה/יציאה) פעם בדקה
    try {
      await shabbatRefresh().catch(() => {});
      const nowAct = shabbatActive();
      if (nowAct !== null && sock) {
        let jids = [];
        try {
          const s = JSON.parse(fs.readFileSync(new URL('./bot-store.json', import.meta.url), 'utf-8'));
          jids = Object.keys(s.groups || {}).filter((j) => j.endsWith('@g.us'));
        } catch {}
        for (const jid of jids) {
          let gd = null;
          try { gd = gdata(jid); } catch { continue; }
          if (!gd || !gd.shabbatAuto) continue;
          if (nowAct && gd.shabbatState !== 'on') {
            gd.shabbatState = 'on';
            try { saveStore(); } catch {}
            console.log(`🕯️ שבת נכנסה (כיבוי חצי שעה לפני הדלקה) — נועל ${jid}`);
            try { await sock.groupSettingUpdate(jid, 'announcement'); }
            catch (e) { console.warn('🕯️ נעילה נכשלה (הבוט חייב להיות מנהל):', (e?.message || '').slice(0, 100)); }
            try {
              await shabbatSend(sock, jid, { text: `🕯️ *שבת שלום!* ✨\n\nהקבוצה נסגרת אוטומטית עד צאת שבת (הבוט נכבה חצי שעה לפני הדלקת נרות). הבוט נח ולא עונה.\n⏳ שולח תמונת זמני שבת... 🌟` });
            } catch {}
            // 🎨 מבקש מה-AI הטוב (+16508702892) "תן לי תמונה של זמני שבת בערים נבחרות" ושולח בקבוצה (לא חוסם את הטיק)
            sendShabbatImage(sock, jid).catch(() => {});
          } else if (!nowAct && gd.shabbatState === 'on') {
            gd.shabbatState = 'off';
            try { saveStore(); } catch {}
            console.log(`🌟 שבת יצאה — פותח ${jid}`);
            try { await sock.groupSettingUpdate(jid, 'not_announced'); }
            catch (e) { console.warn('🕯️ פתיחה נכשלה:', (e?.message || '').slice(0, 100)); }
            try {
              await shabbatSend(sock, jid, { text: `🌟 *שבוע טוב!* ✨\n\nהקבוצה נפתחה — הבוט חזר לעבוד כרגיל 🤖` });
            } catch {}
          }
        }
      }
    } catch (e) {
      console.warn('shabbat tick fail:', (e?.message || '').slice(0, 100));
    }
    // 👥 סריקת כל הקבוצות שהבוט חבר בהן (לפאנל — פעם בשעה)
    if (Date.now() - lastGroupScan > 3600000) {
      lastGroupScan = Date.now();
      (async () => {
        try {
          const all = await sock.groupFetchAllParticipating();
          const map = {};
          for (const [jid, meta] of Object.entries(all || {})) {
            map[jid] = { subject: String(meta?.subject || '').slice(0, 80), at: Date.now() };
          }
          mergeKnownGroups(map);
          console.log(`👥 group scan: ${Object.keys(map).length} קבוצות`);
        } catch (e) {
          console.warn('group scan fail:', (e?.message || '').slice(0, 100));
        }
      })().catch(() => {});
    }
    // 📛 השלמת שמות לקבוצות היסטוריות (5 בכל טיק — לא מכביד)
    (async () => {
      try {
        if (!subjQueue.length) {
          const s = JSON.parse(fs.readFileSync(new URL('./bot-store.json', import.meta.url), 'utf-8'));
          const known = s.knownGroups || {};
          subjQueue = Object.keys(s.groups || {}).filter((j) =>
            j.endsWith('@g.us') && !subjDone.has(j) &&
            !(s.groups[j] || {}).subject && !(known[j] || {}).subject);
        }
        for (let k = 0; k < 5 && subjQueue.length; k++) {
          const jid = subjQueue.shift();
          subjDone.add(jid);
          try {
            const mm = await sock.groupMetadata(jid);
            if (mm?.subject) mergeKnownGroups({ [jid]: { subject: String(mm.subject).slice(0, 80), at: Date.now() } });
          } catch {}
        }
      } catch {}
    })().catch(() => {});
    schedulerOps(sock);
  } catch (e) {
    console.warn('scheduler:', e.message);
  }
}

const seenMsgIds = new Set(); // מזהי הודעות שכבר טופלו (מניעת עיבוד כפול)
async function start() {
  // סגירת חיבור ישן לפני פתיחת חדש — מונע מלחמת חיבורים כפולים
  if (activeSock) {
    try { activeSock.end(); } catch {}
    activeSock = null;
  }
  writeBotStatus({ state: 'connecting', connected: false, pid: process.pid, error: '' });
  const { state, saveCreds } = await useMultiFileAuthState(config.AUTH_DIR);
  // גרסת וואטסאפ Web העדכנית ישירות מהמקור (גרסת ה-repo של Baileys מתיישנת ומחזירה 405); גיבוי: גרסת Baileys
  let version;
  try { ({ version } = await fetchLatestWaWebVersion()); } catch { ({ version } = await fetchLatestBaileysVersion()); }

  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: 'warn' }),
    browser: ['AI-Bot', 'Chrome', '2.0'],
  });
  activeSock = sock;
  attachStatusAudience(sock);

  // עטיפת שליחה: כל הודעה שהבוט שולח נרשמת, כדי לזהות אותה ולדלג עליה
  // + שורת קבוצה-ראשית אוטומטית בסוף כל הודעת טקסט/כיתוב (אם MAIN_GROUP_URL הוגדר)
  const rawSend = sock.sendMessage.bind(sock);
  sock.sendPrivateRaw = rawSend; // 📝 רישום לסטטוס (status-signup.js): היחיד שמותר לו לענות בפרטי — עוקף את חסימת הפרטי שלמטה
  sock.sendMessage = (...args) => {
    // 🔒 שליחה לקבוצות רק לקבוצות שהוגדרו במפורש (SEND_GROUPS). פרטי/סטטוס/ערוצים — חופשי
    // 🔇 פרטי: הבוט לא כותב שום הודעה בצ'אט פרטי (קבוצות/סטטוס/ערוצים — כרגיל)
    if (/@(s\.whatsapp\.net|lid)$/.test(String(args[0] || ''))) {
      console.log(`🔇 חסום (פרטי): ${String(args[0]).split('@')[0].slice(-4)}`);
      return Promise.resolve(undefined);
    }
    // 📺 קבוצת שורטים: רק וידאו (בלי שום טקסט)
    if (isShortsGroup(String(args[0] || ''))) {
      if (!args[1]?.video) { console.log('📺 חסום (קבוצת שורטים): לא וידאו'); return Promise.resolve(undefined); }
      return rawSend(...args);
    }
    if (String(args[0] || '').endsWith('@g.us') && !config.SEND_GROUPS.includes(String(args[0])) && !isDealTarget(String(args[0])) && !isPublishGroup(String(args[0]))) {
      console.log(`🔒 חסום: שליחה לקבוצה לא מוגדרת ${args[0]}`);
      return Promise.resolve(undefined);
    }
    // 🎯 קבוצת שירים/סרטונים: רק קבצי מדיה + הודעות הזרימה (בחירה/התקדמות/שגיאה) — שום דבר אחר
    if (isRestrictedGroup(String(args[0] || ''))) {
      const c = args[1] || {};
      const isText = typeof c.text === 'string' || typeof c.caption === 'string' || c.image;
      const okMedia = c.audio || c.video || c.document || c.delete;
      if (!okMedia && !(typeof c.text === 'string' && RESTRICTED_TEXT_OK.test(c.text))) {
        console.log(`🎯 חסום (קבוצת מדיה): ${String(c.text || c.caption || '').slice(0, 40)}`);
        return Promise.resolve(undefined);
      }
    }
    try {
      // 🤖 ל-Instinct שולחים נקי לגמרי — בלי כותרות/פוטרים/תיוגים (הוא מסרב לקישורים)
      if (isInstinctJid(String(args[0] || ''))) {
        return rawSend(...args)
          .then((r) => { trackBotSent(r); return r; })
          .catch((e) => { console.error(`❌ שגיאת שליחה -> ${args[0]}: ${e?.message || e}`); throw e; });
      }
      const toJid = String(args[0] || '');
      const isGrp = toJid.endsWith('@g.us');
      // 🕯️ שבת: חסימת שליחות לקבוצות במצב-שבת (מתוזמנות/אוטומטיות) — מעברים מורשים בלבד
      try {
        if (isGrp && !shabbatALS.getStore()?.allow) {
          let blocked = false;
          try { blocked = shabbatActive() === true && !!gdata(toJid).shabbatAuto; } catch {}
          if (blocked) {
            console.log(`🕯️ shabbat-silence: skip send -> ${toJid}`);
            return Promise.resolve({ key: { id: `shabbat-${Date.now()}` } });
          }
        }
      } catch {}
      let skipAd = false;
      if (!isGrp) {
        // בפרטי — מנויים לא רואים פרסומת
        const bare = toJid.split('@')[0];
        skipAd = proLids.has(bare) || isProCached(bare) ||
          !!(lidPhoneCache.get(toJid) && proPhones.has(lidPhoneCache.get(toJid)));
      }
      const isJobsGroup = !!(config.JOBS_GROUP && toJid === config.JOBS_GROUP);
      const header = (skipAd || isJobsGroup) ? '' : proHeader();
      const footer = isJobsGroup ? '' : donateFooter();
      const content = args[1];
      if (content && typeof content === 'object' && !content.poll && !isPublishContent(content)) {
        if (typeof content.text === 'string') {
          let t = content.text;
          if (header && !t.includes('0555655217')) t = header + t;
          if (footer && !t.includes('whatsapp.com/')) t = t + footer;
          args[1] = { ...content, text: t };
        } else if (typeof content.caption === 'string') {
          let c = content.caption;
          if (header && !c.includes('0555655217')) c = header + c;
          if (footer && !c.includes('whatsapp.com/')) c = c + footer;
          args[1] = { ...content, caption: c };
        }
      }
    } catch {}
    // 🏷️ תיוג מדויק: התשובה הראשונה בהקשר ההודעה הנוכחית פותחת בתיוג השולח שלה
    // (הקשר נשמר לכל הודעה בנפרד — מקביליות בלי תיוגים שגויים; טקסט/כיתוב בלבד)
    try {
      const chat = args[0];
      const content = args[1];
      const tctx = tagALS.getStore();
      if (tctx && !tctx.used && tctx.jid && chat === tctx.jid && Date.now() - tctx.at < 60000 &&
          tctx.sender && tctx.sender !== 'me' && String(tctx.sender).includes('@') &&
          content && typeof content === 'object' &&
          !content.poll && !content.sticker && !content.audio && !(content.mentions && content.mentions.length)) {
        const tag = `@${String(tctx.sender).split('@')[0]}`;
        if (typeof content.text === 'string') {
          args[1] = { ...content, text: `${tag} ${content.text}`, mentions: [...(content.mentions || []), tctx.sender] };
          tctx.used = true;
        } else if (typeof content.caption === 'string') {
          args[1] = { ...content, caption: `${tag} ${content.caption}`, mentions: [...(content.mentions || []), tctx.sender] };
          tctx.used = true;
        }
      }
    } catch {}
    return rawSend(...args)
    .then((r) => {
      trackBotSent(r);
      try {
        if (r?.key?.id && typeof args[0] === 'string') {
          lastBotKey.set(args[0], r.key);
          if (lastBotKey.size > 100) lastBotKey.delete(lastBotKey.keys().next().value);
        }
      } catch {}
      console.log(`📤 נשלח -> ${args[0]}`);
      try {
        // 🔍 דיאגנוסטיקה זמנית: תצוגה מקדימה של תשובות בקבוצה הראשית
        if (String(args[0] || '') === '120363430145058453@g.us' && args[1] && typeof args[1] === 'object') {
          const pv = args[1].text || args[1].caption || '';
          if (pv) console.log(`📤[grp-reply] ${String(pv).slice(0, 150).replace(/\n/g, ' | ')}`);
        }
      } catch {}
      return r;
    })
    .catch((e) => { console.error(`❌ שגיאת שליחה -> ${args[0]}: ${e?.message || e}`); throw e; });
  };

  // 🔢 קוד חיבור (אופציונלי, רק אם PAIR_PHONE הוגדר והסשן טרם נרשם — לא נוגע בזרימה הרגילה)
  let pairTried = false;
  async function tryPairCode() {
    if (pairTried || !config.PAIR_PHONE || state.creds.registered || state.creds.me) return;
    pairTried = true;
    try {
      const code = await sock.requestPairingCode(config.PAIR_PHONE);
      console.log(`\n🔢🔢🔢 קוד חיבור לוואטסאפ: ${code} 🔢🔢🔢\nהקלד בוואטסאפ > מכשירים מקושרים > קשר באמצעות מספר טלפון\n`);
    } catch (e) {
      console.log('pair code fail:', e?.message?.slice(0, 120));
      pairTried = false;
    }
  }
  setTimeout(tryPairCode, 5000);

  // ⏰ תזמון יומי (פעם אחת לתהליך): ימי הולדת, בוקר-טוב, שערים, מעקב ערוצים
  if (!schedulerOn) {
    schedulerOn = true;
    setInterval(schedulerTick, 60000);
    startAssistantJobs(() => activeSock);
    setInterval(() => { try { schedulerOps(activeSock); } catch (e) { console.warn('ops:', String(e?.message || e).slice(0, 100)); } }, 3000);
  }

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr) {
      console.log('📱 סרוק QR בוואטסאפ > מכשירים מקושרים > קשר מכשיר:');
      writeBotStatus({ state: 'qr', connected: false, qrAt: Date.now(), qrFile: 'qr.png', error: '' });
      qrcode.generate(qr, { small: false });
      // שמירת ה-QR כקובץ תמונה גדול — פתח את qr.png וסרוק מהמסך
      import('qrcode').then(({ default: QRCode }) =>
        QRCode.toFile('./qr.png', qr, { width: 800, margin: 2 })
          .then(() => console.log('🖼️ QR נשמר כקובץ: qr.png — פתח אותו וסרוק מהמסך'))
          .catch(() => {})
      ).catch(() => {});
    }
    if (connection === 'open') {
      console.log('✅ מחובר לוואטסאפ!');
      writeBotStatus({
        state: 'connected',
        connected: true,
        connectedAt: Date.now(),
        user: sock.user?.id || '',
        userName: sock.user?.name || '',
        error: '',
      });
      // 🔐 סנכרון חברי קבוצת השער (עכשיו + כל 15 דקות)
      setTimeout(() => gateSync(sock, lidPnMap), 5000);
      startShorts(() => activeSock);
      startStatuses(() => activeSock);
      startTgBridge(() => activeSock);
      setTimeout(() => syncChatGroups(sock), 8000);
      setTimeout(() => syncArchiveGroups(sock), 10000);
      try { clearInterval(globalThis.__gateTimer); } catch {}
      globalThis.__gateTimer = setInterval(() => gateSync(sock, lidPnMap), 15 * 60 * 1000);
      clearTimeout(pairRetryTimer);
      pairRetryDelay = 3 * 60 * 1000;
      tryPairCode().catch(() => {});
      console.log(`🤖 מנועים: OpenAI=${config.OPENAI_API_KEY ? 'ON' : 'off'} Groq=${config.GROQ_API_KEY ? 'ON' : 'off'} Gemini=${config.GEMINI_API_KEY ? 'ON' : 'off'} Pollinations=ON (חינמי)`);
      // דגל חד-פעמי לרישום קבוצות: LIST_GROUPS=1 npm start
      if (process.env.LIST_GROUPS === '1' && !groupsListed) {
        groupsListed = true;
        setTimeout(async () => {
          if (activeSock !== sock) return; // החיבור התחלף — לא מושך מחיבור מת
          try {
            const groups = await sock.groupFetchAllParticipating();
            const list = Object.entries(groups);
            console.log(`GROUPS_COUNT=${list.length}`);
            for (const [jid, g] of list) console.log(`GROUP: ${g.subject} | ${jid}`);
          } catch (e) {
            console.log('FETCH_FAIL:', e.message);
            groupsListed = false; // נכשל — ננסה שוב בחיבור הבא
          }
        }, 15000);
      }
    }
    if (connection === 'close') {
      const _code = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = _code !== DisconnectReason.loggedOut;
      console.log(`🔌 התנתק (code=${_code ?? '?'}), מנסה להתחבר מחדש:`, shouldReconnect);
      writeBotStatus({
        state: shouldReconnect ? 'reconnecting' : 'logged_out',
        connected: false,
        code: _code ?? null,
        disconnectedAt: Date.now(),
        error: shouldReconnect ? 'מתחבר מחדש...' : 'הסשן התנתק — נדרש QR חדש',
      });
      if (!shouldReconnect) console.log('⛔ הסשן מת (loggedOut) — נדרש QR מחדש או שהמספר חסום.');
      // הפעלה מחדש מעוכבת + ביטול כפילויות — רק חיבור אחד חי בכל רגע
      if (shouldReconnect && activeSock === sock) {
        clearTimeout(restartTimer);
        restartTimer = setTimeout(start, 4000);
      } else if (!shouldReconnect && activeSock === sock) {
        // לולאת צימוד אוטומטית: מנסה שוב כל כמה דקות, qr.png מתעדכן לבד בכל ניסיון
        clearTimeout(pairRetryTimer);
        console.log(`🔄 ניסיון צימוד נוסף בעוד ${Math.round(pairRetryDelay / 60000)} דקות — qr.png יתעדכן לבד`);
        pairRetryTimer = setTimeout(() => {
          pairRetryDelay = Math.min(pairRetryDelay * 1.5, 30 * 60 * 1000);
          if (activeSock === sock) { console.log('🔄 מנסה צימוד מחדש...'); start().catch(() => {}); }
        }, pairRetryDelay);
      }
    }
  });

  // 👋 ברוכים הבאים + רענון מטמון מנהלים (חדש — לא נוגע בחיבור הקיים)
  // 👥 עדכון קבוצות בזמן אמת (וואטסאפ דוחף שינויים) — ישר לפאנל
  sock.ev.on('groups.update', async (updates) => {
    try {
      const map = {};
      for (const g of updates || []) {
        if (g?.id && g?.subject) map[g.id] = { subject: String(g.subject).slice(0, 80), at: Date.now() };
      }
      if (Object.keys(map).length) {
        mergeKnownGroups(map);
        console.log(`👥 groups.update: ${Object.keys(map).length} קבוצות`);
      }
    } catch {}
  });
  sock.ev.on('group-participants.update', async ({ id, participants, action }) => {    try {
      const pids = (participants || []).map((p) => typeof p === 'object' ? (p.id || p.jid || p.participant || '') : String(p || ''));
      console.log(`👥 participants.update: action=${action} group=${id} users=${pids.join(',')}`);
      invalidateMeta(id);
      gateOnParticipants(id, action, participants, lidPnMap);
      // 📛 עדכון מיידי לפאנל: צירוף/שינוי קבוצה מרענן שם ברגע שזה קורה
      (async () => {
        try {
          const mm = await sock.groupMetadata(id).catch(() => null);
          if (mm?.subject) mergeKnownGroups({ [id]: { subject: String(mm.subject).slice(0, 80), at: Date.now() } });
        } catch {}
      })().catch(() => {});
      if (!isGroupAllowed(id, true)) { console.log('👥 skipped: group not allowed'); return; }
      if (action === 'add') {
        const gd = gdata(id);
        if (!gd.toggles.welcome) { console.log('👥 skipped: welcome toggle off'); return; }
        let groupName = '';
        try {
          groupName = (await sock.groupMetadata(id))?.subject || '';
        } catch (e) { console.warn('👥 groupMetadata failed:', e?.message); }
        for (const p of pids) {
          if (!p) continue;
          const name = (gdata(id).names[p] || '').split(' ')[0] || 'חבר חדש';
          let msg = buildWelcome(gd.welcomeText, name, groupName);
          if (gd.rules) msg += `\n\n📜 *חוקי הקבוצה:*\n${gd.rules.slice(0, 400)}`;
          if (isAssistantGroup(id)) msg += `\n\n${assistantMenu()}`;
          try {
            await sock.sendMessage(id, { text: msg, mentions: [p] });
            console.log(`👥 welcome sent to ${p}`);
          } catch (e) {
            console.warn(`👥 welcome send failed to ${p}:`, e?.message);
          }
        }
      }
    } catch (e) {
      console.warn('welcome:', e.message);
    }
  });

  // --- 👀 מעקב צפיות בסטטוס: מי צפה בסטטוס של החשבון המחובר ---
  // (קבלות קריאה ל-status@broadcast מגיעות רק ממי ששמר את המספר)
  sock.ev.on('lid-mapping.update', ({ lid, pn }) => {
    try {
      const l = String(lid || '').split('@')[0];
      const d = svDigits(pn);
      if (l && d) lidMapSet(l, d);
    } catch {}
  });
  sock.ev.on('contacts.update', (ups) => {
    try {
      for (const u of ups || []) {
        if (u?.id && u?.notify) svNameCache.set(String(u.id), String(u.notify).slice(0, 60));
      }
    } catch {}
  });
  // מאזין קל נוסף — רק למיפוי LID->טלפון מהודעות קבוצה (לא מתערב בטיפול הראשי)
  sock.ev.on('messages.upsert', ({ messages }) => {
    try {
      for (const m of messages || []) {
        const p = m?.key?.participant, alt = m?.key?.participantAlt;
        if (p && alt) {
          const d = svDigits(alt);
          if (d) lidMapSet(String(p).split('@')[0], d);
        }
        const pn2 = m?.key?.participantPn;
        if (p && pn2) {
          const d2 = svDigits(pn2);
          if (d2) lidMapSet(String(p).split('@')[0], d2);
        }
        // צ'אט פרטי עם LID: ההודעות היוצאות נושאות remoteJidAlt עם המספר האמיתי
        const rj = m?.key?.remoteJid, rjAlt = m?.key?.remoteJidAlt;
        if (rj && rjAlt) {
          const d3 = svDigits(rjAlt);
          if (d3) lidMapSet(String(rj).split('@')[0], d3);
        }
        const sndPn = m?.key?.senderPn;
        if (rj && sndPn) {
          const d4 = svDigits(sndPn);
          if (d4) lidMapSet(String(rj).split('@')[0], d4);
        }
      }
    } catch {}
  });
  sock.ev.on('message-receipt.update', (updates) => {
    try {
      for (const u of updates || []) {
        const rjid = u?.key?.remoteJid || '';
        if (rjid !== 'status@broadcast') continue;
        const viewer = u?.receipt?.userJid || u?.key?.participant || '';
        const sid = u?.key?.id || 'unknown';
        if (viewer) svRecordView(sid, String(viewer));
      }
    } catch {}
  });
  // 🕵️ איסוף נראות "נראה לאחרונה" — מגיע רק אם הצד השני מאפשר (אנשי קשר/כולם)
  sock.ev.on('presence.update', ({ id, presences }) => {
    try {
      for (const p of Object.values(presences || {})) {
        const ls = p?.lastSeen || p?.lastActive;
        if (ls) presenceSeen.set(String(id || '').split('@')[0], { at: Date.now(), lastSeen: ls });
      }
    } catch {}
  });

/* ---------- 🎵 יצירת שיר/מנגינה עם Suno MCP (שפה חופשית) ---------- */
const sunoUsage = new Map();
function sunoQuotaLeft(jid) {
  const limit = config.SUNO_DAILY_PER_USER;
  if (!limit) return Infinity;
  const d = new Date();
  const key = `${jid}:${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  const used = sunoUsage.get(key) || 0;
  return Math.max(0, limit - used);
}
function sunoQuotaUse(jid) {
  const limit = config.SUNO_DAILY_PER_USER;
  if (!limit) return;
  const d = new Date();
  const key = `${jid}:${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  sunoUsage.set(key, (sunoUsage.get(key) || 0) + 1);
  if (sunoUsage.size > 2000) sunoUsage.clear();
}

async function handleSunoCreation(sock, remoteJid, msg, req) {
  const sender = msg.key.participant || remoteJid;
  const isInstrumental = req.kind === 'instrumental';
  if (!req.lyrics && !req.prompt && !req.style) {
    await sock.sendMessage(remoteJid, { text:
      isInstrumental
        ? `🎼 *איזו מנגינה תרצה?*\n\nכתוב/י למשל: "תעשה לי מנגינה רגועה של פסנתר" או "מנגינה אנרגטית בסגנון מזרחי".`
        : `🎵 *על מה השיר?*\n\nאפשר לכתוב:\n• "תעשה שיר על הים" (Suno יכתוב מילים)\n• "תעשה שיר עם המילים: ..." (המילים שלך)\n• "שיר בסגנון פופ על חברות"` });
    return;
  }
  if (!sunoHasAuth()) {
    await sock.sendMessage(remoteJid, { text: SUNO_SETUP_HELP });
    return;
  }
  if (sunoQuotaLeft(sender) <= 0) {
    await sock.sendMessage(remoteJid, { text: `🎵 הגעת למכסת יצירת השירים היומית (${config.SUNO_DAILY_PER_USER}). נסה/י שוב מחר.` });
    return;
  }

  const ack = isInstrumental
    ? `🎼 יוצר לך מנגינה עם Suno...\nזה יכול לקחת 1–4 דקות ⏳`
    : `🎵 יוצר לך שיר עם Suno${req.lyrics ? ' לפי המילים שלך' : ''}...\nזה יכול לקחת 1–4 דקות ⏳`;
  await sock.sendMessage(remoteJid, { text: ack });

  const progress = setInterval(() => {
    sock.sendPresenceUpdate('composing', remoteJid).catch(() => {});
  }, 20000);
  try { await sock.presenceSubscribe(remoteJid); } catch {}
  try { await sock.sendPresenceUpdate('composing', remoteJid); } catch {}

  try {
    const out = await sunoGenerate(req, {
      timeoutMs: config.SUNO_TIMEOUT_MS,
      onStatus: ({ attempt }) => {
        if (attempt === 4) {
          sock.sendMessage(remoteJid, { text: '🎧 עדיין עובד על זה... Suno לפעמים לוקח כמה דקות 🎶' }).catch(() => {});
        }
      },
    });
    sunoQuotaUse(sender);

    const title = String(out.title || req.title || (isInstrumental ? 'מנגינה עם Suno' : 'שיר עם Suno')).slice(0, 80);
    const lines = [`${isInstrumental ? '🎼' : '🎵'} *${title}*`];
    if (out.duration) lines.push(`⏱️ ${Math.round(out.duration)} שניות`);
    if (req.style) lines.push(`🎸 סגנון: ${req.style.slice(0, 100)}`);
    lines.push('✨ נוצר עם Suno');
    const caption = lines.join('\n');

    let sent = false;
    if (out.buffer && out.buffer.length > 5000) {
      try {
        await sock.sendMessage(remoteJid, { audio: out.buffer, mimetype: 'audio/mpeg', fileName: `${title.replace(/[\\/:*?"<>|]/g, '').slice(0, 60)}.mp3` });
        sent = true;
        try {
          const g = await import('./gallery-log.js');
          g.logCreationWithFile({ type: 'music', prompt: (req.prompt || req.lyrics || title).slice(0, 300), buffer: out.buffer, ext: 'mp3', source: 'whatsapp' });
        } catch {}
      } catch (e) {
        console.warn('suno audio send fail:', (e?.message || '').slice(0, 120));
      }
    }
    if (!sent && out.url) {
      try {
        await sock.sendMessage(remoteJid, { audio: { url: out.url }, mimetype: 'audio/mpeg' });
        sent = true;
      } catch {}
    }
    if (sent) {
      await sock.sendMessage(remoteJid, { text: caption }).catch(() => {});
    } else if (out.url) {
      await sock.sendMessage(remoteJid, { text: `${caption}\n\n🔗 הקישור לשיר:\n${out.url}` });
    } else {
      await sock.sendMessage(remoteJid, { text: '😢 השיר נוצר אבל לא הצלחתי לשלוח את הקובץ. נסה/י שוב בעוד דקה.' });
    }
  } catch (e) {
    const m = (e && e.message) || '';
    console.warn('suno create fail:', m.slice(0, 200));
    if (/SUNO_AUTH/.test(m)) {
      await sock.sendMessage(remoteJid, { text: SUNO_SETUP_HELP });
    } else if (/SUNO_OAUTH|SUNO_TOKEN|SUNO_401/.test(m)) {
      await sock.sendMessage(remoteJid, { text: '🔑 החיבור ל-Suno פג. הבעלים צריך/ה להריץ שוב: `npm run suno-login`' });
    } else if (/credit|quota|insufficient|payment|402|429/i.test(m)) {
      await sock.sendMessage(remoteJid, { text: '💳 נגמרו הקרדיטים ב-Suno או שהבקשה נחסמה. נסה/י שוב מאוחר יותר.' });
    } else if (/SUNO_DOWNLOAD/.test(m)) {
      await sock.sendMessage(remoteJid, { text: '😢 השיר נוצר ב-Suno אבל הורדת הקובץ נכשלה. נסה/י שוב בעוד דקה.' });
    } else if (/SUNO_NO_AUDIO|SUNO_TIMEOUT|SUNO_TOOL/.test(m)) {
      await sock.sendMessage(remoteJid, { text: `😢 Suno לא החזיר שיר מוכן (${m.slice(0, 120)}).\nנסה/י שוב עם תיאור קצר יותר.` });
    } else {
      await sock.sendMessage(remoteJid, { text: `😢 יצירת השיר נכשלה (${m.slice(0, 120)}). נסה/י שוב בעוד דקה.` });
    }
  } finally {
    clearInterval(progress);
    try { await sock.sendPresenceUpdate('paused', remoteJid); } catch {}
  }
}

// טיפול בהודעה יחידה — הוצא מלולאת ה-upsert כדי לאפשר מקביליות (כל ה-continue המקוריים הפכו ל-return)
async function handleChatMessage(sock, botJid, msg) {
      try {
        // מדלגים על כל הודעות החשבון עצמו — חוץ מפקודות שליטה (כבה/הדלק/השתק/פתח).
        // מגיב רק לאנשים אחרים.
        if (msg.key.fromMe) {
          try {
            const _r0 = getTextMessage(msg) || '';
            const _t0 = _r0.startsWith(config.BOT_PREFIX) ? _r0.slice(config.BOT_PREFIX.length).trim() : _r0.trim();
            const _t0n = _t0.replace(/[\s־–—-]+/g, '-'); // מי שמר אותי == מי-שמר-אותי
            const _rj0 = msg.key.remoteJid || '';
            const _mp0 = mePending.get(_rj0);
            const _mpFresh = _mp0 && (Date.now() - _mp0.at < 15 * 60 * 1000);
            // פקודות שהבעלים רשאי להריץ מהחשבון של הבוט עצמו (כולל מדריך Me)
            const _selfOk =
              /^(כבה-בוט|כבה בוט|הדלק-בוט|הדלק בוט|השתק-בוט|השתק בוט|פתח-בוט|בוט-פתח)\b/i.test(_t0) ||
              /^(דילים|דיל|deals)(?:\s|$)/i.test(_t0) ||
              /^(מי-שמר-אותי|מי-שמר|בדיקת-שמירה|סריקה-עמוקה|deep-scan|בדוק-שמירה|בדוק-שמר|מי-צפה|סטטוס-צפיות|נקה-צפיות|אנשי-קשר|me-התחבר|me-חבר|me-login|me-קוד|me-code|me-מצב|me-סטטוס|me-זהה|me-זיהוי|אמור|אמור-בניסוי)\b/i.test(_t0n) ||
              /^(עבודה|עבודות|jobs)(?:-|\s|$)/i.test(_t0n) ||
              (_mpFresh && _mp0.stage === 'code' && /^\d{4,8}$/.test(_t0)) ||
              (_mpFresh && _mp0.stage === 'phone' && /^\+?[\d\s\-()]{9,16}$/.test(_t0));
            if (!_selfOk) return;
          } catch { return; }
        }
        // 🛡️ אותה הודעה נכנסת לא מעובדת פעמיים (שליחה כפולה של וואטסאפ/Baileys)
        {
          const _mid = msg.key.id;
          if (_mid) {
            if (inSeenIds.has(_mid)) return;
            inSeenIds.add(_mid);
            if (inSeenIds.size > 1500) inSeenIds.delete(inSeenIds.values().next().value);
          }
        }
        const remoteJid = msg.key.remoteJid;
        const isGroup = remoteJid.endsWith('@g.us');
        if (isGroup && isShortsGroup(remoteJid)) return; // 📺 קבוצת שורטים — לא מגיב לכלום
        if (/@(s\.whatsapp\.net|lid)$/.test(remoteJid) && !msg.key.fromMe) return; // 🔇 פרטי — לא מגיב
        // 🕯️ שבת: דממה מוחלטת (קבוצה נעולה + שום תגובה) — חוץ מבעלים
        {
          const shAct = shabbatActive();
          if (shAct === null) { shabbatRefresh().catch(() => {}); }
          else if (shAct) {
            const auto = isGroup ? shabbatAutoFor(remoteJid) : true;
            if (auto && !isOwnerMsg(msg, remoteJid)) {
              return;
            }
          }
        }
        // 🎬 תשובות בוט-הסרטונים — לפני Instinct, כדי שווידאו לא ייבלע כממסר תמונות
        if (config.VIDEO_ENABLED && !isGroup && !msg.key.fromMe && isVideoBotJid(remoteJid)) {
          try {
            if (await tryHandleVideoBotMessage(sock, msg, remoteJid)) return;
          } catch (e) {
            console.warn('video relay inbound fail:', (e?.message || '').slice(0, 120));
          }
        }
        // 🎬 תשובת המשתמש לשאלת בוט-הסרטונים — מועברת אליו ולא נספרת במגבלה
        if (config.VIDEO_ENABLED && !msg.key.fromMe && videoPending && videoPending.waitingHuman && videoPending.chatJid === remoteJid) {
          const senderJid = msg.key.participant || remoteJid;
          const senderDigits = videoNormPhone(videoUserKey(senderJid));
          const isRequester = !!senderDigits && senderDigits === videoPending.phoneDigits;
          const answerRaw = (getTextMessage(msg) || '').trim();
          const hasImg = !!msg.message?.imageMessage;
          if (isRequester && (answerRaw || hasImg)) {
            try {
              const vp = videoPending;
              const tag = vp.phoneTag || vp.serial;
              const answerClean = answerRaw.replace(/^[!./]/, '').trim();
              if (hasImg) {
                const buf = await downloadMediaRetry(msg, 'video-answer', 3);
                await sock.sendMessage(vp.sendJid, {
                  image: buf,
                  caption: `#${tag} ${answerClean}`.trim().slice(0, 900),
                });
              } else {
                await sock.sendMessage(vp.sendJid, { text: `#${tag} ${answerClean}`.slice(0, 900) });
              }
              vp.waitingHuman = false;
              vp.extend?.();
              await sock.sendMessage(remoteJid, { text: `🎬 התשובה הועברה לבוט הסרטונים — ממשיך בעבודה (#${tag}).` }).catch(() => {});
              return;
            } catch (e) {
              console.warn('video answer relay fail:', (e?.message || '').slice(0, 120));
            }
          }
        }
        // 🤖 תשובות Instinct (ממסר תמונות): לכידת תמונה לבקשה ממתינה, שאלות טקסט מועברות למבקש
        if (!isGroup && isInstinctJid(remoteJid) && !msg.key.fromMe) {
          instinctSendJid = remoteJid; // זוכרים מאיפה הוא עונה — לשם שולחים
          const inPhone = instinctPhone(remoteJid);
          if (inPhone) instinctSendJids.set(inPhone, remoteJid);
          // תשובה מהבוט השני בזמן שממתינים לראשון — מתעלמים, בלי לענות לו
          if (instinctPending && instinctPending.target && inPhone && inPhone !== instinctPending.target) return;
          if (instinctPending) {
            if (msg.message?.imageMessage || msg.message?.stickerMessage) {
              try {
                const buf = await downloadMediaRetry({ key: msg.key, message: msg.message }, 'instinct', 6);
                const p = instinctPending;
                instinctPending = null;
                instinctFails = 0;
                console.log(`🤖 instinct image captured: ${(buf && buf.length) || 0} bytes`);
                p.resolve(buf);
              } catch (e) {
                console.warn('instinct capture fail:', (e && e.message || '').slice(0, 120));
              }
            } else {
              // שאלת הבהרה מ-Instinct → מעבירים לצ'אט המבקש ומחכים לתשובה אנושית
              const qtext = (getTextMessage(msg) || '').trim().slice(0, 400);
              if (qtext) {
                const p = instinctPending;
                console.log(`🤖 instinct asks: ${qtext.slice(0, 80)}`);
                if (activeJob) activeJob.waitingHuman = true;
                try {
                  // shabbatSend כדי ששאלה לקבוצת שבת-מוד לא תיחסם ע"י שקט-שבת
                  await shabbatSend(sock, p.chatJid, { text: `🤖 *Instinct שואל:*\n${qtext}\n\n_ענו כאן והתשובה תועבר אליו (3 דקות, אחרת אמשיך אוטומטית)_` });
                } catch {}
                // ⏱️ לא מחכים לנצח: בלי תשובה אנושית תוך 3 דקות — נופלים ליצירה ישירה
                try { clearTimeout(instinctQTimer); } catch {}
                instinctQTimer = setTimeout(() => {
                  try {
                    instinctQTimer = null;
                    if (instinctPending && instinctPending.id === p.id) {
                      const pend = instinctPending;
                      instinctPending = null;
                      if (activeJob) activeJob.waitingHuman = false;
                      shabbatSend(sock, pend.chatJid, { text: `🤖 לא עניתם — ממשיך אוטומטית בדרך אחרת... ⏳` }).catch(() => {});
                      pend.reject(new Error('NO_HUMAN_ANSWER'));
                    }
                  } catch {}
                }, 180000);
                if (instinctQTimer.unref) instinctQTimer.unref();
              }
            }
          } else if ((msg.message?.imageMessage || msg.message?.stickerMessage) && instinctLate &&
                     Date.now() - instinctLate.at < 15 * 60 * 1000 &&
                     (!instinctLate.target || !inPhone || inPhone === instinctLate.target)) {
            // תמונה שהגיעה אחרי טיימאאוט — מוסרים באיחור במקום לזרוק
            const late = instinctLate;
            instinctLate = null;
            try {
              const buf = await downloadMediaRetry({ key: msg.key, message: msg.message }, 'instinct-late', 6);
              if (buf && buf.length > 5000) {
                // shabbatSend כדי שמסירה מאוחרת לקבוצת שבת-מוד לא תיחסם
                await shabbatSend(sock, late.chatJid, { image: buf, caption: `🤖 *Instinct השלים (באיחור):*\n"${late.prompt.slice(0, 150)}"` });
                console.log(`🤖 instinct late image delivered (${buf.length} bytes)`);
              }
            } catch (e) {
              console.warn('instinct late fail:', (e && e.message || '').slice(0, 100));
            }
          }
          return;
        }
        // (הודעות fromMe בפרטי כבר סוננו בכניסה — רק פקודות שליטה עוברות)
        // 📛 שמירת שם הקבוצה לסטור (לפאנל) — לכל קבוצה שהבוט רואה, גם לא-מורשית
        if (isGroup) {
          try {
            if (!gdata(remoteJid).subject) {
              getGroupMeta(sock, remoteJid).then((mm) => {
                try {
                  if (mm?.subject) {
                    gdata(remoteJid).subject = String(mm.subject).slice(0, 80);
                    saveStore();
                  }
                } catch {}
              }).catch(() => {});
            }
          } catch {}
        }
        if (!isGroup) {
          // סטטוסים/ערוצים — מתעלמים לגמרי
          if (!/(@s\.whatsapp\.net|@lid)$/.test(remoteJid)) return;
          // 🎉 חינמי לגמרי — צ'אט פרטי פתוח לכולם, בלי שער מנויים
        }
        if (!isGroupAllowed(remoteJid, isGroup) && remoteJid !== (config.MGMT_GROUP || '')) {
          try {
            const _sub = String(gdata(remoteJid).subject || '');
            const _k = String(remoteJid);
            if (Date.now() - (naLogAt.get(_k) || 0) > 5 * 60 * 1000) {
              naLogAt.set(_k, Date.now());
              console.log(`🚫 group not allowed: ${remoteJid} | ${_sub}`);
            }
          } catch {}
          return;
        }
        const prefix = config.BOT_PREFIX;

        const rawText = getTextMessage(msg);
        const quoted = getQuotedMessage(msg);
        const quotedText = (quoted?.conversation || quoted?.extendedTextMessage?.text ||
          quoted?.imageMessage?.caption || quoted?.videoMessage?.caption || '').slice(0, 300);
        // 🧵 שרשור אמיתי: ההודעות האחרונות בצ'אט (כולל של אחרים), כדי להבין "אותו/אותם/יותר ריאליסטי/מה שהוא אמר".
        // lazy — נקרא רק כשיש באמת שאלת AI, כדי לא לקרוא את הקובץ בכל הודעה.
        let _threadCtx = null;
        const getThreadContext = () => {
          if (_threadCtx !== null) return _threadCtx;
          try {
            const botNoise = /^(?:בוט\s+הסרטים|תמלולון|מולטי\s+בוט|בוט\s+AI)/i;
            const lines = recentChat(remoteJid, 14).filter((l) => l && l.text && !botNoise.test(l.name || ''));
            const _curTxt = String(rawText || '').trim().slice(0, 300);
            if (lines.length && String(lines[lines.length - 1].text || '').trim() === _curTxt) lines.pop();
            _threadCtx = lines.slice(-10).map((l) => `${l.name || 'משתמש'}: ${String(l.text).slice(0, 220)}`).join('\n').slice(0, 1600);
          } catch { _threadCtx = ''; }
          return _threadCtx;
        };
        // קריאה לבוט בשמו (בלי תיוג רשמי) — נחשב פנייה, גם בלי !
        const nameCalled = /מולטי[\s-]?בוט|מולטיבוט/i.test(rawText || '');
        const mentioned = isMentioningBot(msg, botJid) || nameCalled;
        const hasImage = !!msg.message?.imageMessage;
        const hasAudio = !!(msg.message?.audioMessage || msg.message?.pttMessage);

        // 🎙️ תמלול אוטומטי של הודעות קוליות (למשל קבוצת "חפ"ק המהפכה" במצב תמלול בלבד)
        if (isGroup && !msg.key.fromMe) {
          const gdT = gdata(remoteJid);
          const autoTr = !!gdT.toggles.autoTranscribe;
          const onlyTr = !!gdT.toggles.onlyTranscribe;
          const muted = !!(gdT.botMutedUntil && Date.now() < gdT.botMutedUntil);
          if (onlyTr) {
            if (hasAudio && autoTr && !muted) {
              const sender = msg.key.participant || remoteJid;
              try {
                await sendTyping(sock, remoteJid, 1200);
                const buf = await downloadMediaMessage(msg, 'buffer', {});
                if (!buf || buf.length < 500) throw new Error('audio-empty');
                const t = await transcribeAudio(buf, 'voice.ogg');
                const name = String(msg.pushName || gdT.names?.[sender] || '').trim();
                await sock.sendMessage(remoteJid, { text: `🎙️ *תמלול${name ? ` — ${name}` : ''}:*\n${t}` });
              } catch (e) {
                console.warn('auto-transcribe fail:', (e && e.message || '').slice(0, 120));
              }
              return;
            }
            // מצב "תמלול בלבד": מתעלמים מכל הודעה שאינה קולית (למעט פקודות שליטה בסיסיות)
            const ctrl = rawText.startsWith(prefix) &&
              /^(כבה-בוט|כבה בוט|הדלק-בוט|הדלק בוט|השתק-בוט|השתק בוט|פתח-בוט|בוט-פתח|אוטו-תמלול|תמלול-בלבד)\b/i
                .test(rawText.slice(prefix.length).trim());
            if (!ctrl) return;
          } else if (hasAudio && isAssistantGroup(remoteJid) && !autoTr && !muted &&
              ((msg.message?.audioMessage?.seconds || msg.message?.pttMessage?.seconds || 0) >= 40)) {
            // 🎙️ הקלטה ארוכה בקבוצת עוזר: תמלול + סיכום קצר
            const sender = msg.key.participant || remoteJid;
            try {
              await sendTyping(sock, remoteJid, 1200);
              const buf = await downloadMediaMessage(msg, 'buffer', {});
              if (!buf || buf.length < 500) throw new Error('audio-empty');
              const t = await transcribeAudio(buf, 'voice.ogg');
              const sum = await summarizeVoice(t);
              const name = String(msg.pushName || gdT.names?.[sender] || '').trim();
              await sock.sendMessage(remoteJid, { text: `🎙️ *תמלול${name ? ` — ${name}` : ''}:*\n${t}${sum ? `\n\n📌 *בקצרה:* ${sum}` : ''}` });
            } catch (e) {
              console.warn('assistant voice fail:', (e && e.message || '').slice(0, 120));
            }
            return;
          } else if (hasAudio && autoTr && !muted) {
            const sender = msg.key.participant || remoteJid;
            try {
              await sendTyping(sock, remoteJid, 1200);
              const buf = await downloadMediaMessage(msg, 'buffer', {});
              if (!buf || buf.length < 500) throw new Error('audio-empty');
              const t = await transcribeAudio(buf, 'voice.ogg');
              const name = String(msg.pushName || gdT.names?.[sender] || '').trim();
              await sock.sendMessage(remoteJid, { text: `🎙️ *תמלול${name ? ` — ${name}` : ''}:*\n${t}` });
            } catch (e) {
              console.warn('auto-transcribe fail:', (e && e.message || '').slice(0, 120));
            }
            return;
          }
        }

        // 🧠 זיכרון + ניקוד + ספאם + טריוויה + סקרים (רץ על כל הודעה בקבוצה)
        {
          const sender = msg.key.participant || (msg.key.fromMe ? 'me' : remoteJid);
          const gd = gdata(remoteJid);
          // 📛 איסוף שמות תמיד — גם מהודעות בלי טקסט (מדבקות/תמונות/הקלטות)
          if (msg.pushName && !gd.names[sender]) {
            gd.names[sender] = String(msg.pushName).slice(0, 40);
            saveStore();
          }
          if (rawText) logMessage(remoteJid, sender, msg.pushName || '', rawText);
          addPoint(remoteJid, sender);
          // אנטי-ספאם שקט — רק מעקב, בלי להתערב בשיחה
          // (נשמר ב-msg._spam כדי שמצב "ספאם-קשוח" של מנהלים יוכל למחוק)
          // פקודות לא נספרות: משחקים/פקודות לגיטימיות לא יגרמו למחיקת ההודעה הבאה.
          if (!msg.key.fromMe && rawText && !rawText.startsWith(prefix)) {
            msg._spam = spamCheck(remoteJid, sender, rawText);
          }
          // טריוויה: תשובה באות/מספר (גם בלי !)
          const tr = gd.trivia;
          if (tr && Date.now() < tr.until) {
            const t = rawText.trim();
            let letter = null;
            if (/^[א-ד]$/.test(t)) letter = t;
            else if (/^[1-4]$/.test(t)) letter = ['א', 'ב', 'ג', 'ד'][+t - 1];
            if (letter) {
              if (letter === tr.correct) {
                gd.trivia = null;
                saveStore();
                addPoints(remoteJid, sender, 5);
                await sock.sendMessage(remoteJid, { text: `🎉 *נכון מאוד!* התשובה: ${tr.correct}\n+5 נקודות! (${(msg.pushName || 'שחקן')})` });
              }
              // תשובה שגויה = שקט, לא מתערבים בשיחה
            }
          } else if (tr && Date.now() >= tr.until) {
            gd.trivia = null;
            saveStore();
            await sock.sendMessage(remoteJid, { text: `⏰ הזמן נגמר! התשובה הנכונה: ${tr.correct}` });
          }
          // 🎮 תשובות בלי ! — משחקים (איקס-עיגול / מילים-מעורבבות / מלחמת-משפטים) ואז סקר
          const tRaw = (rawText || '').trim();
          const isPlainNum = !rawText.startsWith(prefix) && /^\d+$/.test(tRaw);
          if (!rawText.startsWith(prefix) && tRaw && gd.scramble && !isPlainNum) {
            if (isScrambleAnswer(tRaw, gd.scramble.word)) {
              const word = gd.scramble.word;
              gd.scramble = null;
              saveStore();
              addPoints(remoteJid, sender, 3);
              const nm = msg.pushName || gd.names[sender] || 'שחקן';
              await sock.sendMessage(remoteJid, { text: `✅ *נכון!* ${nm} פיצח/ה את "*${word}*" — *+3 נקודות!* 🎉` });
            } else {
              gd.scramble.attempts = (gd.scramble.attempts || 0) + 1;
              saveStore();
            }
          }
          if (isPlainNum) {
            const nNum = +tRaw;
            // 🎬 בחירת סרטון להורדה — רק מי שביקש, רק מספר מהרשימה
            {
              const selKey = movieDlKey(remoteJid, sender);
              const sel = movieDlPending.get(selKey);
              if (sel) {
                const mutedNow = !!(gd.botMutedUntil && Date.now() < gd.botMutedUntil);
                if (isGroup && !isFeatureOn(gd, sel.kind === 'song' ? 'song' : 'video')) {
                  movieDlPending.delete(selKey);
                } else if (!mutedNow) {
                  if (Date.now() - sel.at > MOVIE_DL_TTL) {
                    movieDlPending.delete(selKey);
                  } else if (nNum === 0) {
                    movieDlPending.delete(selKey);
                    await sock.sendMessage(remoteJid, { text: '🎬 בוטל.' });
                    return;
                  } else if (nNum >= 1 && nNum <= sel.items.length) {
                    if (sel.kind === 'song') await downloadSongChoice(sock, remoteJid, sender, nNum);
                    else await downloadMovieChoice(sock, remoteJid, sender, nNum);
                    return;
                  }
                }
              }
            }
            const xoActive = !!gd.xo;
            const xoPlayer = xoActive && (gd.xo.p1 === sender || gd.xo.p2 === sender);
            if (xoActive && xoPlayer) {
              const res = xoApply(gd.xo, sender, nNum);
              if (res.ok) {
                saveStore();
                const w = gd.xo.winner;
                const board = renderXO(gd.xo.board);
                if (w === 'draw') {
                  gd.xo = null; saveStore();
                  await sock.sendMessage(remoteJid, { text: `❌⭕ *תיקו!* \n\n${board}\n\nכתבי ${prefix}איקס-עיגול למשחק חדש.` });
                } else if (w) {
                  const nm = gd.names[w] || 'השחקן';
                  addPoints(remoteJid, w, 10);
                  gd.xo = null; saveStore();
                  await sock.sendMessage(remoteJid, { text: `🏆 *${nm} ניצח/ה!* +10 נקודות 🎉\n\n${board}\n\nכתבי ${prefix}איקס-עיגול למשחק חדש.` });
                } else {
                  const turnName = gd.names[gd.xo.turn] || 'היריב';
                  await sock.sendMessage(remoteJid, { text: `${board}\n\nתורו של *${turnName}* — הקלידי מספר 1-9` });
                }
                return;
              }
              await sock.sendMessage(remoteJid, { text: `⚠️ ${res.error}` });
              return;
            }
            if (gd.battle && gd.battle.phase === 'vote') {
              const keys = (gd.battle.order && gd.battle.order.length)
                ? gd.battle.order
                : Object.keys(gd.battle.entries).slice(0, 3);
              const pick = keys[nNum - 1];
              if (pick) {
                gd.battle.votes[sender] = pick;
                saveStore();
                await sock.sendMessage(remoteJid, { text: `✅ ההצבעה שלך נרשמה (${nNum}).` });
              } else {
                await sock.sendMessage(remoteJid, { text: `⚠️ בחר מספר בין 1 ל-${keys.length}.` });
              }
              return;
            }
            // סקר קבוצתי (כפי שהיה)
            const open = gd.polls.filter((p) => p.open);
            const p = open[open.length - 1];
            const idx = nNum - 1;
            if (p && idx >= 0 && idx < p.options.length) {
              p.votes[sender] = p.options[idx];
              saveStore();
            }
          }
        }

        // 🔕 השתקת בוט זמנית ל הקבוצה — לא עונים לכלום, רק לפקודות הפתיחה
        {
          const gdM = gdata(remoteJid);
          if (gdM.botMutedUntil && Date.now() < gdM.botMutedUntil) {
            const cmdRaw = (rawText || '').startsWith(prefix) ? rawText.slice(prefix.length).trim() : '';
            if (!/^(פתח-בוט|בוט-פתח|השתק-בוט|כבה-בוט|כבה בוט|הדלק-בוט|הדלק בוט)/i.test(cmdRaw)) return;
          }
        }

        // 🛡️ ניטור מנהלים אוטומטי — רץ לפני כל טיפול אחר (גם לפני קבוצות הסרטונים/שירים, שאחרת היו "מורידים" קישור במקום למחוק אותו).
        // מוחק לפי המתגים שמסומנים בפאנל: קישורים / קללות / ספאם / סטיקרים / מושתקים. הבעלים והמנהלים פטורים.
        {
          const modSender = msg.key.participant || (msg.key.fromMe ? 'me' : remoteJid);
          const gdMod = gdata(remoteJid);
          const modDigits = String(modSender).split('@')[0].split(':')[0];
          const fromBot = msg.key.fromMe || botSentIds.has(msg.key.id) || modDigits === String(sock.user?.id || '').split(':')[0].split('@')[0];
          const hasSticker = !!msg.message?.stickerMessage;
          const T = gdMod.toggles || {};
          const needMod = T.antilink || T.anticurse || T.antispam || T.antiSticker || phishingEnabled(remoteJid) || (gdMod.muted || []).length > 0;
          if (isGroup && needMod && (rawText || hasSticker) && !fromBot) {
            if (isMuted(gdMod, modSender)) { await deleteMsg(sock, remoteJid, msg); return; }
            if (!(rawText || '').startsWith(prefix) && !isOwnerMsg(msg, remoteJid)) {
              let senderIsAdmin = false;
              try { senderIsAdmin = await isSenderAdmin(sock, remoteJid, modSender); } catch { senderIsAdmin = false; }
              if (!senderIsAdmin) {
                const who = `@${modDigits}`;
                // מחיקה + אזהרה; 3 אזהרות = הרחקה (דורש שהבוט יהיה מנהל בקבוצה)
                const punish = async (icon, delText) => {
                  await deleteMsg(sock, remoteJid, msg);
                  const n = addWarn(gdMod, modSender);
                  saveStore();
                  console.log(`🛡️ ${icon} ${remoteJid} ${modDigits}: ${delText} (אזהרה ${n}/3)`);
                  if (n >= 3) {
                    const res = await kickParticipant(sock, remoteJid, modSender);
                    if (res.ok) { clearWarns(gdMod, modSender); saveStore(); }
                    await sock.sendMessage(remoteJid, {
                      text: res.ok
                        ? `${icon} ${delText} + ${who} הורחק לאחר 3 אזהרות. 🦵`
                        : `${icon} ${delText} (אזהרה 3/3) — ההרחקה נכשלה (${(await isBotAdmin(sock, remoteJid)) ? (res.error || 'שגיאה') : 'הבוט חייב להיות מנהל בקבוצה'}). (${who})`,
                      mentions: [modSender],
                    });
                  } else {
                    await sock.sendMessage(remoteJid, { text: `${icon} ${delText} (אזהרה ${n}/3) (${who})`, mentions: [modSender] });
                  }
                };
                if (phishingEnabled(remoteJid) && isSuspiciousLink(rawText)) { await punish('🎣', 'קישור חשוד (פישינג) נמחק.'); return; }
                if (T.antiSticker && hasSticker) { await punish('🧷', 'סטיקר נמחק (סטיקרים אסורים בקבוצה).'); return; }
                if (T.antilink && hasBlockedLink(rawText, gdMod.linkAllow)) { await punish('🔗', 'קישורים חסומים בקבוצה! ההודעה נמחקה.'); return; }
                if (T.anticurse && hasCurse(rawText, gdMod.curseExtra)) { await punish('🤬', 'שפה לא נאותה נמחקה.'); return; }
                if (T.antispam && (msg._spam === 'flood' || msg._spam === 'links')) { await punish('🌊', msg._spam === 'links' ? 'ספאם קישורים נמחק!' : 'הצפת ספאם נמחקה!'); return; }
              }
            }
          }
        }

        // 🎵 קבוצת שירים: כל טקסט חופשי (גם עם !שיר) = חיפוש שיר. בלי AI.
        if (isGroup && isSongGroup(remoteJid) && !msg.key.fromMe && rawText) {
          let _sgText = String(rawText).replace(/[\u200e\u200f\u200b\u200c\u200d\ufeff]/g, '').replace(/@\d+/g, '').trim();
          if (_sgText.startsWith(prefix)) _sgText = _sgText.slice(prefix.length).replace(/^[!]+/, '').trim();
          _sgText = _sgText.replace(/^(שיר|מוזיקה|song|music|נגן)\s*[:\-]?\s+/i, '').trim();
          const _sgPending = movieDlPending.get(movieDlKey(remoteJid, msg.key.participant || remoteJid));
          if (/^\d+$/.test(_sgText)) {
            // בחירת מספר מהרשימה — מטופל בהמשך (רק אם יש רשימה פעילה)
            if (!_sgPending) return;
          } else if (/^(עוד|עוד תוצאות|תן עוד|more|next)$/i.test(_sgText)) {
            // ⏭️ עוד 5 תוצאות לחיפוש האחרון
            const _lm = lastMedia.get(remoteJid);
            if (_lm && _lm.kind === 'song' && Date.now() - _lm.at < 10 * 60 * 1000) {
              await offerSongDownloads(sock, remoteJid, msg.key.participant || remoteJid, _lm.q, (_lm.offset || 0) + 5);
            }
            return;
          } else {
            const gdSg = gdata(remoteJid);
            const _mutedSg = !!(gdSg.botMutedUntil && Date.now() < gdSg.botMutedUntil);
            if (!_mutedSg && _sgText.length >= 2 && !MOVIE_CHAT_NOISE.test(_sgText) && !_sgText.startsWith('@')) {
              await offerSongDownloads(sock, remoteJid, msg.key.participant || remoteJid, _sgText);
            }
            return;
          }
        }

        // 🎬 קבוצת "בוט הורדת סרטונים": כל טקסט חופשי (גם תגובה/תיוג) = חיפוש סרטון.
        // חייב להיות לפני שער "רק עם !/תגובה", אחרת הודעות רגילות נבלעות.
        if (isGroup && isMovieGroup(remoteJid) && !msg.key.fromMe && rawText) {
          let _mvText = String(rawText).replace(/[\u200e\u200f\u200b\u200c\u200d\ufeff]/g, '').replace(/@\d+/g, '').trim();
          // גם עם !, וגם עם מילת פקודה (סרטון/סרט/וידאו/תקציר/הורד...) — הכל נחשב חיפוש סרטון
          if (_mvText.startsWith(prefix)) _mvText = _mvText.slice(prefix.length).replace(/^[!]+/, '').trim();
          _mvText = _mvText.replace(/^(?:הורד-סרטון|הורד-וידאו|הורד סרטון|הורד וידאו|הורד|סרטון|סרטונים|סרט|וידאו|video|תקציר|תקצירים)(?=\s|:|$)\s*[:\-]?\s*/i, '').trim();
          if (_mvText && _mvText.length >= 2 &&
              !/^\d+$/.test(_mvText) && !_mvText.startsWith('@') && !MOVIE_CHAT_NOISE.test(_mvText)) {
            const gdMv = gdata(remoteJid);
            const _mutedMv = !!(gdMv.botMutedUntil && Date.now() < gdMv.botMutedUntil);
            if (!_mutedMv && isFeatureOn(gdMv, 'video')) {
              const mvSender = msg.key.participant || remoteJid;
              await offerMovieDownloads(sock, remoteJid, mvSender, _mvText);
            }
            return;
          }
        }

        // בקבוצה: להגיב רק עם קידומת / תיוג / תשובה (reply) להודעת הבוט / תמונה עם כיתוב / בקשת סטיקר
        let text = rawText;
        // --- 🛡️ שומר חכם (AI): קישורים, ברקודים, קללות וכללי הבעלים ---
        {
          const _sgSender = msg.key.participant || (msg.key.fromMe ? 'me' : remoteJid);
          let _sgAdmin = isOwnerMsg(msg, remoteJid);
          if (!_sgAdmin) { try { _sgAdmin = await isSenderAdmin(sock, remoteJid, _sgSender); } catch { _sgAdmin = false; } }
          const _sgText = rawText.startsWith(prefix) ? rawText.slice(prefix.length).replace(/^[!]+/, '').trim() : rawText;
          if (await guardCommands({ sock, msg, jid: remoteJid, text: _sgText, prefix, isAdmin: _sgAdmin }).catch(() => false)) return;
          const _sgRemoved = await smartGuard({ sock, msg, jid: remoteJid, text: rawText, isGroup: !!isGroup, isAdmin: _sgAdmin })
            .catch((e) => (console.warn('smartguard:', String(e?.message || e).slice(0, 100)), false));
          if (_sgRemoved) return;
        }
        let usedPrefix = false;
        let assistantAddressed = false;
        if (text.startsWith(prefix)) {
          usedPrefix = true;
          text = text.slice(prefix.length).replace(/^[!]+/, '').trim();
          console.log(`▶️ פקודה ב-${remoteJid}: ${prefix}${text.slice(0, 40)} (fromMe=${!!msg.key.fromMe})`);
        } else if (isGroup && isChatGroup(remoteJid) && !msg.key.fromMe) {
          // 💬 קבוצת צ'אט חופשי: עונה לכל הודעה עם טקסט אמיתי (לא רק אימוג'י/מספרים)
          if (!/\p{L}/u.test(text) || text.length < 2) return;
        } else if (isGroup && isAssistantGroup(remoteJid) && !msg.key.fromMe && !mentioned && !hasImage && !isReplyToBot(msg)) {
          // 🧠 קבוצת עוזר AI: הורדות אוטומטיות; בשאר — רק כשפונים אליו (שם / המשך שיחה), בלי !
          const gate = await assistantGate({
            jid: remoteJid,
            sender: msg.key.participant || remoteJid,
            text,
            getThread: getThreadContext,
          });
          if (!gate) return;
          console.log(`🧠 עוזר (${gate.auto}) ב-${remoteJid}: "${gate.text.slice(0, 50)}"`);
          text = gate.text;
          assistantAddressed = true;
          if (gate.auto === 'download') ack(sock, msg, '👀');
        } else if (isGroup && !mentioned && !hasImage && !isReplyToBot(msg)) {
          // חריג: הבעלים מהחשבון עצמו כותב "אמור ..." בקבוצת הניסוי — עובר גם בלי !
          if (msg.key.fromMe && remoteJid === TEST_GROUP_JID && /^אמור[\s-]+/i.test(text)) {
            console.log(`📣 אמור עצמי בקבוצת הניסוי (בלי קידומת)`);
          } else if (!parseSunoRequest(text.replace(/[\u200e\u200f\u200b\u200c\u200d\ufeff]/g, '').trim())) {
            return; // לא להספים קבוצות — המשך שיחה רק בתשובה להודעת הבוט
          }
        }
        // תיוג/reply בקבוצת עוזר = פנייה: ממשיכים לדבר איתו כמה דקות בלי תיוג חוזר
        if (isGroup && isAssistantGroup(remoteJid) && (mentioned || isReplyToBot(msg))) {
          markEngaged(remoteJid, msg.key.participant || remoteJid);
          assistantAddressed = true;
        }
        // 🚦 הגבלת קצב לכל משתמש בקבוצת עוזר (הבעלים פטור)
        if (assistantAddressed && !isOwnerMsg(msg, remoteJid)) {
          const rc = rateCheck(remoteJid, msg.key.participant || remoteJid);
          if (!rc.ok) {
            if (rc.warn) await sock.sendMessage(remoteJid, { text: '⏳ רגע, יותר מדי בקשות בבת אחת — תנו לי דקה ואחזור אליכם 🙏' });
            return;
          }
        }
        // הסר תיוג @בוט / קריאת שם מהטקסט אם יש + תווים בלתי-נראים (וואטסאפ מוסיפה סימני כיווניות)
        text = text.replace(/@\d+/g, '').replace(/מולטי[\s-]?בוט/gi, '').replace(/[\u200e\u200f\u200b\u200c\u200d\ufeff]/g, '').replace(/[\u05be\u2013\u2014]/g, '-').trim();
        // בקבוצת עוזר: "בוט תכין לי טבלה..." — מסירים את השם כדי שלא ייתפס כ"בוט <שאלה>" (צ'אט ישיר בלי ניתוב)
        if (isGroup && isAssistantGroup(remoteJid)) {
          const _sn = stripBotName(text);
          if (_sn) text = _sn;
          // 🙋 תפריט ידידותי (בלי !)
          if (!usedPrefix && /^(?:עזרה|תפריט|מה (?:אתה )?(?:יודע|יכול)(?: לעשות)?|מה אפשר(?: לעשות)?(?: איתך| פה)?|איך (?:משתמשים|זה עובד))\s*\??$/.test(text)) {
            await sock.sendMessage(remoteJid, { text: assistantMenu() });
            return;
          }
          // 📷 קריאת תמונה: "מה כתוב פה?" / "תחלץ את הסכום" / "תהפוך לטבלה" (תמונה עם כיתוב או reply לתמונה)
          const _qImg = !!quoted?.imageMessage;
          const IMG_ASK = /(?:מה כתוב|תקרא|תקראי|תעתיק|תעתיקי|תחלץ|תחלצי|הטקסט|הסכום|כמה (?:עולה|שולם|שילמנו)|תהפוך|תהפכי|לטבלה|בטבלה|מה (?:יש|רואים|זה) (?:בתמונה|פה|כאן)|תאר)/;
          if ((hasImage || _qImg) && IMG_ASK.test(text) && (assistantAddressed || mentioned || callsBot(rawText))) {
            ack(sock, msg, '⏳');
            try {
              const ctxQ = msg.message?.extendedTextMessage?.contextInfo;
              const src = hasImage ? msg : { key: { remoteJid, fromMe: false, id: ctxQ?.stanzaId, participant: ctxQ?.participant }, message: quoted };
              const buf = await downloadMediaRetry(src, 'assistant-img');
              const wantsTable = /טבלה/.test(text);
              const ocr = await describeImage(buf, wantsTable
                ? 'העתק במדויק את כל הטקסט והנתונים שבתמונה, שורה אחרי שורה'
                : `${text}. אם יש טקסט בתמונה — העתק אותו במדויק.`);
              if (wantsTable) await sendTableReply(sock, remoteJid, text, `תוכן התמונה:\n${ocr}`);
              else await sock.sendMessage(remoteJid, { text: `👁️ ${ocr}` });
              ack(sock, msg, '✅');
            } catch (e) {
              console.warn('img read fail:', String(e?.message || '').slice(0, 100));
              await sock.sendMessage(remoteJid, { text: '😕 לא הצלחתי לקרוא את התמונה. נסו תמונה חדה יותר.' });
            }
            return;
          }
        }
        // 🎯 קבוצת שירים/סרטונים: רק מספר בחירה / "עוד" / פקודת שיר/סרט. כל השאר — שקט (בלי AI ובלי פקודות אחרות)
        if (isGroup && isRestrictedGroup(remoteJid) && !/^(\d+|עוד|עוד תוצאות|more|next|(?:שיר|מוזיקה|song|music|נגן|סרט|הורד-סרטון|הורד-וידאו|הורד סרטון|הורד וידאו|download-video|וידאו|סרטון|video)(?=\s|:|$)|https?:\/\/\S+)/i.test(text)) {
          return;
        }
        // SKIPAI-MARKER
        // 📇 מדריך Me באמצע (ממתין למספר/קוד) — עוקף learned ו-AI, ישר לטיפול
        let skipAI = false;
        if (!isGroup) {
          const _mp = mePending.get(remoteJid);
          if (_mp && Date.now() - _mp.at < 15 * 60 * 1000) {
            const _t = text.trim();
            if (/^\d{4,8}$/.test(_t) && (_mp.stage === 'code' || (_mp.stage === 'phone' && resolveOwnPhone(remoteJid)))) skipAI = true;
            if (_mp.stage === 'phone' && (/^\+?[\d\s\-()]{9,16}$/.test(_t) || (isReplyToBot(msg) && /\d{7,}/.test(_t)))) skipAI = true;
          }
        }
        // --- 🤖 תשובה אנושית לשאלת Instinct — מעבירים אליו ומחכים לתמונה ---
        if (activeJob && activeJob.chatJid === remoteJid && activeJob.waitingHuman &&
            !msg.key.fromMe && !usedPrefix && !mentioned && text && text.length < 500 &&
            !hasImage && !hasAudio) {
          activeJob.waitingHuman = false;
          try { clearTimeout(instinctQTimer); instinctQTimer = null; } catch {}
          try {
            await sock.sendMessage(activeJob.sendJid || instinctSendJid || config.INSTINCT_JID, { text: text.slice(0, 500) });
            await sock.sendMessage(remoteJid, { text: `🤖 הועבר ל-Instinct, מחכה לתוצאה... ⏳` });
            console.log(`🤖 human reply relayed`);
          } catch (e) {
            console.warn('human relay fail:', (e && e.message || '').slice(0, 100));
          }
          return;
        }

        // --- ⏭️ "עוד" — המשך פקודת מדיה אחרונה באותו צ'אט (וידאו/שיר: תוצאות נוספות, תמונה: חדשה) ---
        let moreMode = false;
        {
          if (/^(עוד|תן עוד|תני עוד|עוד כאלה|עוד תוצאות|המשך|תמשיך|next|more)$/i.test(text)) {
            const lm = lastMedia.get(remoteJid);
            if (lm && Date.now() - lm.at < 10 * 60 * 1000) {
              if (lm.kind === 'image') {
                text = `תמונה ${lm.q}`;
                console.log(`⏭️ המשך תמונה ב-${remoteJid}`);
              } else if (lm.kind === 'shop') {
                moreMode = true;
                text = `קנה ${lm.q}`;
                console.log(`⏭️ עוד מוצרים ב-${remoteJid}`);
              } else {
                moreMode = true;
                text = `${lm.kind === 'song' ? 'שיר' : 'וידאו'} ${lm.q}`;
                console.log(`⏭️ עוד תוצאות (${lm.kind}) ב-${remoteJid}`);
              }
            }
          }
        }

        // --- 🎨 בקשת המשך לתמונה קודמת: לא מפרשים מחדש בתור בקשה חדשה ---
        let imgEditFollow = false;
        {
          const lm = lastMedia.get(remoteJid);
          const hasExplicitEditMedia = hasImage || !!msg.message?.stickerMessage || !!quoted?.imageMessage || !!quoted?.stickerMessage;
          const recentImg = lm?.kind === 'image' && lm.buffer && Date.now() - (lm.at || 0) < 30 * 60000;
          const editReq = hasExplicitEditMedia
            ? looksLikeImageEdit(text)
            : (recentImg ? looksLikeImageFollowUp(text) : false);
          if (editReq && !looksLikeNewImage(text)) {
            imgEditFollow = true;
            console.log(`🎨 בקשת עריכה לתמונה: "${text.slice(0, 60)}"`);
          }
        }

        // --- 🧠 זיהוי פקודות בשפה טבעית (לא מנהלים): "צור לי תמונה" → "תמונה ..." ---
        {
          const norm = imgEditFollow ? text : normalizeNaturalCommand(text);
          if (norm !== text) {
            console.log(`🧠 NL: "${text.slice(0, 40)}" → "${norm.slice(0, 40)}"`);
            text = norm;
          }
        }

        // --- 🧠 תשובה מאומנת קודמת (לפני AI — זול ומדויק; לא חוטף פקודות מפורשות) ---
        {
          const fw0 = (text.split(/\s+/)[0] || '').toLowerCase().replace(/^[:\-]+|[:\-]+$/g, '');
          if (!KNOWN_FIRST.has(fw0) && !skipAI && !imgEditFollow) {
            const learned = matchLearned(text);
            if (learned) {
              pushHistory(remoteJid, 'user', text, msg.pushName || '');
              pushHistory(remoteJid, 'assistant', learned);
              await sock.sendMessage(remoteJid, { text: learned });
              return;
            }
          }
        }

        // --- 🖼️ שאלה על תמונה בלי תמונה מצורפת — לא מנחשים! מבקשים את התמונה ---
        {
          const fw0q = (text.split(/\s+/)[0] || '').toLowerCase().replace(/^[:\-]+|[:\-]+$/g, '');
          const hasQuotedImg = !!(quoted && quoted.imageMessage);
          const asksAboutImage = /מה (יש|רואים|זה|זאת|מופיע) בתמונה|תאר(י|ו)?( לי)?( את)? ?התמונה|מה אתה רואה|איזו תמונה|what('| i)s in (the|this) (image|picture|photo)|describe (the|this) (image|picture|photo)/i.test(text);
          if (asksAboutImage && !hasImage && !hasQuotedImg && !KNOWN_FIRST.has(fw0q)) {
            // יש תמונה אחרונה שהבוט יצר/ערך בצ'אט? משתמשים בה במקום לבקש תמונה חדשה.
            const lm = lastMedia.get(remoteJid);
            if (lm?.kind === 'image' && lm.buffer && Date.now() - (lm.at || 0) < 30 * 60000) {
              try {
                await sendTyping(sock, remoteJid, 1200);
                const ans = await describeImage(lm.buffer, text);
                const reply = `👁️ ${ans}`;
                pushHistory(remoteJid, 'user', text, msg.pushName || '');
                pushHistory(remoteJid, 'assistant', reply);
                await sock.sendMessage(remoteJid, { text: reply });
                return;
              } catch {}
            }
            pushHistory(remoteJid, 'user', text, msg.pushName || '');
            const reply = '📷 כדי שאראה את התמונה — שלח/י אותה עם השאלה בכיתוב, או הגב (Reply) עליה עם השאלה 🙂';
            pushHistory(remoteJid, 'assistant', reply);
            await sock.sendMessage(remoteJid, { text: reply });
            return;
          }
        }

        // --- 🧠 הבנה מלאה: פקודה מפורשת → מהיר; אחרת AI עם הקשר (ניתוב או תשובה ישירה) ---
        let aiIntent = '';
        {
          const _sndU = msg.key.participant || (msg.key.fromMe ? 'me' : remoteJid);
          if (!skipAI && !(await checkFreeQuota(sock, remoteJid, _sndU, msg.key.fromMe, isGroup))) return;
          const hist = [...(chatHistory.get(remoteJid) || [])].slice(-12)
            .map((h) => `${h.role === 'user' ? (h.sender || msg.pushName || 'משתמש') : 'בוט'}: ${h.content}`.slice(0, 220));
          if (!hist.length) {
            try {
              hist.push(...recentChat(remoteJid, 12).filter((l) => l.text).map((l) => `${l.name || ''}: ${l.text}`.slice(0, 220)));
            } catch {}
          }
          const _fwU = (text.split(/\s+/)[0] || '').toLowerCase().replace(/^[:\-]+|[:\-]+$/g, '');
          const under = (skipAI || imgEditFollow)
            ? { type: 'cmd', text }
            : await aiUnderstand(text, {
              history: hist,
              sender: msg.pushName || '',
              quoted: quotedText,
              thread: KNOWN_FIRST.has(_fwU) ? '' : getThreadContext(),
            });
          if (under.type === 'chat') aiIntent = under.intent || '';
          if (under.type === 'answer' && under.text) {
            pushHistory(remoteJid, 'user', text, msg.pushName || '');
            pushHistory(remoteJid, 'assistant', under.text);
            await sock.sendMessage(remoteJid, { text: under.text });
            return;
          }
          if (under.text !== text) text = under.text;
        }

        // --- 🧩 שער פיצ'רים לקבוצה (וי בפאנל) — מטא/ניהול תמיד פתוח ---
        if (isGroup && !msg.key.fromMe) {
          const fw = (text.split(/\s+/)[0] || '').toLowerCase().replace(/^[:\-]+|[:\-]+$/g, '');
          if (!META_ALWAYS.has(fw)) {
            const feat = WORD2FEAT[fw];
            const need = imgEditFollow ? 'image' : (feat || (KNOWN_FIRST.has(fw) ? null : 'chat'));
            if (need && !isFeatureOn(gdata(remoteJid), need)) {
              const ck = `feat:${remoteJid}:${need}`;
              const last = proPromoAt.get(ck) || 0;
              if (Date.now() - last > 60000) {
                proPromoAt.set(ck, Date.now());
                await sock.sendMessage(remoteJid, { text: `🔇 הפיצ׳ר ${featLabel(need)} כבוי בקבוצה זו.` });
              }
              return;
            }
          }
        }

        // --- 😀 תגובת אימוג'י לכל הודעה — מבוסס הקשר, תמיד מגיב ---
        {
          try {
            const MGMT_R = config.MGMT_GROUP || '';
            const isPrivate = !isGroup;
            if (!msg.key.fromMe && remoteJid !== MGMT_R &&
                (isPrivate || (isGroup && isGroupAllowed(remoteJid, true))) &&
                !usedPrefix && !mentioned && text.length > 2 && text.length < 300 &&
                Date.now() - (reactAt.get(remoteJid) || 0) > 120000) {
              const R = (a) => a[Math.floor(Math.random() * a.length)];
              // Fallback עשיר מבוסס-מילות-מפתח — מכסה כמעט כל הקשר
              const fallbackReact = () => {
                const t = text.toLowerCase();
                if (/שלום|היי|הי |בוקר טוב|ערב טוב|לילה טוב|מה נשמע|מה קורה|הייוש|wassup|hello|hi\b|hey\b/i.test(t)) return R(['👋', '🙌', '😊']);
                if (/חח|😂|🤣|מצחיק|בדיחה|צחוק|קורע|lol|haha|😁/i.test(t)) return R(['😂', '🤣', '😆']);
                if (/תודה|תודות|מעריך|תנקיו|thanks|thank you/i.test(t)) return R(['❤️', '🙏', '🥰']);
                if (/מזל טוב|מזלט|ברכות|בהצלחה|יום הולדת|congratulations|congrats/i.test(t)) return R(['🎉', '🥳', '🎂', '🎊']);
                if (/עצוב|באסה|משתתף|ניחומים|😢|😭|כואב|עזרה|חבל|חסר|לבד/i.test(t)) return R(['🫂', '❤️', '💙', '😢']);
                if (/אהבה|אוהב|אוהבת|love|❤️|💕|💗|חמוד|יקר/i.test(t)) return R(['❤️', '🥰', '💕', '😍']);
                if (/כועס|מעצבן|עצבים|שונא|מגעיל|😡|🤬/i.test(t)) return R(['😮', '😬', '🫠']);
                if (/וואו|מדהים|מטורף|מדהין|אחלה|כבוד|wow|amazing|awesome|🔥/i.test(t)) return R(['🔥', '🤩', '😱', '💯']);
                if (/שיר|מוזיקה|נגינה|music|song|🎵|🎶/i.test(t)) return R(['🎵', '🎶', '🎸']);
                if (/אוכל|מתכון|טעים|אכלנו|pizza|food|🍕|🍔|🍜/i.test(t)) return R(['😋', '🤤', '🍕']);
                if (/ספורט|כדורגל|כדורסל|tennis|football|soccer|⚽|🏀|🏆/i.test(t)) return R(['⚽', '🏆', '💪', '🎯']);
                if (/שינה|עייף|לילה|ישן|ישנה|לישון|night|sleep|😴/i.test(t)) return R(['😴', '🌙', '💤']);
                if (/בוקר|קפה|morning|☀️/i.test(t)) return R(['🌅', '☀️', '☕']);
                if (/כסף|עסקה|מחיר|רווח|money|💰|💸|💵/i.test(t)) return R(['💰', '🤑', '💸']);
                if (/נסיעה|טיול|חופשה|trip|travel|✈️|🏖️/i.test(t)) return R(['✈️', '🌍', '🏖️']);
                if (/כן|בטח|נכון|ודאי|yes|sure|agree|מסכים/i.test(t)) return R(['✅', '👍', '💪']);
                if (/לא|אסור|שגוי|no\b|nope|wrong/i.test(t)) return R(['❌', '🙅', '😅']);
                if (/שאלה|שאל|שאלי|למה|מה|מי|איך|why|what|how|who|when/i.test(t)) return R(['🤔', '💭', '🧐']);
                if (/תמונה|צילום|סלפי|photo|image|📸|🖼️/i.test(t)) return R(['📸', '🖼️', '🤳']);
                if (/סרט|סרטון|video|סדרה|🎬|📺/i.test(t)) return R(['🎬', '🍿', '📺']);
                if (/ילד|תינוק|baby|👶|🍼/i.test(t)) return R(['👶', '🥰', '💕']);
                if (/חתול|כלב|cat|dog|🐱|🐶/i.test(t)) return R(['🐱', '🐶', '🐾']);
                if (/גשם|קר|חם|שמש|שלג|weather|rain|snow|☁️|🌧️|❄️/i.test(t)) return R(['🌦️', '⛅', '🌡️']);
                if (/עבודה|משרד|job|work|boss|💼|👔/i.test(t)) return R(['💼', '👔', '📊']);
                if (/לימודים|בית ספר|אוניברסיטה|school|study|📚|✏️/i.test(t)) return R(['📚', '✏️', '🎓']);
                if (/חופש|שישי|שבת|weekend|friday|🎊/i.test(t)) return R(['🎉', '🥂', '🙌']);
                if (/בריאות|חולה|כאב|רופא|health|sick|💊|🏥/i.test(t)) return R(['🙏', '💊', '❤️']);
                if (/מתנה|יום הולדת|gift|present|🎁/i.test(t)) return R(['🎁', '🎂', '🥳']);
                if (/🔥|fire|לוהט/i.test(t)) return '🔥';
                // ברירת מחדל כללית
                return R(['👍', '🔥', '❤️', '😊', '💯', '👏', '🙌', '✨']);
              };
              let em = '';
              try {
                const q = `בחר אימוג'י אחד בלבד שמגיב הכי טוב להודעה הבאה. התחשב בהקשר, ברגש ובתוכן. החזר JSON בלבד: {"emoji":"🔥"}. השתמש באימוג'ים מגוונים ומתאימים. הודעה: "${text.slice(0, 200)}"`;
                const ans = await Promise.race([
                  chatAI(q, []).then((r) => (r && r.text) || '').catch(() => ''),
                  new Promise((res) => setTimeout(() => res(''), 6000)),
                ]);
                const m = String(ans || '').match(/\{[\s\S]*?\}/);
                if (m) {
                  const j = JSON.parse(m[0]);
                  if (j && typeof j.emoji === 'string') {
                    const e = j.emoji.trim();
                    if (e && !/\s/.test(e) && [...e].length <= 4) em = e;
                  }
                }
              } catch {}
              if (!em) em = fallbackReact();
              if (em) {
                reactAt.set(remoteJid, Date.now());
                sock.sendMessage(remoteJid, { react: { text: em, key: msg.key } }).catch(() => {});
                console.log(`😀 תגובה ${em} ל-${msg.key.id} ב-${remoteJid}`);
              }
            }
          } catch {}
        }

        // --- 👑 ניהול-על — רק בקבוצת הניהול (פרסם/סטיקר-יומי/תוכן/קישור/אמן) ---
        {
          const isMgmt = remoteJid === (config.MGMT_GROUP || '');
          const mgmtOnly = async () => {
            if (isMgmt) return true;
            await sock.sendMessage(remoteJid, { text: `👑 פקודת ניהול — רק בקבוצת הניהול.` });
            return false;
          };
          // 📣 פרסם
          {
            const m = text.match(/^(פרסם|פרסום|broadcast)\s*[:\-]?\s*([\s\S]+)?$/is);
            if (m) {
              if (!(await mgmtOnly())) return;
              const body = (m[2] || '').trim();
              let media = null;
              try {
                const qm = quoted || null;
                const qsrc = qm?.imageMessage ? { message: qm, kind: 'image' } : null;
                if (qsrc) media = await downloadMediaRetry({ key: { remoteJid, id: 'x', fromMe: false }, message: qm }, 'publish');
              } catch {}
              const targets = (config.ALLOWED_GROUPS || []).filter((j) => j !== remoteJid);
              if (!body && !media) {
                await sock.sendMessage(remoteJid, { text: `📣 *פרסום לכל הקבוצות:*\n${prefix}פרסם <טקסט> (אפשר בתגובה לתמונה)\n\nישלח ל-${targets.length} קבוצות.` });
                return;
              }
              let n = 0;
              for (const jid of targets) {
                try {
                  if (media) await sock.sendMessage(jid, { image: media, caption: body.slice(0, 1000) });
                  else await sock.sendMessage(jid, { text: body.slice(0, 2000) });
                  n++;
                } catch {}
                await new Promise((r) => setTimeout(r, 1200));
              }
              await sock.sendMessage(remoteJid, { text: `📣 פורסם ל-*${n}/${targets.length}* קבוצות.` });
              return;
            }
          }
          // 📣 פרסומות אוטומטיות (מהפאנל) — שליחה/הפעלה/כיבוי
          {
            const m = text.match(/^(פרסומת|ads)\s*[:\-]?\s*([\s\S]*)$/is);
            if (m) {
              if (!(await mgmtOnly())) return;
              const arg = (m[2] || '').trim().toLowerCase();
              if (!arg) {
                const s = adsStatus();
                const last = s.lastPostAt ? new Date(s.lastPostAt).toLocaleString('he-IL') : 'אף פעם';
                await sock.sendMessage(remoteJid, {
                  text: `📣 *פרסומות אוטומטיות*\n` +
                    `מצב: ${s.enabled ? 'פעיל ✅' : 'כבוי ⛔'}\n` +
                    `קבוצות מסומנות: ${s.targetCount}\n` +
                    `נשלח היום: ${s.todayCount}/${s.maxPerDay}\n` +
                    `מרווח: ${s.intervalMinutes} דק׳ · שעות: ${s.activeHours[0]}:00-${s.activeHours[1]}:00\n` +
                    `שליחה אחרונה: ${last}\n\n` +
                    `• ${prefix}פרסומת שלח — שלח עכשיו\n` +
                    `• ${prefix}פרסומת הפעל / ${prefix}פרסומת כבה\n` +
                    `• קבוצות וקטגוריות — בפאנל הניהול`,
                });
                return;
              }
              if (/^(שלח|עכשיו|send)$/i.test(arg)) {
                const r = await sendAdNow(sock, { force: false });
                await sock.sendMessage(remoteJid, {
                  text: r.ok ? `📣 נשלח ל-*${r.sent}/${r.total}* קבוצות.` : `⚠️ ${r.error}`,
                });
                return;
              }
              if (/^(הפעל|on)$/i.test(arg)) {
                saveAdsConfig({ enabled: true });
                await sock.sendMessage(remoteJid, { text: `📣 פרסומות אוטומטיות *הופעלו*.` });
                return;
              }
              if (/^(כבה|off)$/i.test(arg)) {
                saveAdsConfig({ enabled: false });
                await sock.sendMessage(remoteJid, { text: `📣 פרסומות אוטומטיות *כובו*.` });
                return;
              }
              await sock.sendMessage(remoteJid, { text: `📣 שימוש: ${prefix}פרסומת [שלח|הפעל|כבה]` });
              return;
            }
          }
          // 🛒 דילים אוטומטיים מאלי אקספרס — שליחה/בחירת קבוצות/הגדרות
          {
            if (/^(דילים|דיל|deals)(?=\s|$)/i.test(text)) {
              const control = remoteJid === (config.DEALS_CONTROL_GROUP || '') || remoteJid === (config.MGMT_GROUP || '');
              if (!control) return; // פקודות דילים רק בקבוצת השליטה — לא מספים קבוצות אחרות
              let allowed = isOwnerMsg(msg, remoteJid);
              if (!allowed) {
                const sender = msg.key.participant || remoteJid;
                try { allowed = await isSenderAdmin(sock, remoteJid, sender); } catch { allowed = false; }
              }
              if (!allowed) {
                await sock.sendMessage(remoteJid, { text: '👑 פקודת דילים — רק למנהלי הקבוצה.' }).catch(() => {});
                return;
              }
              await handleDealsCommand({ sock, remoteJid, text, prefix, msg });
              return;
            }
          }
          // ⭐ סטיקר יומי (מאגר + שליחה יומית 8:05)
          {
            const m = text.match(/^(סטיקר-יומי|סטיקריומי)\s*[:\-]?\s*([\s\S]+)?$/is);
            if (m) {
              if (!(await mgmtOnly())) return;
              const arg = (m[2] || '').trim();
              const dir = new URL('./stickers-daily/', import.meta.url);
              try { fs.mkdirSync(dir, { recursive: true }); } catch {}
              const files = (() => { try { return fs.readdirSync(dir).filter((f) => f.endsWith('.webp')).sort(); } catch { return []; } })();
              const qm = quoted || null;
              const hasMedia = !!(msg.message?.imageMessage || msg.message?.stickerMessage || qm?.imageMessage || qm?.stickerMessage);
              if (/^הוסף/.test(arg) && hasMedia) {
                try {
                  const src = msg.message?.imageMessage || msg.message?.stickerMessage ? msg : {
                    key: { remoteJid, id: msg.message?.extendedTextMessage?.contextInfo?.stanzaId, fromMe: false, participant: msg.message?.extendedTextMessage?.contextInfo?.participant },
                    message: qm,
                  };
                  const buf = await downloadMediaRetry(src, 'daily-sticker');
                  const sticker = await toStickerBuffer(buf);
                  const fp = new URL(`./stickers-daily/${Date.now()}.webp`, import.meta.url);
                  fs.writeFileSync(fp, sticker);
                  await sock.sendMessage(remoteJid, { text: `⭐ נוסף לסטיקר היומי! (סה"כ ${files.length + 1})` });
                } catch (e) {
                  await sock.sendMessage(remoteJid, { text: `😢 ההוספה נכשלה (${(e.message || '').slice(0, 80)}).` });
                }
                return;
              }
              if (/^נקה|נקי/.test(arg)) {
                for (const f of files) { try { fs.unlinkSync(new URL(`./stickers-daily/${f}`, import.meta.url)); } catch {} }
                await sock.sendMessage(remoteJid, { text: `⭐ המאגר נוקה.` });
                return;
              }
              if (/^מחק/.test(arg)) {
                const n = parseInt((arg.match(/(\d+)/) || [])[1] || '', 10);
                if (n >= 1 && n <= files.length) {
                  try { fs.unlinkSync(new URL(`./stickers-daily/${files[n - 1]}`, import.meta.url)); } catch {}
                  await sock.sendMessage(remoteJid, { text: `⭐ נמחק #${n}.` });
                } else {
                  await sock.sendMessage(remoteJid, { text: `⭐ כתוב מספר 1-${files.length}.` });
                }
                return;
              }
              if (/^(בדיקה|שלח|עכשיו)/.test(arg)) {
                if (!files.length) {
                  await sock.sendMessage(remoteJid, { text: `⭐ המאגר ריק. הגב לסטיקר עם ${prefix}סטיקר-יומי הוסף` });
                  return;
                }
                const pick = files[Math.floor(Math.random() * files.length)];
                const buf = fs.readFileSync(new URL(`./stickers-daily/${pick}`, import.meta.url));
                await sock.sendMessage(remoteJid, { sticker: buf });
                return;
              }
              await sock.sendMessage(remoteJid, { text:
                `⭐ *סטיקר יומי (${files.length} במאגר, נשלח כל בוקר 8:05):*\n` +
                `• הגב לסטיקר/תמונה: ${prefix}סטיקר-יומי הוסף\n` +
                `• ${prefix}סטיקר-יומי בדיקה | רשימה | מחק <n> | נקה` +
                (files.length ? `\n\n1. ${files.slice(0, 10).join('\n2. ').replace(/^/m, '')}` : '') });
              return;
            }
          }
          // 📚 תוכן (סוגי תכנים מותאמים)
          {
            let m = text.match(/^(תוכן-הוסף|הוסף-תוכן)\s+(\S+)\s+([\s\S]+)$/is);
            if (m) {
              if (!(await mgmtOnly())) return;
              const n = addContent(m[2].trim().slice(0, 20), m[3].trim());
              await sock.sendMessage(remoteJid, { text: `📚 נוסף ל"${m[2].trim()}"! (סה"כ ${n})` });
              return;
            }
          }
          {
            const m = text.match(/^(תוכן-מחק|מחק-תוכן)\s+(\S+)\s+(\d+)$/is);
            if (m) {
              if (!(await mgmtOnly())) return;
              const ok = delContent(m[2].trim(), parseInt(m[3], 10));
              await sock.sendMessage(remoteJid, { text: ok ? `📚 נמחק.` : `📚 לא נמצא. בדוק מספר עם ${prefix}תוכן-רשימה ${m[2].trim()}` });
              return;
            }
          }
          {
            const m = text.match(/^(תוכן-רשימה|רשימת-תוכן)(?:\s+(\S+))?$/is);
            if (m) {
              if (!(await mgmtOnly())) return;
              if (m[2]) {
                const arr = listContent(m[2].trim());
                await sock.sendMessage(remoteJid, { text: arr.length ? `📚 *${m[2].trim()} (${arr.length}):*\n` + arr.slice(-10).map((t, i) => `${arr.length - Math.min(10, arr.length) + i + 1}. ${t.slice(0, 120)}`).join('\n') : `📚 ריק. הוסף: ${prefix}תוכן-הוסף ${m[2].trim()} <טקסט>` });
              } else {
                const lib = listContent();
                const keys = Object.keys(lib);
                await sock.sendMessage(remoteJid, { text: keys.length ? `📚 *סוגים:* ${keys.map((k) => `${k} (${lib[k].length})`).join(' · ')}` : `📚 אין תוכן. הוסף: ${prefix}תוכן-הוסף בדיחה <טקסט>` });
              }
              return;
            }
          }
          {
            const m = text.match(/^(תוכן)(?:\s+(\S+))?$/is);
            if (m) {
              const kind = (m[2] || '').trim() || 'בדיחה';
              const pick = pickContent(kind);
              if (!pick) {
                await sock.sendMessage(remoteJid, { text: `📚 אין תוכן מסוג "${kind}".` + (isMgmt ? ` הוסף: ${prefix}תוכן-הוסף ${kind} <טקסט>` : '') });
              } else {
                await sock.sendMessage(remoteJid, { text: pick });
              }
              return;
            }
          }
          // 🔗 קישור הבוט (עדכון שורת הסיום)
          {
            const m = text.match(/^(קישור-בוט|קישור בוט|לינק-בוט)\s*[:\-]?\s*([\s\S]+)?$/is);
            if (m) {
              const arg = (m[2] || '').trim();
              if (!arg) {
                await sock.sendMessage(remoteJid, { text: `🔗 הקישור הנוכחי:\n${config.MAIN_GROUP_URL || '(ריק)'}\n\nעדכון (ניהול): ${prefix}קישור-בוט https://...` });
                return;
              }
              if (!(await mgmtOnly())) return;
              if (!/^https?:\/\//i.test(arg)) {
                await sock.sendMessage(remoteJid, { text: `🔗 כתובת לא תקינה (חייבת להתחיל ב-https://).` });
                return;
              }
              config.MAIN_GROUP_URL = arg.slice(0, 300);
              try {
                const envP = new URL('./.env', import.meta.url);
                let env = fs.readFileSync(envP, 'utf-8');
                if (/^MAIN_GROUP_URL=.*$/m.test(env)) env = env.replace(/^MAIN_GROUP_URL=.*$/m, `MAIN_GROUP_URL=${config.MAIN_GROUP_URL}`);
                else env += `\nMAIN_GROUP_URL=${config.MAIN_GROUP_URL}\n`;
                fs.writeFileSync(envP, env);
              } catch {}
              await sock.sendMessage(remoteJid, { text: `🔗 הקישור עודכן! ✅\n${config.MAIN_GROUP_URL}` });
              return;
            }
          }
          // 🧠 אמן (לימוד תשובות)
          {
            const m = text.match(/^(אמן|למד)(?=\s|:|$)\s*[:\-]?\s*([\s\S]+)?$/is);
            if (m) {
              if (!(await mgmtOnly())) return;
              const rest = (m[2] || '').trim();
              const parts = rest.split('|').map((s) => s.trim());
              if (parts.length < 2 || !parts[0] || !parts[1]) {
                await sock.sendMessage(remoteJid, { text: `🧠 *אימון הבוט:*\n${prefix}אמן <שאלה> | <תשובה>\n\nדוגמה: ${prefix}אמן מה שעות פעילות | אנחנו פעילים 8-20\n\n${prefix}אימונים — רשימה | ${prefix}שכח <n> — מחיקה` });
                return;
              }
              const n = learnPair(parts[0], parts.slice(1).join('|'));
              await sock.sendMessage(remoteJid, { text: `🧠 נלמד! (${n} תשובות במאגר)` });
              return;
            }
          }
          {
            if (/^(אימונים|רשימת-אימונים)$/i.test(text)) {
              if (!(await mgmtOnly())) return;
              const arr = listLearned();
              await sock.sendMessage(remoteJid, { text: arr.length ? `🧠 *נלמדו (${arr.length}):*\n` + arr.slice(-15).map((L, i) => `${arr.length - Math.min(15, arr.length) + i + 1}. Q: ${L.q.slice(0, 60)}\n   A: ${L.a.slice(0, 60)}`).join('\n') : `🧠 המאגר ריק.` });
              return;
            }
          }
          {
            const m = text.match(/^(שכח|מחק-אימון)\s+(\d+)$/is);
            if (m) {
              if (!(await mgmtOnly())) return;
              const ok = forgetLearned(parseInt(m[2], 10));
              await sock.sendMessage(remoteJid, { text: ok ? `🧠 נשכח #${m[2]}.` : `🧠 לא נמצא #${m[2]}.` });
              return;
            }
          }
        }

        // --- 👑👑 ניהול מרחוק — שליטה בכל קבוצה מקבוצת הניהול ---
        {
          const MGMT = config.MGMT_GROUP || '';
          const isMgmt = MGMT && remoteJid === MGMT;
          const needMgmt = async () => {
            if (isMgmt) return true;
            await sock.sendMessage(remoteJid, { text: `👑 פקודה זו רק בקבוצת הניהול.` });
            return false;
          };
          const allGroups = () => {
            let store = {};
            try { store = JSON.parse(fs.readFileSync(new URL('./bot-store.json', import.meta.url), 'utf-8')); } catch {}
            const out = new Map();
            for (const [jid, g] of Object.entries(store.groups || {})) {
              if (!jid.endsWith('@g.us')) continue;
              out.set(jid, { subject: g.subject || '', live: !!(store.knownGroups || {})[jid] });
            }
            for (const [jid, k] of Object.entries(store.knownGroups || {})) {
              if (!out.has(jid)) out.set(jid, { subject: (k || {}).subject || '', live: true });
            }
            return [...out.entries()].map(([jid, v]) => ({ jid, ...v }));
          };
          const resolveGroup = (qq) => {
            const q = String(qq || '').trim();
            if (!q) return { err: 'empty' };
            if (/^\d+@g\.us$/.test(q)) return { jid: q };
            if (/^\d{1,3}$/.test(q)) {
              const arr = mgmtGroupList.get(remoteJid);
              if (arr && arr[+q - 1]) return { jid: arr[+q - 1] };
              return { err: 'no-list' };
            }
            const all = allGroups();
            const hits = all.filter((g) => (g.subject || '').includes(q));
            if (hits.length === 1) return { jid: hits[0].jid };
            if (!hits.length) return { err: 'none' };
            return { err: 'many', hits: hits.slice(0, 8) };
          };
          const resolveUser = () => {
            try {
              const ctx = msg.message?.extendedTextMessage?.contextInfo || {};
              const men = (ctx.mentionedJid || []).filter((j) => j && j !== botJid);
              if (men[0]) return men[0];
              if (ctx.participant) return ctx.participant;
            } catch {}
            return null;
          };
          const pOnOff = (s) => {
            const t = (s || '').trim();
            if (/^(on|הפעל|כן|פעיל)$/i.test(t)) return true;
            if (/^(off|כבה|לא|כבוי)$/i.test(t)) return false;
            return null;
          };
          const settingsText = (tjid) => {
            const gd = gdata(tjid);
            const on = (v) => (v ? 'פעיל ✅' : 'כבוי');
            const subj = gd.subject || gname(tjid) || tjid;
            if (!gd.subject) gnameLive(tjid).catch(() => {});
            return `🛡️ *${subj}:*\n\n` +
              `🔗 קישורים: *${on(gd.toggles.antilink)}*\n` +
              `🤬 קללות: *${on(gd.toggles.anticurse)}*\n` +
              `🌊 ספאם: *${on(gd.toggles.antispam)}*\n` +
              `👋 ברוכים: *${on(gd.toggles.welcome)}*\n` +
              `🔗 מותרים: ${gd.linkAllow.length ? gd.linkAllow.join(', ') : '—'}\n` +
              `⚠️ מוזהרים: ${Object.keys(gd.warns || {}).length} · 🔇 מושתקים: ${gd.muted.length}\n` +
              `📜 חוקים: ${gd.rules ? 'מוגדר ✅' : 'לא מוגדר'}`;
          };
          // 📋 !קבוצות — רשימת כל הקבוצות עם מספרים
          if (/^(קבוצות|רשימת-קבוצות|groups)$/i.test(text)) {
            if (!(await needMgmt())) return;
            const all = allGroups().sort((a, b) => String(a.subject || a.jid).localeCompare(String(b.subject || b.jid), 'he'));
            mgmtGroupList.set(remoteJid, all.map((g) => g.jid));
            setTimeout(() => { if (mgmtGroupList.get(remoteJid)) mgmtGroupList.delete(remoteJid); }, 10 * 60 * 1000).unref?.();
            // רענון שמות ברקע (שלא יוצגו id-ים)
            (async () => {
              try {
                for (const g of all.slice(0, 40)) {
                  if (g.subject) continue;
                  const mm = await sock.groupMetadata(g.jid).catch(() => null);
                  if (mm?.subject) mergeKnownGroups({ [g.jid]: { subject: String(mm.subject).slice(0, 80), at: Date.now() } });
                }
              } catch {}
            })().catch(() => {});
            const allowed = new Set(config.ALLOWED_GROUPS || []);
            await sock.sendMessage(remoteJid, { text:
              `👥 *קבוצות (${all.length}):*\n` +
              all.slice(0, 40).map((g, i) => `${i + 1}. ${g.subject || '(טוען שם...)'}${allowed.has(g.jid) ? ' ✅' : ''}`).join('\n') +
              (all.length > 40 ? `\n...ועוד ${all.length - 40}` : '') +
              `\n\nשליטה: ${prefix}לקבוצה <מספר/שם> <פקודה>` });
            return;
          }
          /** שם קבוצה מהמטמון (לעולם לא id גולמי אם יש שם). */
          const gname = (jid) => {
            try {
              const s = JSON.parse(fs.readFileSync(new URL('./bot-store.json', import.meta.url), 'utf-8'));
              const n = (s.groups?.[jid]?.subject) || (s.knownGroups?.[jid]?.subject) || '';
              if (n) return n;
            } catch {}
            return '';
          };
          /** שם קבוצה טרי (עם שליפה חיה + שמירה). */
          const gnameLive = async (jid) => {
            const c = gname(jid);
            if (c) return c;
            try {
              const mm = await sock.groupMetadata(jid);
              if (mm?.subject) {
                mergeKnownGroups({ [jid]: { subject: String(mm.subject).slice(0, 80), at: Date.now() } });
                return String(mm.subject).slice(0, 80);
              }
            } catch {}
            return jid;
          };
          const setAllowed = (jid, on) => {
            const arr = (config.ALLOWED_GROUPS || []).filter(Boolean);
            const has = arr.includes(jid);
            if (on && !has) arr.push(jid);
            if (!on && has) arr.splice(arr.indexOf(jid), 1);
            config.ALLOWED_GROUPS = arr;
            persistEnv('ALLOWED_GROUPS', arr.join(','));
            saveStore();
            return { arr, changed: on !== has };
          };
          // ➕ !הצטרף <קישור> — הבוט מצטרף לקבוצה ומאשר אותה מיד
          {
            const m = text.match(/^(הצטרף|הצטרפות|join)(?:\s+([\s\S]+))?$/is);
            if (m) {
              if (!(await needMgmt())) return;
              const link = m[2] || (msg.message?.extendedTextMessage?.contextInfo ? '' : '');
              const code = (link.match(/(?:chat\.whatsapp\.com\/|invite\/)([A-Za-z0-9]{10,})/) || [])[1] || '';
              if (!code) {
                await sock.sendMessage(remoteJid, { text: `➕ שלח: ${prefix}הצטרף <קישור הזמנה>\nלמשל: ${prefix}הצטרף https://chat.whatsapp.com/XXXX` });
                return;
              }
              try {
                await sock.sendMessage(remoteJid, { text: `➕ מצטרף...` });
                const jid = await sock.groupAcceptInvite(code);
                const nm = await gnameLive(jid);
                setAllowed(jid, true);
                await sock.sendMessage(remoteJid, { text: `✅ הצטרפתי ל"${nm}" ואישרתי אותה.\nשליטה: ${prefix}לקבוצה ${nm.slice(0, 20)} הגדרות` });
              } catch (e) {
                await sock.sendMessage(remoteJid, { text: `😢 ההצטרפות נכשלה (${String(e?.message || e).slice(0, 100)}).\nבדוק שהקישור תקין ולא פג תוקף.` });
              }
              return;
            }
          }
          // ✅❌ !אשר / !בטל-אישור <מספר/שם>
          {
            const m = text.match(/^(אשר|אשר-קבוצה|approve)(?:\s+([\s\S]+))?$|^(בטל-אישור|בטל-אישור-קבוצה|unapprove)(?:\s+([\s\S]+))?$/is);
            if (m) {
              if (!(await needMgmt())) return;
              const on = !!m[1];
              const r = resolveGroup(m[2] || m[4] || '');
              if (r.err) { await sock.sendMessage(remoteJid, { text: `😢 לא זוהתה קבוצה. קודם ${prefix}קבוצות.` }); return; }
              const nm = await gnameLive(r.jid);
              setAllowed(r.jid, on);
              await sock.sendMessage(remoteJid, { text: on ? `✅ "${nm}" אושרה — הבוט פעיל בה.` : `🚫 האישור של "${nm}" בוטל.` });
              return;
            }
          }
          // 🚪 !עזוב <מספר/שם> — יציאה + הסרת אישור
          {
            const m = text.match(/^(עזוב|עזוב-קבוצה|leave)(?:\s+([\s\S]+))?$/is);
            if (m) {
              if (!(await needMgmt())) return;
              const r = resolveGroup(m[2] || '');
              if (r.err) { await sock.sendMessage(remoteJid, { text: `😢 לא זוהתה קבוצה. קודם ${prefix}קבוצות.` }); return; }
              const nm = await gnameLive(r.jid);
              try { await sock.groupLeave(r.jid); } catch {}
              setAllowed(r.jid, false);
              await sock.sendMessage(remoteJid, { text: `🚪 יצאתי מ"${nm}" והסרתי אישור.` });
              return;
            }
          }
          // 🎯 !לקבוצה <יעד> <פקודה>
          {
            const m = text.match(/^(לקבוצה|לקבוצת|לקבוץ|togroup)\s+(\S+)\s+([\s\S]+)$/is);
            if (m) {
              if (!(await needMgmt())) return;
              const r = resolveGroup(m[2]);
              if (r.err === 'empty' || r.err === 'no-list') {
                await sock.sendMessage(remoteJid, { text: `🎯 כתוב: ${prefix}לקבוצה <מספר מהרשימה / שם / JID> <פקודה>\nקודם ${prefix}קבוצות לרשימה.` });
                return;
              }
              if (r.err === 'none') {
                await sock.sendMessage(remoteJid, { text: `🎯 לא נמצאה קבוצה בשם "${m[2].slice(0, 40)}".\n${prefix}קבוצות לרשימה.` });
                return;
              }
              if (r.err === 'many') {
                await sock.sendMessage(remoteJid, { text: `🎯 כמה תוצאות, דייק:\n` + r.hits.map((h) => `• ${h.subject || h.jid}`).join('\n') });
                return;
              }
              const tjid = r.jid;
              const gd = gdata(tjid);
              const parts = m[3].trim().split(/\s+/);
              const cmd = (parts[0] || '').replace(/^[!\-/]/, '');
              const rest = m[3].trim().slice(parts[0].length).trim();
              const done = async (t) => { await sock.sendMessage(remoteJid, { text: t }); };
              const tg = { 'קישורים': 'antilink', 'קללות': 'anticurse', 'ספאם-קשוח': 'antispam', 'ספאם': 'antispam', 'שומר': 'aiguard', 'שומר-ai': 'aiguard', 'ברוכים': 'welcome', 'ברוכים-הבאים': 'welcome', 'סטיקרים': 'antiSticker', 'אנטי-סטיקר': 'antiSticker' };
              if (cmd === 'הגדרות') { await done(settingsText(tjid)); return; }
              if (tg[cmd] !== undefined) {
                if (!rest) { await done(`${tg[cmd]}: ${gd.toggles[tg[cmd]] ? 'פעיל ✅' : 'כבוי'} (${prefix}לקבוצה ... ${cmd} on/off)`); return; }
                const v = pOnOff(rest);
                if (v === null) { await done(`😢 כתוב on/off.`); return; }
                gd.toggles[tg[cmd]] = v;
                saveStore();
                await done(`✅ ${cmd} ${v ? 'הופעל' : 'כובה'} בקבוצה.`);
                return;
              }
              if (cmd === 'קישורים-מותרים' || cmd === 'לינקים-מותרים') {
                if (!rest || /^(הצג|רשימה)$/i.test(rest)) {
                  await done(`🔗 מותרים: ${gd.linkAllow.length ? gd.linkAllow.join(', ') : '—'}`);
                  return;
                }
                if (/^(נקה|נקי|clear)$/i.test(rest)) gd.linkAllow = [];
                else gd.linkAllow = rest.split(/[,|\s]+/).map((d) => d.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].trim()).filter((d) => d.includes('.')).slice(0, 30);
                saveStore();
                await done(`🔗 מותרים: ${gd.linkAllow.length ? gd.linkAllow.join(', ') : '—'}`);
                return;
              }
              if (cmd === 'אזהרות' || cmd === 'אזהרה') {
                const w = gd.warns || {};
                const keys = Object.keys(w);
                await done(keys.length ? `⚠️ מוזהרים:\n` + keys.map((u) => `• ${gd.names?.[u]?.split(' ')[0] || u.split('@')[0]} — ${w[u]}/3`).join('\n') : `⚠️ אין מוזהרים.`);
                return;
              }
              if (cmd === 'נקה-אזהרות' || cmd === 'נקה-אזהרה') {
                const u = resolveUser();
                if (u && gd.warns?.[u]) { delete gd.warns[u]; saveStore(); await done(`⚠️ נוקה.`); }
                else { gd.warns = {}; saveStore(); await done(`⚠️ נוקו כל האזהרות.`); }
                return;
              }
              if (cmd === 'השתק' || cmd === 'השתקה') {
                const u = resolveUser();
                if (!u) { await done(`🔇 תייג משתמש להשתקה.`); return; }
                if (!gd.muted) gd.muted = [];
                if (!gd.muted.includes(u)) gd.muted.push(u);
                saveStore();
                await done(`🔇 הושתק.`);
                return;
              }
              if (cmd === 'שחרר' || cmd === 'שחרור') {
                const u = resolveUser();
                if (u) gd.muted = (gd.muted || []).filter((x) => x !== u);
                else gd.muted = [];
                saveStore();
                await done(`🔊 שוחרר.`);
                return;
              }
              if (cmd === 'חוקים') {
                if (!rest) { await done(`📜 חוקים:\n${gd.rules || '(לא מוגדר)'}`); return; }
                gd.rules = rest.slice(0, 500);
                saveStore();
                await done(`📜 החוקים עודכנו.`);
                return;
              }
              if (cmd === 'פיצרים' || cmd === 'פיצ׳רים') {
                const f = gd.features || {};
                await done(`🧩 *פיצ׳רים (ברירת מחדל הכל פעיל):*\n` + FEATURES.map(([k, label]) => `${f[k] === false ? '❌' : '✅'} ${label} (\`${k}\`)`).join('\n') + `\n\nשינוי: ${prefix}לקבוצה ... פיצר ${'<name>'} on/off`);
                return;
              }
              if (cmd === 'פיצר' || cmd === 'פיצ׳ר') {
                const [k, v] = rest.split(/\s+/);
                const known = FEATURES.map(([kk]) => kk);
                if (!k || !known.includes(k)) { await done(`🧩 שמות: ${known.join(', ')}`); return; }
                if (!v) { await done(`🧩 ${k}: ${((gd.features || {})[k] !== false) ? 'פעיל ✅' : 'כבוי ❌'}`); return; }
                const vv = pOnOff(v);
                if (vv === null) { await done(`😢 on/off.`); return; }
                gd.features = gd.features || {};
                gd.features[k] = vv;
                saveStore();
                await done(`🧩 ${k} ${vv ? 'הופעל ✅' : 'כובה ❌'}.`);
                return;
              }
              await done(`🎯 פקודות: הגדרות · קישורים/קללות/ספאם/ברוכים on/off · קישורים-מותרים · אזהרות · נקה-אזהרות · השתק/שחרר (עם תיוג) · חוקים · פיצרים · פיצר`);
              return;
            }
          }
          // 📊 !מערכת — מצב הבוט
          if (/^(מערכת|סטטוס-מערכת|system)$/i.test(text)) {
            if (!(await needMgmt())) return;
            let store = {};
            try { store = JSON.parse(fs.readFileSync(new URL('./bot-store.json', import.meta.url), 'utf-8')); } catch {}
            const mem = process.memoryUsage();
            const up = Math.floor(process.uptime());
            const uh = Math.floor(up / 3600), um = Math.floor((up % 3600) / 60);
            await sock.sendMessage(remoteJid, { text:
              `📊 *מערכת:*\n` +
              `⏱️ פעיל: ${uh} שע׳ ${um} דק׳\n` +
              `🧠 זיכרון: ${Math.round(mem.rss / 1048576)}MB\n` +
              `🟢 Node ${process.version}\n` +
              `👥 קבוצות בסטור: ${Object.keys(store.groups || {}).length}\n` +
              `✅ מורשות: ${(config.ALLOWED_GROUPS || []).length}\n` +
              `🧠 נלמדו: ${(store.learned || []).length} · 📚 תוכן: ${Object.values(store.contentLib || {}).reduce((a, b) => a + b.length, 0)}` });
            return;
          }
          // 📜 !לוג — שורות אחרונות
          {
            const m = text.match(/^(לוג|יומן-מערכת|logs?)(?:\s+(\d+))?$/is);
            if (m) {
              if (!(await needMgmt())) return;
              try {
                const { exec: _exec } = await import('node:child_process');
                const n = Math.min(40, Math.max(5, parseInt(m[2] || '15', 10)));
                _exec(`journalctl --user -u whatsapp-ai-bot.service --no-pager -n ${n} 2>&1 | tail -${n}`, (e, out) => {
                  sock.sendMessage(remoteJid, { text: `📜 *לוג (${n} אחרונות):*\n\`\`\`\n${String(out || e?.message || '').slice(-1500)}\n\`\`\`` }).catch(() => {});
                });
              } catch {
                await sock.sendMessage(remoteJid, { text: `📜 הלוג לא זמין.` });
              }
              return;
            }
          }
          // 💾 !גיבוי — שמירת bot-store
          if (/^(גיבוי|גבה|backup)$/i.test(text)) {
            if (!(await needMgmt())) return;
            try {
              const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
              const src = new URL('./bot-store.json', import.meta.url);
              const dst = new URL(`./bot-store.bak-${stamp}.json`, import.meta.url);
              fs.copyFileSync(src, dst);
              const sz = Math.round(fs.statSync(dst).size / 1024);
              await sock.sendMessage(remoteJid, { text: `💾 גובה! (${sz}KB)\nbot-store.bak-${stamp}.json` });
            } catch (e) {
              await sock.sendMessage(remoteJid, { text: `😢 הגיבוי נכשל.` });
            }
            return;
          }
          // ✏️ !שם-בוט / !קידומת — עם הפעלה מחדש אוטומטית
          {
            const m = text.match(/^(שם-בוט|שם בוט|botname)\s+([\s\S]+)$/is);
            if (m) {
              if (!(await needMgmt())) return;
              persistEnv('BOT_NAME', m[2].trim().slice(0, 40));
              config.BOT_NAME = m[2].trim().slice(0, 40);
              await sock.sendMessage(remoteJid, { text: `✏️ השם עודכן ל"${config.BOT_NAME}". מפעיל מחדש...` });
              setTimeout(() => process.exit(0), 1500);
              return;
            }
          }
          {
            const m = text.match(/^(קידומת|פרפיקס|prefix)\s+(\S)$/is);
            if (m) {
              if (!(await needMgmt())) return;
              persistEnv('BOT_PREFIX', m[2]);
              config.BOT_PREFIX = m[2];
              await sock.sendMessage(remoteJid, { text: `✏️ הקידומת עודכנה ל"${m[2]}". מפעיל מחדש...` });
              setTimeout(() => process.exit(0), 1500);
              return;
            }
          }
          // 🔄 !הפעל-מחדש
          if (/^(הפעל-מחדש|ריסטארט|restart)$/i.test(text)) {
            if (!(await needMgmt())) return;
            await sock.sendMessage(remoteJid, { text: `🔄 מפעיל מחדש...` });
            setTimeout(() => process.exit(0), 1200);
            return;
          }
        }

        // --- עזרה ---
        if (/^(עזרה|תפריט|help|menu|התחל|start)$/i.test(text)) {
          // עזרה קצרה — רשימת יכולות בלבד
          await sock.sendMessage(remoteJid, { text: HELP_SHORT });
          return;
        }
        // 📖 מדריך מלא (4 חלקים) — למי שרוצה פירוט פקודות
        if (/^(מדריך|מדריך-מלא|guide)$/i.test(text)) {
          await sock.sendMessage(remoteJid, { text: HELP_1 + '\n\n' + HELP_2 + '\n\n' + HELP_3 + '\n\n' + HELP_4 });
          return;
        }
        // 🛡️ עזרת מנהלים (חדש — הודעה נפרדת כדי לא לשבור את !עזרה הקיים)
        if (/^(מנהלים|אדמין|ניהול|admin)$/i.test(text)) {
          await sock.sendMessage(remoteJid, { text: HELP_5 });
          return;
        }
        if (/^(id|מזהה)$/i.test(text)) {
          await sock.sendMessage(remoteJid, { text: `🆔 מזהה הצ'אט:\n${remoteJid}\n\nהדבק אותו ב-.env תחת ALLOWED_GROUPS כדי להגביל לקבוצה זו.` });
          return;
        }
        if (/^(מצב|status|מנוע)$/i.test(text)) {
          await sock.sendMessage(remoteJid, {
            text:
              `🔧 *מצב מנועים:*\n` +
              `• OpenAI: ${config.OPENAI_API_KEY ? 'פעיל ✅' : 'כבוי (אין מפתח)'}\n` +
              `• Groq (חינמי): ${config.GROQ_API_KEY ? 'פעיל ✅' : 'כבוי'}\n` +
              `• Gemini (חינמי): ${config.GEMINI_API_KEY ? 'פעיל ✅' : 'כבוי'}\n` +
              `• Pollinations (חינמי, בלי מפתח): פעיל ✅\n` +
              `• YouTube API: ${config.YOUTUBE_API_KEY ? 'רשמי ✅' : 'yt-search חינמי ✅'}\n` +
              `• תמונות: ${config.OPENAI_API_KEY ? 'DALL-E 3' : `Pollinations ${config.POLLINATIONS_IMAGE_MODEL || 'אוטומטי'} (חינמי)`}`,
          });
          return;
        }

        // --- שיר ---
        {
          const m = text.match(/^(שיר|מוזיקה|song|music|נגן)\s*[:\-]?\s*(.+)?$/is);
          if (m) {
            const q = (m[2] || '').trim();
            if (!q) {
              await sock.sendMessage(remoteJid, { text:
                `🎵 *חיפוש שירים — איך משתמשים?*\n\n` +
                `כתוב: ${prefix}שיר ואחריו שם השיר + הזמר.\n` +
                `הבוט מחפש ביוטיוב ומחזיר קישורים + תמונה (חוקי בלבד, לא הורדה).\n\n` +
                `📌 *דוגמאות:*\n` +
                `• ${prefix}שיר עומר אדם שלום לך\n` +
                `• ${prefix}שיר Imagine Dragons Believer\n` +
                `• ${prefix}מוזיקה אייל גולן` });
              return;
            }
            const songSender = msg.key.participant || (msg.key.fromMe ? 'me' : remoteJid);
            await offerSongDownloads(sock, remoteJid, songSender, q, moreMode ? 5 : 0);
            return;
          }
        }

        // --- 🎬 יצירת סרטון AI — מבוטלת (הוסרה לבקשת הבעלים) ---

        // --- 🎬 סרט / הורד-וידאו: 5 אפשרויות ובחירה → הורדת הנבחר בלבד ---
        {
          const m = text.match(/^(סרט|הורד-סרטון|הורד-וידאו|הורד וידאו|הורד סרטון|download-video)(?=\s|:|$)\s*[:\-]?\s*(.+)?$/is);
          if (m) {
            const sender = msg.key.participant || (msg.key.fromMe ? 'me' : remoteJid);
            await offerMovieDownloads(sock, remoteJid, sender, (m[2] || '').trim());
            return;
          }
        }

        // --- וידאו ---
        {
          const m = text.match(/^(וידאו|סרטון|סרטונים|video|יוטיוב)\s*[:\-]?\s*(.+)?$/is);
          if (m) {
            const q = (m[2] || '').trim();
            if (!q) {
              await sock.sendMessage(remoteJid, { text:
                `🎬 *חיפוש סרטונים — איך משתמשים?*\n\n` +
                `כתוב: ${prefix}וידאו ואחריו הנושא שמעניין אותך.\n` +
                `הבוט מחזיר 3 סרטונים מיוטיוב עם קישורים.\n\n` +
                `📌 *דוגמאות:*\n` +
                `• ${prefix}וידאו איך מכינים חומוס\n` +
                `• ${prefix}סרטון שערים של מסי\n` +
                `• ${prefix}וידאו מדיטציה להרגעה` });
              return;
            }
            await sendTyping(sock, remoteJid, 1200);
            const results = await searchYouTube(q, moreMode ? 6 : 3);
            const list = moreMode ? results.slice(3) : results;
            if (moreMode && !list.length) {
              await sock.sendMessage(remoteJid, { text: `🎬 אין תוצאות נוספות — נסה לחדד את החיפוש.` });
              return;
            }
            await sock.sendMessage(remoteJid, { text: formatMediaResults(list, '🎬') });
            lastMedia.set(remoteJid, { kind: 'video', q, at: Date.now() });
            return;
          }
        }

        // --- אישיות ---
        {
          const m = text.match(/^(אישיות)\s*[:\-]?\s*([\s\S]*)$/i);
          if (m) {
            const p = (m[2] || '').trim().slice(0, 200);
            const gd = gdata(remoteJid);
            if (!p) {
              await sock.sendMessage(remoteJid, { text: gd.personality ? `🎭 האישיות כרגע: "${gd.personality}"\nלשינוי: ${prefix}אישיות <סגנון>\nלביטול: ${prefix}אישיות נקה` : `🎭 אין אישיות מיוחדת.\nדוגמאות:\n• ${prefix}אישיות פיראט מצחיק\n• ${prefix}אישיות פרופסור רציני` });
              return;
            }
            if (/^(נקה|בטל|רגיל)$/i.test(p)) {
              gd.personality = '';
              saveStore();
              await sock.sendMessage(remoteJid, { text: '🎭 האישיות אופסה ✅' });
            } else {
              gd.personality = p;
              saveStore();
              await sock.sendMessage(remoteJid, { text: `🎭 מעכשיו אני בסגנון: "${p}"\nנסה: ${prefix}שאל מה שלומך?` });
            }
            return;
          }
        }

        // --- השתקת בוט זמנית / כיבוי מלא לצ'אט הזה ---
        {
          const m = text.match(/^(השתק-בוט|השתק בוט|כבה-בוט|כבה בוט|mute-bot)(?=\s|:|-|$)\s*[:\-]?\s*(.*)$/is);
          if (m) {
            const arg = (m[2] || '').trim();
            const gd = gdata(remoteJid);
            const mins = parseInt(arg, 10);
            if (!arg || !Number.isFinite(mins) || mins <= 0) {
              if (/^כבה/.test(m[1])) {
                // !כבה בוט בלי מספר = כיבוי מלא (עד להדלקה)
                gd.botMutedUntil = Date.now() + 10 * 365 * 24 * 3600 * 1000;
                saveStore();
                await sock.sendMessage(remoteJid, { text: `🔕 הבוט *כובה* בצ'אט הזה.\nלהדלקה: ${prefix}הדלק-בוט` });
                return;
              }
              const on = gd.botMutedUntil && Date.now() < gd.botMutedUntil;
              await sock.sendMessage(remoteJid, { text: `🔕 *השתק-בוט* — ${on ? `מושתק עד ${new Date(gd.botMutedUntil).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}` : 'לא מושתק'}\n\nכיבוי מלא: ${prefix}כבה-בוט\nהפעלה: ${prefix}השתק-בוט 30 (דקות)` });
              return;
            }
            gd.botMutedUntil = Date.now() + mins * 60000;
            saveStore();
            await sock.sendMessage(remoteJid, { text: `🔕 הבוט מושתק ל-*${mins} דקות*.\nלפתיחה מוקדמת: ${prefix}פתח-בוט` });
            return;
          }
        }
        {
          const m = text.match(/^(פתח-בוט|בוט-פתח|הדלק-בוט|הדלק בוט|unmute-bot)(?=\s|:|-|$)/i);
          if (m) {
            const gd = gdata(remoteJid);
            gd.botMutedUntil = 0;
            saveStore();
            await sock.sendMessage(remoteJid, { text: '🔔 הבוט חזר לפעול.' });
            return;
          }
        }

        // --- נקה (מחיקת התשובה האחרונה של הבוט) ---
        {
          if (/^(נקה|מחק-תשובה)$/i.test(text)) {
            const ctx = msg.message?.extendedTextMessage?.contextInfo;
            let key = null;
            if (ctx?.quotedMessage && ctx.stanzaId) {
              key = { remoteJid, fromMe: true, id: ctx.stanzaId, participant: ctx.participant || remoteJid };
            } else {
              key = lastBotKey.get(remoteJid) || null;
            }
            if (!key?.id) {
              await sock.sendMessage(remoteJid, { text: `🗑️ אין הודעת בוט למחיקה.\nהגיב/י (Reply) על הודעה של הבוט וכתוב: ${prefix}נקה` });
              return;
            }
            try {
              await sock.sendMessage(remoteJid, { delete: key });
            } catch {
              await sock.sendMessage(remoteJid, { text: '😢 לא הצלחתי למחוק — הבוט צריך להיות מנהל בקבוצה.' });
            }
            return;
          }
        }

        // --- סטטוס הקבוצה ---
        {
          const m = text.match(/^(סטטוס-קבוצה|סטטוס קבוצה|פרטי-קבוצה)(?=\s|:|-|$)/i);
          if (m) {
            try {
              const meta = await getGroupMeta(sock, remoteJid, true);
              const parts = meta?.participants || [];
              const admins = parts.filter((p) => p.admin === 'admin' || p.admin === 'superadmin');
              const botId = sock.user?.id?.split(':')[0];
              const botP = parts.find((p) => p.id && String(p.id).split(':')[0] === botId);
              const gd = gdata(remoteJid);
              const created = meta?.creation ? new Date(meta.creation * 1000).toLocaleDateString('he-IL') : '—';
              const active = [
                gd.toggles.antilink && 'אנטי-לינק', gd.toggles.anticurse && 'אנטי-קללות',
                gd.toggles.aiguard && 'שומר-AI',
                gd.toggles.antispam && 'אנטי-ספאם', gd.toggles.welcome && 'ברוכים-הבאים',
                gd.toggles.morning && 'בוקר-טוב', gd.toggles.rates && 'שערים', gd.toggles.brief && 'בריף',
                (gd.botMutedUntil > Date.now()) && 'בוט-מושתק', gd.xo && 'משחק-XO', gd.scramble && 'סבב-מילים',
                gd.battle && 'מלחמת-משפטים', (gd.duty.members || []).length && 'תורנות',
                (gd.follows || []).length && `מעקב(${gd.follows.length})`, (gd.reminders || []).length && `תזכורות(${gd.reminders.length})`,
              ].filter(Boolean);
              let out = `📊 *סטטוס הקבוצה*\n\n📛 שם: ${meta?.subject || '—'}\n👥 חברים: ${parts.length}\n🛡️ מנהלים: ${admins.length}\n📅 נוצרה: ${created}\n🤖 מעמד הבוט: ${botP?.admin ? 'מנהל ✅' : 'חבר רגיל ⚠️'}\n\n🎯 פעיל כרגע: ${active.length ? active.join(' · ') : 'כלום'}\n\n📣 ${config.BOT_PREFIX}עזרה — כל הפקודות`;
              await sock.sendMessage(remoteJid, { text: out });
            } catch (e) {
              await sock.sendMessage(remoteJid, { text: `😢 לא הצלחתי לשלוף פרטים: ${e.message}` });
            }
            return;
          }
        }

        // --- יומן (סיכום שיחה של היום) ---
        {
          const m = text.match(/^(יומן|סיכום-יום|יומן-יום)(?=\s|:|-|$)/i);
          if (m) {
            const logs = recentChat(remoteJid, 200).filter((l) => l.text && Date.now() - (l.time || 0) < 20 * 3600000);
            if (logs.length < 5) {
              await sock.sendMessage(remoteJid, { text: '📔 אין מספיק שיחות היום לסיכום (נדרשות 5 הודעות).' });
              return;
            }
            await sendTyping(sock, remoteJid, 1200);
            const gd = gdata(remoteJid);
            const transcript = logs.slice(-70).map((l) => `${(gd.names[l.sender] || l.name || 'חבר').split(' ')[0]}: ${l.text}`).join('\n').slice(0, 4000);
            try {
              const { text: sum } = await chatAI(
                `אלה הודעות מקבוצת וואטסאפ היום. כתוב יומן קצר ומשעשע בעברית: 5 שורות מקסימום, עם שמות מי דיבר ומה קרה. בלי הקדמות.\n\n${transcript}`,
                [],
              );
              if (!(sum || '').trim()) throw new Error('empty');
              await sock.sendMessage(remoteJid, { text: `📔 *יומן הקבוצה — היום*\n\n${(sum || '').trim()}` });
            } catch {
              await sock.sendMessage(remoteJid, { text: '😢 לא הצלחתי לסכם את היום.' });
            }
            return;
          }
        }

        // --- 🕯️ מצב שבת אוטומטי (ירושלים): נעילה + דממה (מנהלים) ---
        {
          const m = text.match(/^(שבת-מוד|שבת-אוטומטי)\s*(on|off|הפעל|כבה)?$/i);
          if (m) {
            const fmtSh = (t) => {
              try {
                const d = new Date(t);
                const days = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
                return `יום ${days[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
              } catch { return ''; }
            };
            const gd = gdata(remoteJid);
            const arg = (m[2] || '').trim();
            if (!isGroup) {
              await shabbatRefresh().catch(() => {});
              const r = shabbatRangeCache;
              await sock.sendMessage(remoteJid, { text:
                `🕯️ *מצב שבת אוטומטי* — פועל בקבוצות שהופעל בהן (מנהלים: ${prefix}שבת-מוד on).\nהבוט נכבה חצי שעה לפני הדלקת נרות ושולח תמונת AI של זמני שבת.` +
                (r ? `\n\n🕯️ שבת קרובה (ירושלים):\nכיבוי בוט: ${fmtSh(r.offAt || r.start)}\nהדלקת נרות: ${fmtSh(r.candlesAt || r.start)}\nיציאה: ${fmtSh(r.end)}` : '') });
              return;
            }
            if (!arg) {
              await shabbatRefresh().catch(() => {});
              const r = shabbatRangeCache;
              await sock.sendMessage(remoteJid, { text:
                `🕯️ מצב שבת אוטומטי כרגע: *${gd.shabbatAuto ? 'פעיל ✅' : 'כבוי'}*${gd.shabbatState === 'on' ? ' (שבת עכשיו!)' : ''}` +
                (r ? `\n\n🕯️ שבת קרובה (ירושלים):\nכיבוי בוט: ${fmtSh(r.offAt || r.start)}\nהדלקת נרות: ${fmtSh(r.candlesAt || r.start)}\nיציאה: ${fmtSh(r.end)}` : '') +
                `\n${prefix}שבת-מוד on / off` });
              return;
            }
            const _sj = msg.key.participant || (msg.key.fromMe ? 'me' : remoteJid);
            let admin = isOwnerMsg(msg, remoteJid);
            if (!admin) { try { admin = await isSenderAdmin(sock, remoteJid, _sj); } catch { admin = false; } }
            if (!admin) { await sock.sendMessage(remoteJid, { text: '⛔ רק מנהלים.' }); return; }
            const on = /^(on|הפעל)$/i.test(arg);
            gd.shabbatAuto = on;
            if (!on) gd.shabbatState = 'off';
            try { saveStore(); } catch {}
            await sock.sendMessage(remoteJid, { text: on
              ? `🕯️ *מצב שבת הופעל ✅*\nחצי שעה לפני כניסת שבת (ירושלים) הקבוצה תינעל אוטומטית והבוט ישתוק לגמרי עד צאתה + תישלח תמונת AI של זמני שבת בערים נבחרות.\n(דורש שהבוט מנהל — אחרת רק ישתוק בלי נעילה)`
              : `🕯️ מצב שבת כובה.` });
            return;
          }
        }

        // --- 🌉 גשר טלגרם → וואטסאפ (בעלים בלבד) ---
        {
          const m = text.match(/^טלגרם-(חבר|נתק|רשימה)(?:\s+(\S+))?\s*$/);
          if (m) {
            if (!isOwnerMsg(msg, remoteJid)) { await sock.sendMessage(remoteJid, { text: '⛔ רק הבעלים.' }); return; }
            const arg = m[2];
            if (m[1] === 'רשימה') {
              const l = listTgBots();
              await sock.sendMessage(remoteJid, { text: l.length ? '🌉 בוטי טלגרם מחוברים:\n' + l.map((b) => `• @${b.username} → ${b.chat === remoteJid ? 'הצ׳אט הזה' : b.chat}`).join('\n') : `🌉 אין בוטי טלגרם מחוברים.\n${prefix}טלגרם-חבר <טוקן מ-BotFather>` });
            } else if (!arg) {
              await sock.sendMessage(remoteJid, { text: `שימוש: ${prefix}טלגרם-${m[1]} ${m[1] === 'חבר' ? '<טוקן>' : '<@שם_בוט>'}` });
            } else if (m[1] === 'חבר') {
              try {
                const u = await connectTgBot(arg, remoteJid, () => activeSock);
                await sock.sendMessage(remoteJid, { text: `🌉 @${u} חובר ✅\nכל הודעה שהבוט מקבל בטלגרם (פרטי / קבוצה / ערוץ שהוא מנהל בו) תועבר לכאן.\n⚠️ מחק את הודעת הטוקן מהצ׳אט.` });
              } catch (e) {
                await sock.sendMessage(remoteJid, { text: `❌ חיבור נכשל: ${String(e?.message || '').slice(0, 100)}` });
              }
            } else {
              const u = disconnectTgBot(arg);
              await sock.sendMessage(remoteJid, { text: u ? `🌉 @${u} נותק.` : '❌ לא נמצא בוט כזה.' });
            }
            return;
          }
        }

        // --- טוגלים ---
        {
          const m = text.match(/^(אוטו-סטיקר|אוטו-תרגם|אוטו-תמלול|תמלול-בלבד)\s*[:\-]?\s*(on|off|הפעל|כבה)?$/i);
          if (m) {
            const key = m[1] === 'אוטו-סטיקר' ? 'autoSticker'
              : m[1] === 'אוטו-תמלול' ? 'autoTranscribe'
              : m[1] === 'תמלול-בלבד' ? 'onlyTranscribe'
              : 'autoTranslate';
            const gd = gdata(remoteJid);
            const arg = (m[2] || '').trim();
            if (!arg) {
              await sock.sendMessage(remoteJid, { text: `${m[1]} כרגע: *${gd.toggles[key] ? 'פעיל ✅' : 'כבוי'}*\n${prefix}${m[1]} on / off` });
              return;
            }
            gd.toggles[key] = /^(on|הפעל)$/i.test(arg);
            saveStore();
            await sock.sendMessage(remoteJid, { text: `${m[1]} ${gd.toggles[key] ? 'הופעל ✅' : 'כובה'}` });
            return;
          }
        }

        // --- הורדה כללית (lookahead כדי לא לחטוף "הורד-ניהול") ---
        {
          const m = text.match(/^(הורד)(?=\s|:|$)\s*[:\-]?\s*(.+)?$/is);
          if (m) {
            await sock.sendMessage(remoteJid, { text: DOWNLOAD_DISABLED });
            return;
          }
        }

        // --- 🧰 כלי קבוצה: קופה, קניות, משימות, אירועים, תזמון, מבחן, פרוטוקול, חיפוש ---
        {
          const _gs = msg.key.participant || (msg.key.fromMe ? 'me' : remoteJid);
          let _gAdmin = isOwnerMsg(msg, remoteJid);
          if (!_gAdmin) { try { _gAdmin = await isSenderAdmin(sock, remoteJid, _gs); } catch { _gAdmin = false; } }
          const handled = await handleGroupTools({
            sock, msg, jid: remoteJid, text, prefix, isGroup: !!isGroup, isAdmin: _gAdmin, sender: _gs,
          }).catch((e) => (console.warn('grouptools:', String(e?.message || e).slice(0, 120)), false));
          if (handled) return;
        }

        // --- 🛡️ ניהול קבוצה (חדש — רק מנהלים מגדירים; צפייה פתוחה לכולם) ---
        {
          const sender = msg.key.participant || (msg.key.fromMe ? 'me' : remoteJid);
          const parseOnOff = (s) => {
            const t = (s || '').trim();
            if (/^(on|הפעל|כן|פעיל)$/i.test(t)) return true;
            if (/^(off|כבה|לא|כבוי)$/i.test(t)) return false;
            return null;
          };
          const needAdmin = async () => {
            // 👑 הבעלים מנהל את הקבוצה דרך הבוט גם כשהוא עצמו לא מנהל בה
            if (isOwnerMsg(msg, remoteJid)) return true;
            try {
              if (await isSenderAdmin(sock, remoteJid, sender)) return true;
            } catch {}
            await sock.sendMessage(remoteJid, { text: `⛔ הפקודה הזו למנהלי הקבוצה בלבד.` });
            return false;
          };
          const needBotAdmin = async () => {
            try {
              if (await isBotAdmin(sock, remoteJid)) return true;
            } catch {}
            await sock.sendMessage(remoteJid, { text: `🤖 כדי לבצע זאת הבוט עצמו חייב להיות מנהל בקבוצה.\nהפוך אותו למנהל ונסה שוב.` });
            return false;
          };

          // 📊 הגדרות — צפייה פתוחה לכולם
          if (/^(הגדרות|הגדרות-ניהול|settings)$/i.test(text)) {
            const gd = gdata(remoteJid);
            const on = (v) => (v ? 'פעיל ✅' : 'כבוי');
            await sock.sendMessage(remoteJid, {
              text:
                `🛡️ *הגדרות ניהול:*\n\n` +
                `🔗 קישורים: *${on(gd.toggles.antilink)}*\n` +
                `🤬 סינון קללות: *${on(gd.toggles.anticurse)}*\n` +
                `🤖 שומר-AI: *${on(gd.toggles.aiguard)}*\n` +
                `🌊 ספאם-קשוח: *${on(gd.toggles.antispam)}*\n` +
                `🧷 הסרת סטיקרים: *${on(gd.toggles.antiSticker)}*\n` +
                `👋 ברוכים: *${on(gd.toggles.welcome)}*\n` +
                `📜 חוקים: ${gd.rules ? 'מוגדר ✅' : 'לא מוגדר'}\n` +
                `🔇 מושתקים: ${gd.muted.length}\n` +
                `⚠️ מוזהרים: ${Object.keys(gd.warns || {}).length}\n\n` +
                `_שינוי — מנהלים בלבד (${prefix}מנהלים לעזרה)_`,
            });
            return;
          }

          // 🔗 קישורים on/off
          {
            const m = text.match(/^(קישורים|אנטי-קישורים|antilink)\s*[:\-]?\s*(.*)$/is);
            if (m) {
              const arg = (m[2] || '').trim();
              const gd = gdata(remoteJid);
              if (!arg) {
                await sock.sendMessage(remoteJid, { text: `🔗 הסרת קישורים: *${gd.toggles.antilink ? 'פעילה ✅' : 'כבויה'}*\nכולל תמונות ברקוד עם קישורים.\n${prefix}קישורים on / off\n(מנהלים בלבד לשינוי — 3 אזהרות = הרחקה)` });
                return;
              }
              if (!(await needAdmin())) return;
              const v = parseOnOff(arg);
              if (v === null) {
                await sock.sendMessage(remoteJid, { text: `😢 כתוב: ${prefix}קישורים on / off` });
                return;
              }
              gd.toggles.antilink = v;
              saveStore();
              await sock.sendMessage(remoteJid, { text: `🔗 הסרת קישורים ${v ? 'הופעלה ✅ (כולל ברקודים! קישור = מחיקה + אזהרה)' : 'כובה'}` });
              return;
            }
          }

          // 🧷 סטיקרים on/off — הסרה + אזהרה אוטומטית
          {
            const m = text.match(/^(סטיקרים|אנטי-סטיקר|antisticker)\s*[:\-]?\s*(.*)$/is);
            if (m) {
              const arg = (m[2] || '').trim();
              const gd = gdata(remoteJid);
              if (!arg) {
                await sock.sendMessage(remoteJid, { text:
                  `🧷 הסרת סטיקרים: *${gd.toggles.antiSticker ? 'פעילה ✅' : 'כבויה'}*\n` +
                  `כשפעיל: כל סטיקר של חבר שאינו מנהל נמחק + אזהרה. 3 אזהרות = הרחקה.\n` +
                  `${prefix}סטיקרים on / off\n(מנהלים בלבד לשינוי)` });
                return;
              }
              if (!(await needAdmin())) return;
              const v = parseOnOff(arg);
              if (v === null) {
                await sock.sendMessage(remoteJid, { text: `😢 כתוב: ${prefix}סטיקרים on / off` });
                return;
              }
              gd.toggles.antiSticker = v;
              saveStore();
              await sock.sendMessage(remoteJid, { text: `🧷 הסרת סטיקרים ${v ? 'הופעלה ✅ (מחיקה + אזהרה, 3 = הרחקה)' : 'כבויה'}` });
              return;
            }
          }

          // 🤖 שומר-AI on/off — שיפוט חכם: מאשר מחיקות, סורק תמונות, לא מוחק סתם
          {
            const m = text.match(/^(שומר|שומר-ai|aiguard)\s*[:\-]?\s*(.*)$/is);
            if (m) {
              const arg = (m[2] || '').trim();
              const gd = gdata(remoteJid);
              if (!arg) {
                await sock.sendMessage(remoteJid, { text: `🤖 שומר-AI: *${gd.toggles.aiguard ? 'פעיל ✅' : 'כבוי'}*\nכשהוא פעיל: ה-AI מאשר כל מחיקה (אין טעויות), סורק תמונות (עירום/פוגעני), ותופס קללות/ספאם שהפילטרים פספסו.\n${prefix}שומר on / off\n(מנהלים בלבד לשינוי)` });
                return;
              }
              if (!(await needAdmin())) return;
              const v = parseOnOff(arg);
              if (v === null) {
                await sock.sendMessage(remoteJid, { text: `😢 כתוב: ${prefix}שומר on / off` });
                return;
              }
              gd.toggles.aiguard = v;
              saveStore();
              await sock.sendMessage(remoteJid, { text: `🤖 שומר-AI ${v ? 'הופעל ✅ (מחיקות חכמות בלבד!)' : 'כובה'}` });
              return;
            }
          }

          // 🔗 דומיינים מותרים (רשימה לבנה כשהאנטי-לינק פעיל)
          {
            const m = text.match(/^(קישורים-מותרים|לינקים-מותרים|linkallow)\s*[:\-]?\s*([\s\S]+)?$/is);
            if (m) {
              const arg = (m[2] || '').trim();
              const gd = gdata(remoteJid);
              if (!arg) {
                await sock.sendMessage(remoteJid, { text: `🔗 *דומיינים מותרים:* ${gd.linkAllow.length ? gd.linkAllow.join(', ') : '— (הכל נחסם)'}\n${prefix}קישורים-מותרים youtube.com, facebook.com\n${prefix}קישורים-מותרים נקה` });
                return;
              }
              if (!(await needAdmin())) return;
              if (/^(נקה|נקי|clear|off)$/i.test(arg)) {
                gd.linkAllow = [];
              } else {
                gd.linkAllow = arg.split(/[,|\s]+/).map((d) => d.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].trim()).filter((d) => d.includes('.')).slice(0, 30);
              }
              saveStore();
              await sock.sendMessage(remoteJid, { text: `🔗 *דומיינים מותרים:* ${gd.linkAllow.length ? gd.linkAllow.join(', ') : '— (הכל נחסם)'}` });
              return;
            }
          }

          // 🤬 קללות on/off + רשימת מילים
          {
            const m = text.match(/^(קללות|אנטי-קללות|סינון-קללות)\s*[:\-]?\s*(.*)$/is);
            if (m) {
              const arg = (m[2] || '').trim();
              const gd = gdata(remoteJid);
              if (!arg) {
                await sock.sendMessage(remoteJid, { text: `🤬 סינון קללות: *${gd.toggles.anticurse ? 'פעיל ✅' : 'כבוי'}*\n${prefix}קללות on / off` });
                return;
              }
              if (!(await needAdmin())) return;
              const v = parseOnOff(arg);
              if (v === null) {
                await sock.sendMessage(remoteJid, { text: `😢 כתוב: ${prefix}קללות on / off` });
                return;
              }
              gd.toggles.anticurse = v;
              saveStore();
              await sock.sendMessage(remoteJid, { text: `🤬 סינון קללות ${v ? 'הופעל ✅' : 'כובה'}` });
              return;
            }
          }
          {
            const m = text.match(/^(מילה-אסורה|הוסף-מילה)(?=\s|:|-|$)\s*[:\-]?\s*(.*)$/is);
            if (m) {
              const w = cleanCurseWord(m[2] || '');
              if (!w) {
                await sock.sendMessage(remoteJid, { text: `🤬 כתוב: ${prefix}מילה-אסורה <מילה>\nדוגמה: ${prefix}מילה-אסורה ספאם` });
                return;
              }
              if (!(await needAdmin())) return;
              const gd = gdata(remoteJid);
              gd.curseExtra = (gd.curseExtra || []).map((x) => cleanCurseWord(x)).filter(Boolean);
              if (!gd.curseExtra.includes(w)) {
                gd.curseExtra.push(w);
                saveStore();
              }
              const works = hasCurse(`בדיקה ${w} בדיקה`, gd.curseExtra);
              await sock.sendMessage(remoteJid, { text: `🤬 "${w}" נוספה לרשימה האסורה ${works ? '✅ (נבדק)' : '⚠️ (לא זוהתה)'}` });
              return;
            }
          }
          {
            const m = text.match(/^(מחק-מילה)(?=\s|:|-|$)\s*[:\-]?\s*(.*)$/is);
            if (m) {
              const w = (m[2] || '').trim();
              if (!w) {
                await sock.sendMessage(remoteJid, { text: `🤬 כתוב: ${prefix}מחק-מילה <מילה>` });
                return;
              }
              if (!(await needAdmin())) return;
              const gd = gdata(remoteJid);
              const target = cleanCurseWord(w);
              gd.curseExtra = (gd.curseExtra || []).filter((x) => cleanCurseWord(x) !== target);
              saveStore();
              await sock.sendMessage(remoteJid, { text: `🤬 "${target || w}" הוסרה מהרשימה.` });
              return;
            }
          }
          if (/^(מילים-אסורות|רשימה-אסורה)$/i.test(text)) {
            const gd = gdata(remoteJid);
            const extra = (gd.curseExtra || []).map((x) => cleanCurseWord(x)).filter(Boolean);
            await sock.sendMessage(remoteJid, {
              text: extra.length
                ? `🤬 *מילים אסורות נוספות:*\n• ${extra.join('\n• ')}\n\n(יש גם רשימת בסיס מובנית)`
                : `🤬 אין מילים נוספות — פעיל סינון בסיס מובנה.\nהוספה: ${prefix}מילה-אסורה <מילה> (מנהלים)`,
            });
            return;
          }

          // 🌊 ספאם-קשוח on/off
          {
            const m = text.match(/^(ספאם-קשוח|אנטי-ספאם)\s*[:\-]?\s*(.*)$/is);
            if (m) {
              const arg = (m[2] || '').trim();
              const gd = gdata(remoteJid);
              if (!arg) {
                await sock.sendMessage(remoteJid, { text: `🌊 ספאם-קשוח: *${gd.toggles.antispam ? 'פעיל ✅ (הצפות נמחקות, 3 אזהרות = הרחקה)' : 'כבוי'}*\n${prefix}ספאם-קשוח on / off` });
                return;
              }
              if (!(await needAdmin())) return;
              const v = parseOnOff(arg);
              if (v === null) {
                await sock.sendMessage(remoteJid, { text: `😢 כתוב: ${prefix}ספאם-קשוח on / off` });
                return;
              }
              gd.toggles.antispam = v;
              saveStore();
              await sock.sendMessage(remoteJid, { text: `🌊 ספאם-קשוח ${v ? 'הופעל ✅' : 'כובה'}` });
              return;
            }
          }

          // 👋 ברוכים on/off [טקסט] — מקבל גם "ברוכים הבאים" עם רווח
          {
            const t = text.replace(/^ברוכים הבאים(?=\s|:|$)/i, 'ברוכים');
            const m = t.match(/^(ברוכים-הבאים|ברוכים|welcome)\s*[:\-]?\s*(on|off|הפעל|כבה|כן|לא)?\s*([\s\S]*)$/i);
            if (m && (/^(ברוכים-הבאים|ברוכים|welcome)$/i.test(t.split(/\s+/)[0]))) {
              const opt = (m[2] || '').trim();
              const custom = (m[3] || '').trim().slice(0, 800);
              const gd = gdata(remoteJid);
              if (!opt && !custom) {
                await sock.sendMessage(remoteJid, {
                  text: `👋 ברוכים הבאים: *${gd.toggles.welcome ? 'פעיל ✅' : 'כבוי'}*\nנוכחי: "${gd.welcomeText.slice(0, 120)}"\n\n${prefix}ברוכים on [טקסט עם {שם} {קבוצה} {פקודות}]\n${prefix}ברוכים off`,
                });
                return;
              }
              if (!(await needAdmin())) return;
              if (opt) {
                const v = parseOnOff(opt);
                gd.toggles.welcome = !!v;
                if (custom) gd.welcomeText = custom;
                saveStore();
                await sock.sendMessage(remoteJid, { text: gd.toggles.welcome ? `👋 ברוכים הבאים הופעל ✅\n"${gd.welcomeText.slice(0, 150)}"` : `👋 ברוכים הבאים כובה.` });
                return;
              }
              if (custom) {
                gd.welcomeText = custom;
                gd.toggles.welcome = true;
                saveStore();
                await sock.sendMessage(remoteJid, { text: `👋 הטקסט נשמר והופעל ✅\n"${custom.slice(0, 150)}"` });
                return;
              }
            }
          }

          // 👋 בדיקת ברכה (מנהלים) — שולח אליך את הברכה כמו שמצטרף היה מקבל
          {
            if (/^(ברוכים-טסט|ברוכים-בדיקה|welcome-test)$/i.test(text)) {
              if (!(await needAdmin())) return;
              const gd = gdata(remoteJid);
              const me = msg.key.participant || (msg.key.fromMe ? 'me' : remoteJid);
              const myName = (msg.pushName || gd.names[me] || '').split(' ')[0] || 'חבר חדש';
              let groupName = '';
              try {
                groupName = (await sock.groupMetadata(remoteJid))?.subject || '';
              } catch {}
              let msg2 = buildWelcome(gd.welcomeText, myName, groupName);
              if (gd.rules) msg2 += `\n\n📜 *חוקי הקבוצה:*\n${gd.rules.slice(0, 400)}`;
              await sock.sendMessage(remoteJid, { text: `🧪 *תצוגה מקדימה (ברוכים ${gd.toggles.welcome ? 'פעיל ✅' : 'כבוי ⛔'}):*\n\n${msg2}`, mentions: [me] });
              return;
            }
          }

          // 📜 חוקים — צפייה לכולם, קביעה למנהלים
          {
            const m = text.match(/^(חוקים|rules)\s*[:\-]?\s*([\s\S]*)$/i);
            if (m) {
              const arg = (m[2] || '').trim().slice(0, 800);
              const gd = gdata(remoteJid);
              if (!arg) {
                await sock.sendMessage(remoteJid, { text: gd.rules ? `📜 *חוקי הקבוצה:*\n\n${gd.rules}` : `📜 אין חוקים מוגדרים.\nמנהל יכול לקבוע: ${prefix}חוקים <טקסט>` });
                return;
              }
              if (!(await needAdmin())) return;
              if (/^(נקה|בטל|מחק)$/i.test(arg)) {
                gd.rules = '';
                saveStore();
                await sock.sendMessage(remoteJid, { text: `📜 החוקים נמחקו.` });
                return;
              }
              gd.rules = arg;
              saveStore();
              await sock.sendMessage(remoteJid, { text: `📜 החוקים נשמרו ✅\n\n${arg.slice(0, 300)}` });
              return;
            }
          }

          // 📣 תייג כולם — מנהלים בלבד
          {
            const m = text.match(/^(תייג|כולם|tagall)\s*[:\-]?\s*([\s\S]*)$/i);
            if (m) {
              if (!(await needAdmin())) return;
              const custom = (m[2] || '').trim().slice(0, 300) || '📣 כולם להתפקד!';
              try {
                const meta = await sock.groupMetadata(remoteJid);
                const parts = (meta.participants || []).slice(0, 100);
                let out = `${custom}\n\n`;
                const mentions = [];
                for (const p of parts) {
                  out += `@${String(p.id).split('@')[0]} `;
                  mentions.push(p.id);
                }
                await sock.sendMessage(remoteJid, { text: out.trim().slice(0, 3000), mentions });
              } catch {
                await sock.sendMessage(remoteJid, { text: '😢 התיוג נכשל. נסה שוב.' });
              }
              return;
            }
          }

          // ⚠️ אזהרה — מנהלים (בתגובה או תיוג)
          {
            const m = text.match(/^(אזהרה|אזהרות-הוסף)(?=\s|:|-|@|$)/i);
            if (m) {
              if (!(await needAdmin())) return;
              const raw = extractTarget(msg);
              if (!raw) {
                await sock.sendMessage(remoteJid, { text: `⚠️ כתוב בתגובה להודעה או עם תיוג:\n${prefix}אזהרה @משתמש` });
                return;
              }
              const target = await resolveCanonical(sock, remoteJid, raw);
              const gd = gdata(remoteJid);
              mergeWarnAlias(gd, target, raw);
              const n = addWarn(gd, target);
              saveStore();
              if (n >= 3) {
                clearWarns(gd, target);
                saveStore();
                const res = await kickParticipant(sock, remoteJid, target);
                await sock.sendMessage(remoteJid, {
                  text: res.ok ? `🦵 @${String(target).split('@')[0]} הורחק לאחר 3 אזהרות.` : `⚠️ @${String(target).split('@')[0]} הגיע ל-3 אזהרות — ההרחקה נכשלה (${res.error || 'ודא שהבוט מנהל'}).`,
                  mentions: [target],
                });
              } else {
                await sock.sendMessage(remoteJid, { text: `⚠️ אזהרה ${n}/3 ל-@${String(target).split('@')[0]}`, mentions: [target] });
              }
              return;
            }
          }
          if (/^(אזהרות)(?=\s|:|-|@|$)/i.test(text)) {
            const gd = gdata(remoteJid);
            const raw = extractTarget(msg);
            if (raw) {
              const target = await resolveCanonical(sock, remoteJid, raw);
              await sock.sendMessage(remoteJid, { text: `⚠️ ל-@${String(target).split('@')[0]} יש *${getWarns(gd, target)}* אזהרות.`, mentions: [target] });
              return;
            }
            const entries = Object.entries(gd.warns || {});
            if (!entries.length) {
              await sock.sendMessage(remoteJid, { text: '⚠️ אין מוזהרים כרגע. ✅' });
            } else {
              let out = '⚠️ *מוזהרים:*\n\n';
              entries.slice(0, 20).forEach(([u, n]) => { out += `• @${String(u).split('@')[0]} — ${n}/3\n`; });
              await sock.sendMessage(remoteJid, { text: out.trim(), mentions: entries.map(([u]) => u).slice(0, 20) });
            }
            return;
          }
          {
            const m = text.match(/^(נקה-אזהרות|נקה-אזהרה)(?=\s|:|-|@|$)/i);
            if (m) {
              if (!(await needAdmin())) return;
              const raw = extractTarget(msg);
              if (!raw) {
                await sock.sendMessage(remoteJid, { text: `⚠️ כתוב בתגובה או עם תיוג:\n${prefix}נקה-אזהרות @משתמש` });
                return;
              }
              const target = await resolveCanonical(sock, remoteJid, raw);
              clearWarnsAll(gdata(remoteJid), target, raw);
              saveStore();
              await sock.sendMessage(remoteJid, { text: `⚠️ האזהרות של @${String(target).split('@')[0]} אופסו ✅`, mentions: [target] });
              return;
            }
          }

          // 🔇 השתק / שחרר / מושתקים — מנהלים
          {
            const m = text.match(/^(השתק|שחרר|mute|unmute)(?=\s|:|-|@|$)/i);
            if (m) {
              if (!(await needAdmin())) return;
              const raw = extractTarget(msg);
              if (!raw) {
                await sock.sendMessage(remoteJid, { text: `🔇 כתוב בתגובה להודעה או עם תיוג:\n${prefix}${m[1]} @משתמש` });
                return;
              }
              const target = await resolveCanonical(sock, remoteJid, raw);
              if (!target) {
                await sock.sendMessage(remoteJid, { text: `🔇 כתוב בתגובה להודעה או עם תיוג:\n${prefix}${m[1]} @משתמש` });
                return;
              }
              const gd = gdata(remoteJid);
              if (/^(השתק|mute)$/i.test(m[1])) {
                muteUser(gd, target);
                saveStore();
                await sock.sendMessage(remoteJid, { text: `🔇 @${String(target).split('@')[0]} הושתק (הודעותיו יימחקו) ✅`, mentions: [target] });
              } else {
                unmuteUser(gd, target);
                saveStore();
                await sock.sendMessage(remoteJid, { text: `🔊 @${String(target).split('@')[0]} שוחרר ✅`, mentions: [target] });
              }
              return;
            }
          }
          if (/^(מושתקים)$/i.test(text)) {
            const gd = gdata(remoteJid);
            if (!gd.muted.length) {
              await sock.sendMessage(remoteJid, { text: '🔊 אין מושתקים. ✅' });
            } else {
              await sock.sendMessage(remoteJid, {
                text: `🔇 *מושתקים (${gd.muted.length}):*\n${gd.muted.map((u) => `• @${String(u).split('@')[0]}`).join('\n')}`,
                mentions: gd.muted.slice(0, 20),
              });
            }
            return;
          }

          // 🦵 קיק / קדם / הורד-ניהול — מנהלים + בוט-מנהל
          {
            const m = text.match(/^(קיק|הרחק|kick)(?=\s|:|-|@|$)/i);
            if (m) {
              if (!(await needAdmin())) return;
              if (!(await needBotAdmin())) return;
              const raw = extractTarget(msg);
              if (!raw) {
                await sock.sendMessage(remoteJid, { text: `🦵 כתוב בתגובה להודעה או עם תיוג:\n${prefix}קיק @משתמש` });
                return;
              }
              const target = await resolveCanonical(sock, remoteJid, raw);
              try {
                if (await isSenderAdmin(sock, remoteJid, target)) {
                  await sock.sendMessage(remoteJid, { text: `😢 לא מרחיק מנהל אחר — הורד לו ניהול קודם.` });
                  return;
                }
                const res = await kickParticipant(sock, remoteJid, target);
                await sock.sendMessage(remoteJid, { text: res.ok ? `🦵 @${String(target).split('@')[0]} הורחק מהקבוצה.` : `😢 ההרחקה נכשלה (${res.error || 'שגיאה'}).` });
              } catch {
                await sock.sendMessage(remoteJid, { text: '😢 ההרחקה נכשלה.' });
              }
              return;
            }
          }
          {
            const m = text.match(/^(קדם|promote)(?=\s|:|-|@|$)/i);
            if (m) {
              if (!(await needAdmin())) return;
              if (!(await needBotAdmin())) return;
              const raw = extractTarget(msg);
              if (!raw) {
                await sock.sendMessage(remoteJid, { text: `⬆️ כתוב בתגובה או עם תיוג:\n${prefix}קדם @משתמש` });
                return;
              }
              const target = await resolveCanonical(sock, remoteJid, raw);
              if (!target) {
                await sock.sendMessage(remoteJid, { text: `⬆️ כתוב בתגובה או עם תיוג:\n${prefix}קדם @משתמש` });
                return;
              }
              try {
                await sock.groupParticipantsUpdate(remoteJid, [target], 'promote');
                invalidateMeta(remoteJid);
                await sock.sendMessage(remoteJid, { text: `⬆️ @${String(target).split('@')[0]} קודם למנהל ✅`, mentions: [target] });
              } catch {
                await sock.sendMessage(remoteJid, { text: '😢 הקידום נכשל.' });
              }
              return;
            }
          }
          {
            const m = text.match(/^(הורד-ניהול|הסר-ניהול|demote)(?=\s|:|-|@|$)/i);
            if (m) {
              if (!(await needAdmin())) return;
              if (!(await needBotAdmin())) return;
              const raw = extractTarget(msg);
              if (!raw) {
                await sock.sendMessage(remoteJid, { text: `⬇️ כתוב בתגובה או עם תיוג:\n${prefix}הורד-ניהול @משתמש` });
                return;
              }
              const target = await resolveCanonical(sock, remoteJid, raw);
              if (!target) {
                await sock.sendMessage(remoteJid, { text: `⬇️ כתוב בתגובה או עם תיוג:\n${prefix}הורד-ניהול @משתמש` });
                return;
              }
              try {
                await sock.groupParticipantsUpdate(remoteJid, [target], 'demote');
                invalidateMeta(remoteJid);
                await sock.sendMessage(remoteJid, { text: `⬇️ הניהול של @${String(target).split('@')[0]} הוסר.` });
              } catch {
                await sock.sendMessage(remoteJid, { text: '😢 ההסרה נכשלה.' });
              }
              return;
            }
          }

          // 🔒 נעל / פתח — מנהלים + בוט-מנהל
          {
            const m = text.match(/^(נעל|נעילה|lock|פתח|פתיחה|unlock)\s*$/i);
            if (m) {
              if (!(await needAdmin())) return;
              if (!(await needBotAdmin())) return;
              const lock = /^(נעל|נעילה|lock)$/i.test(m[1]);
              try {
                await sock.groupSettingUpdate(remoteJid, lock ? 'announcement' : 'not_announced');
                await sock.sendMessage(remoteJid, { text: lock ? `🔒 הקבוצה ננעלה — רק מנהלים יכולים לכתוב ✅` : `🔓 הקבוצה נפתחה — כולם יכולים לכתוב ✅` });
              } catch {
                await sock.sendMessage(remoteJid, { text: '😢 הפעולה נכשלה.' });
              }
              return;
            }
          }

          // ✏️ שם / תיאור — מנהלים + בוט-מנהל (הארוך קודם כדי ש"שם-קבוצה" לא ייחתך)
          {
            const m = text.match(/^(שם-קבוצה|שם)(?=\s|:|-|$)\s*[:\-]?\s*(.*)$/is);
            if (m) {
              const name = (m[2] || '').trim().slice(0, 100);
              if (!name) {
                await sock.sendMessage(remoteJid, { text: `✏️ כתוב: ${prefix}שם <שם חדש לקבוצה>\nדוגמה: ${prefix}שם הקבוצה הכי טובה` });
                return;
              }
              if (!(await needAdmin())) return;
              if (!(await needBotAdmin())) return;
              try {
                await sock.groupUpdateSubject(remoteJid, name);
                await sock.sendMessage(remoteJid, { text: `✏️ שם הקבוצה שונה ל: "${name}" ✅` });
              } catch {
                await sock.sendMessage(remoteJid, { text: '😢 שינוי השם נכשל.' });
              }
              return;
            }
          }
          {
            const m = text.match(/^(תיאור-קבוצה|תיאור)(?=\s|:|-|$)\s*[:\-]?\s*(.*)$/is);
            if (m) {
              const desc = (m[2] || '').trim().slice(0, 500);
              if (!desc) {
                await sock.sendMessage(remoteJid, { text: `✏️ כתוב: ${prefix}תיאור <תיאור חדש לקבוצה>` });
                return;
              }
              if (!(await needAdmin())) return;
              if (!(await needBotAdmin())) return;
              try {
                await sock.groupUpdateDescription(remoteJid, desc);
                await sock.sendMessage(remoteJid, { text: `✏️ התיאור עודכן ✅` });
              } catch {
                await sock.sendMessage(remoteJid, { text: '😢 עדכון התיאור נכשל.' });
              }
              return;
            }
          }

          // 🧹 מחק (בתגובה) — מנהלים + בוט-מנהל
          if (/^(מחק|מחק-הודעה|delete)$/i.test(text)) {
            if (!(await needAdmin())) return;
            if (!(await needBotAdmin())) return;
            const ctx = msg.message?.extendedTextMessage?.contextInfo;
            if (!ctx?.stanzaId) {
              await sock.sendMessage(remoteJid, { text: `🧹 הגב להודעה שברצונך למחוק וכתוב:\n${prefix}מחק` });
              return;
            }
            try {
              await sock.sendMessage(remoteJid, {
                delete: {
                  remoteJid,
                  fromMe: false,
                  id: ctx.stanzaId,
                  participant: ctx.participant,
                },
              });
            } catch {
              await sock.sendMessage(remoteJid, { text: '😢 המחיקה נכשלה (אולי הודעה ישנה מדי).' });
            }
            return;
          }

          // 👑 מנהלים-רשימה — פתוח לכולם
          if (/^(מנהלים-רשימה|רשימת-מנהלים)$/i.test(text)) {
            try {
              const admins = await listAdmins(sock, remoteJid);
              if (!admins.length) {
                await sock.sendMessage(remoteJid, { text: '👑 לא נמצאו מנהלים.' });
              } else {
                let out = '👑 *מנהלי הקבוצה:*\n\n';
                const mentions = [];
                admins.forEach((p) => {
                  out += `• @${String(p.id).split('@')[0]}${p.admin === 'superadmin' ? ' (יוצר 👑)' : ''}\n`;
                  mentions.push(p.id);
                });
                await sock.sendMessage(remoteJid, { text: out.trim(), mentions });
              }
            } catch {
              await sock.sendMessage(remoteJid, { text: '😢 לא הצלחתי לשלוף מנהלים.' });
            }
            return;
          }
        }


        // --- 🧠 ניהול מצב עוזר AI לקבוצה (בעלים / מנהל קבוצה) ---
        if (isGroup) {
          const am = text.match(/^עוזר-(הפעל|כבה|מצב)$/);
          if (am) {
            const sender = msg.key.participant || remoteJid;
            if (am[1] === 'מצב') {
              await sock.sendMessage(remoteJid, { text: isAssistantGroup(remoteJid) ? '🧠 מצב עוזר AI *פעיל* בקבוצה הזו.' : '💤 מצב עוזר AI כבוי בקבוצה הזו.' });
              return;
            }
            if (!isOwnerMsg(msg, remoteJid) && !(await isSenderAdmin(sock, remoteJid, sender))) {
              await sock.sendMessage(remoteJid, { text: '⛔ רק מנהלי הקבוצה או הבעלים.' });
              return;
            }
            setAssistantGroup(remoteJid, am[1] === 'הפעל');
            await sock.sendMessage(remoteJid, { text: am[1] === 'הפעל'
              ? '🧠 *מצב עוזר AI הופעל!*\n• קישור יוטיוב או בקשת שיר/סרטון — אוריד לבד.\n• לכל דבר אחר — קראו לי "מולטי" / תייגו / הגיבו לי, בלי !.\n• אפשר לבקש גם טבלאות, סיכומים, תרגומים ועוד.'
              : '💤 מצב עוזר AI כבוי. חוזרים לעבוד עם ! ותיוג.' });
            return;
          }
        }

        // --- 🔍 חיפוש גוגל ---
        {
          const gm = text.match(/^(?:גוגל|google)(?:\s+([\s\S]+))?$/i);
          if (gm) {
            const qq = (gm[1] || '').trim() || quotedText;
            if (!qq) {
              await sock.sendMessage(remoteJid, { text: `🔍 מה לחפש בגוגל? למשל: ${prefix}גוגל מתי נגמרת חנוכה השנה` });
              return;
            }
            ack(sock, msg, '⏳');
            await sendTyping(sock, remoteJid, 1500);
            try {
              await sock.sendMessage(remoteJid, { text: await searchWeb(qq) });
              ack(sock, msg, '✅');
            } catch {
              await sock.sendMessage(remoteJid, { text: `😕 החיפוש נכשל. נסו שוב:\nhttps://www.google.com/search?q=${encodeURIComponent(qq)}` });
            }
            return;
          }
        }

        // --- 📊 טבלה (תמונה) ---
        {
          const tm = text.match(/^טבלה(?:\s+([\s\S]+))?$/);
          if (tm) {
            const reqTxt = (tm[1] || '').trim() || quotedText;
            if (!reqTxt) {
              await sock.sendMessage(remoteJid, { text: `📊 כתבו מה לשים בטבלה, למשל:\n• ${prefix}טבלה השוואה בין iPhone ל-Samsung\n• מולטי, תארגן בטבלה מי מביא מה למסיבה` });
              return;
            }
            ack(sock, msg, '⏳');
            await sendTyping(sock, remoteJid, 1500);
            try {
              await sendTableReply(sock, remoteJid, reqTxt, [quotedText && `הודעה מצוטטת: ${quotedText}`, getThreadContext()].filter(Boolean).join('\n\n'));
              ack(sock, msg, '✅');
            } catch (e) {
              console.warn('table build fail:', String(e?.message || '').slice(0, 100));
              await sock.sendMessage(remoteJid, { text: '😕 לא הצלחתי לבנות טבלה מזה. נסו לנסח עם פרטים (עמודות/נושא).' });
            }
            return;
          }
        }

        // --- צ'אט AI מפורש ---
        {
          const m = text.match(/^(שאל|ai|gpt|צ['׳]אט|בוט)\s*[:\-]?\s*(.+)?$/is);
          if (m) {
            const q = (m[2] || '').trim();
            if (!q) {
              await sock.sendMessage(remoteJid, { text:
                `💬 *צ'אט חכם — איך משתמשים?*\n\n` +
                `כתוב: ${prefix}שאל ואחריו כל שאלה — הבוט עונה בעברית עם AI.\n` +
                `אפשר לשאול על כל נושא: הסברים, רעיונות, מתכונים, עזרה בלימודים ועוד.\n\n` +
                `📌 *דוגמאות:*\n` +
                `• ${prefix}שאל מה ההבדל בין חור שחור לחור תולעת?\n` +
                `• ${prefix}שאל תן לי רעיון למתנה לאמא\n` +
                `• ${prefix}שאל איך מכינים פנקייק?` });
              return;
            }
            {
              const _snd = msg.key.participant || (msg.key.fromMe ? 'me' : remoteJid);
              if (!(await checkFreeQuota(sock, remoteJid, _snd, msg.key.fromMe, isGroup))) return;
            }
            await sendTyping(sock, remoteJid, 1200);
            const history = chatHistory.get(remoteJid) || [];
            const ans = (await aiChat(q, {
              history,
              sender: msg.pushName || '',
              quoted: quotedText,
              thread: getThreadContext(),
              persona: gdata(remoteJid).personality || '',
            extraSystem: assistantContext(remoteJid),
            })) || '';
            if (!ans) return; // כשל AI — שותקים
            pushHistory(remoteJid, 'user', q, msg.pushName || '');
            pushHistory(remoteJid, 'assistant', ans);
            await sock.sendMessage(remoteJid, { text: ans });
            return;
          }
        }

        // --- תרגום אוטומטי לאנגלית (אם הופעל) ---
        if (gdata(remoteJid).toggles.autoTranslate && !usedPrefix && !mentioned &&
            rawText && rawText.length > 8 && !/[\u0590-\u05FF]/.test(rawText) && !msg.key.fromMe) {
          try {
            await sock.sendMessage(remoteJid, { text: `🌍 *תרגום אוטומטי:*\n${await translateText(rawText, 'he')}` });
          } catch {}
          return;
        }

        // --- ברירת מחדל ---
        // בפרטי (או עם קידומת/תיוג בקבוצה): כל טקסט חופשי = צ'אט AI
        // בקבוצה בלי קידומת כבר סיננו למעלה, אז לכאן מגיעים רק עם prefix/mention.
        if (text.length >= 1) {
          // אם זה נראה כמו שם סרט קצר בלי פקודה? נשאיר ל-AI, והוא ידריך.
          {
            const _snd = msg.key.participant || (msg.key.fromMe ? 'me' : remoteJid);
            if (!(await checkFreeQuota(sock, remoteJid, _snd, msg.key.fromMe, isGroup))) return;
          }
          await sendTyping(sock, remoteJid, 1000);
          const history = chatHistory.get(remoteJid) || [];
          const ans = (await aiChat(text, {
            history,
            sender: msg.pushName || '',
            quoted: quotedText,
            thread: getThreadContext(),
            intent: aiIntent,
            persona: gdata(remoteJid).personality || '',
            extraSystem: assistantContext(remoteJid),
          })) || '';
          if (!ans) return; // כשל AI — שותקים
          pushHistory(remoteJid, 'user', text, msg.pushName || '');
          pushHistory(remoteJid, 'assistant', ans);
          await sock.sendMessage(remoteJid, { text: ans });
        }
      } catch (e) {
        console.error('שגיאה בהודעה:', e);
      }
}

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    try {
      const _fm = (messages || []).filter((m) => m?.key?.fromMe).length;
      if (_fm || type !== 'notify') console.log(`📡 upsert: type=${type} total=${(messages || []).length} fromMe=${_fm}`);
    } catch {}
    let list = messages || [];
    if (type !== 'notify') {
      // הודעות עצמיות מהטלפון (החשבון של הבוט) מגיעות לפעמים כ-append ולא כ-notify.
      // מקבלים רק הודעות עצמיות טריות (90 שניות) — למנוע עיבוד-מחדש של היסטוריה ישנה.
      const now = Math.floor(Date.now() / 1000);
      list = list.filter((m) => m?.key?.fromMe && Number(m.messageTimestamp || 0) > now - 90);
      if (!list.length) return;
      console.log(`📩 fromMe-append: ${list.length} הודעות עצמיות טריות`);
    }
    const botJid = sock.user?.id?.split(':')[0] + '@s.whatsapp.net';

    for (const msg of list) {
      { const _id = `${msg?.key?.remoteJid}|${msg?.key?.id}`; if (msg?.key?.id) { if (seenMsgIds.has(_id)) continue; seenMsgIds.add(_id); if (seenMsgIds.size > 3000) seenMsgIds.delete(seenMsgIds.values().next().value); } }
      // 🗄️ קבוצת ארכיון: שומרים בלבד — בלי תגובה, בלי פקודות, בלי העברה לבוטים
      if (isArchiveGroup(msg?.key?.remoteJid)) { archiveMessage(msg); continue; }
      forwardGroupToBots(sock, msg).catch((e) => console.warn('🌉 group→bot:', String(e?.message || '').slice(0, 120)));
      // 📣 קבוצת פרסום: הודעה של הבעלים/מנהל בקבוצת-מקור מופצת לכל קבוצות היעד (מרווח קבוע בין שליחות)
      publishFromGroup(sock, msg, {
        prefix: config.BOT_PREFIX,
        isBotSent: (m) => botSentIds.has(m?.key?.id),
        allowed: async (m, jid) => {
          if (isOwnerMsg(m, jid)) return true;
          try { return await isSenderAdmin(sock, jid, m.key.participant || jid); } catch { return false; }
        },
      }).catch((e) => console.warn('📣 publish:', String(e?.message || '').slice(0, 120)));
      // 📝 רישום לסטטוס: הודעה בפרטי לבוט = נרשם (עם הגנות ספאם; ראה status-signup.js)
      handleStatusSignup(sock, msg).catch((e) => console.warn('📝 status-signup:', String(e?.message || '').slice(0, 120)));
      // מעבדים במקביל — כל הודעה בהקשר תיוג משלה (דיוק מלא גם בעומס)
      const mj = (msg && msg.key && msg.key.remoteJid) || 'none';
      const ms = (msg && msg.key && (msg.key.participant || (msg.key.fromMe ? 'me' : mj))) || '';
      tagALS.run({ sender: ms, jid: mj, at: Date.now(), used: false }, () => {
        handleChatMessage(sock, botJid, msg).catch((e) => console.error('שגיאה בהודעה מקבילית:', (e && e.message) || e));
      });
    }
  });
}

// 🔒 מופע יחיד לכל סשן וואטסאפ: שני תהליכים על אותו סשן = כל הודעה מקבלת שתי תשובות
{
  const lockFile = `${config.AUTH_DIR.replace(/\/$/, '')}.lock`;
  let other = 0;
  try { other = Number(fs.readFileSync(lockFile, 'utf-8')) || 0; } catch {}
  let alive = false;
  if (other && other !== process.pid) {
    try { process.kill(other, 0); alive = /index\.js/.test(fs.readFileSync(`/proc/${other}/cmdline`, 'utf-8')); } catch {}
  }
  if (alive) { console.error(`⛔ הבוט כבר רץ (pid ${other}) על ${config.AUTH_DIR} — יוצא כדי למנוע תשובות כפולות.`); process.exit(1); }
  fs.writeFileSync(lockFile, String(process.pid));
  process.on('exit', () => { try { if (Number(fs.readFileSync(lockFile, 'utf-8')) === process.pid) fs.rmSync(lockFile); } catch {} });
}

start();

/* ---------- 🌉 ממסר מקומי: טלגרם/שרת → בוט וואטסאפ (0503651436) → Instinct וחזרה ----------
   איך זה עובד בוואטסאפ: requestInstinct שולח את הפרומפט ל-+16508702892 דרך תור FIFO,
   ומחכה שהתמונה תחזור בהודעה — אותו מסלול בדיוק משמש כאן, רק המבקש הוא HTTP מקומי.
   מאזין על 127.0.0.1 בלבד + סוד (x-relay-secret). */
{
  const SECRET = (process.env.RELAY_SECRET || '').trim();
  const PORT = Number(process.env.RELAY_PORT || 3888);
  if (SECRET) {
    const srv = http.createServer((req, res) => {
      if (req.headers['x-relay-secret'] !== SECRET) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end('{"ok":false}');
        return;
      }
      const u = new URL(req.url || '/', 'http://x');
      if (u.pathname === '/api/relay-health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, connected: !!activeSock }));
        return;
      }
      if (u.pathname === '/api/relay-image' && req.method === 'POST') {
        let body = '';
        req.on('data', (c) => { body += c; if (body.length > 5000) req.destroy(); });
        req.on('end', async () => {
          try {
            const { prompt } = JSON.parse(body || '{}');
            if (!prompt || String(prompt).trim().length < 2) throw new Error('empty');
            if (!activeSock) throw new Error('offline');
            const buf = await Promise.race([
              requestInstinct(activeSock, String(prompt).slice(0, 1000), 'tg-relay'),
              new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 240000)),
            ]);
            if (!buf || buf.length < 5000) throw new Error('empty');
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, image: buf.toString('base64') }));
          } catch (e) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: String((e && e.message) || '').slice(0, 100) }));
          }
        });
        return;
      }
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end('{"ok":false}');
    });
    srv.listen(PORT, '127.0.0.1', () => console.log(`🌉 ממסר מקומי: http://127.0.0.1:${PORT}`));
  }
}
