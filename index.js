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
import { chatAI, CREATOR_Q, CREATOR_LINE as AI_CREATOR_LINE } from './ai-chat.js';
import { generateImage } from './ai-image.js';
import { searchYouTube, formatMediaResults, rankVideos } from './media-search.js';
import { buildSongClip, fetchSongAssets } from './song-clip.js';
import { sendSoundSticker, audioToOpus } from './sound-sticker.js';
import sharp from 'sharp';
import { STYLES as SONG_STYLES, renderStyle, renderCollage, styleById } from './song-styles.js';
import { detectIntent, noteRequest, topSongs, renderWeeklyTop, renderMystery, renderVoiceCard, avatarSquare, pickSeed, answerMatches } from './song-extras.js';
import { toStickerBuffer } from './sticker-utils.js';
import { EdgeTTS } from 'node-edge-tts';
import { listStickers, addSticker, setLabel, stickerBuffer, pickSticker, findByMsgId } from './sticker-library.js';



import { sendAdNow, adsStatus, saveAdsConfig } from './ads.js';
import { dealsTick, sendDealNow, handleDealsCommand, isDealTarget, refreshLiveGroups } from './deals.js';
import { getShabbatRange, getShabbatCitiesTimes, SHABBAT_CITIES } from './more.js';
import { renderXO, xoApply, isScrambleAnswer } from './games.js';

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { translateText, searchWeb } from './web-search.js';

import { gdata, groupJids, save as saveStore, logMessage, recentChat, addPoint, addPoints, spamCheck, mergeKnownGroups, learnPair, listLearned, forgetLearned, matchLearned, addContent, listContent, delContent, pickContent, addReminder, listReminders, removeReminder, parseReminderInput, fmtReminderTime, popDueReminders, allReminderJids, setBirthday, todayBirthdays } from './advanced.js';
import { hasBlockedLink, hasCurse, clearWarnsMatching, cleanCurseWord, isMuted, deleteMsg, isSenderAdmin, isBotAdmin, botRole, setGroupAnnounce, listAdmins, extractTarget, addWarn, getWarns, clearWarns, clearWarnsAll, mergeWarnAlias, muteUser, unmuteUser, buildWelcome, invalidateMeta, resolveCanonical, kickParticipant, getGroupMeta } from './admin.js';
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
import { publishFromGroup, publishText, isPublishGroup, isPublishTarget, isPublishContent, publishOwnerContent, addTarget, removeTarget, targetList, setPublishEnabled } from './publish.js';
import { gateSync, gateOnParticipants, gateIsMember, GATE_URL } from './gate.js';


import { normPhone } from './subs.js';
import { normalizeNaturalCommand, aiUnderstand, aiChat, KNOWN_FIRST, parseSunoRequest } from './nlp.js';
import { handleGroupTools, tickGroupTools, phishingEnabled, isSuspiciousLink } from './grouptools.js';
import { handleWallet, xpGain, xpMessage } from './wallet.js';
import { startTriviaPoll, handlePollVote, startHangman, hangmanGuess, hangmanActive, tableToWhatsAppText, triviaCountdown, expireTrivia } from './partygames.js';
import { locksTick, handleLocks } from './locks.js';
import { missionsText, claimMission, bumpMission } from './missions.js';
import { startQuoteQuiz, quizAnswer, quizActive, addGroupEvent, rsvpEvent, eventsText, whoComing, saveLink, linksText, deleteLink, extractUrl } from './social.js';
import { tournamentText, tournamentTick, setTournament, tourCfg, userGains, ensureWeek } from './tournament.js';
import { greetingsTick, greetingOn, setGreeting, setGreetingGlobal, greetingStatus } from './greetings.js';
import { captureLinks, backfillFromStore as backfillLinks, listLinks, linksCount, validateLinks, syncGroupInvites, listGroupInvites } from './linkvault.js';
import { searchContacts, matchMention, contactCard, listContacts, findByNumber, contactsCount, saveGroupJid, savedGroupJid } from './contacts.js';
import { agendaAdd, agendaText, agendaDone, agendaClear, addSuggestion, suggestionsText, voteSuggestion, inactiveText, pickMembers } from './club.js';
import { rememberFact, recallFact, forgetFact, memoryText, memoryContext, startAiQuiz, answerAiQuiz, aiQuizOf, weeklySummary, parseDelimitedTable, calcExpr, ageInfo, daysUntil, wikiSummary } from './smart.js';
import { guideText, privateMenu, backupNow, listBackups, restoreBackup, backupTick, summaryCfg, dailySummaryTick, addTempAdmin, tempAdminTick, trackTempAdminGroup, registerJoin, isNewbie, addToAlbum, albumItems, albumCount, weeklyTick } from './extras.js';
import { levelSticker, stickerInfo } from './levels.js';
import { setXpNotifier, XP_PER_LEVEL, setIdentityResolver, W, addCoinsPublic } from './wallet.js';
import { smartGuard, guardCommands } from './smartguard.js';
import { sunoHasAuth, sunoGenerate, SUNO_SETUP_HELP } from './suno-mcp.js';

const HELP_1 = `🤖 *${config.BOT_NAME} — מדריך מלא (חלק 1: AI ומדיה)*
👑 *נבנה ופותח ע"י ${config.BOT_CREATOR}* · כל הזכויות שמורות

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
 👛 *${config.BOT_PREFIX}ארנק — מטבעות 🪙 (בכל הקבוצות יחד)*
 כל 5 XP = 🪙 1 (עד 250 ביום) · עלייה ברמה = רמה × 15 · יומי/עבודה/גלגל/ליגה/אתגר.
 חנות: תואר, ⚡ XP כפול, 🛡️ מגן רצף, אימוג׳י, כרטיס הגרלה, אוכל לחיה.
 ${config.BOT_PREFIX}העבר @חבר 100 · ${config.BOT_PREFIX}בורסה 200 · ${config.BOT_PREFIX}דו-קרב @חבר 50 · ${config.BOT_PREFIX}שוד @חבר · ${config.BOT_PREFIX}עשירים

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
• הרשמה: ${config.BOT_PREFIX}נרשם · ${config.BOT_PREFIX}בטל-הרשמה · ${config.BOT_PREFIX}מי-באים

━━━━━━━━━━━━━━
🧮 *עזרים מהירים* — ${config.BOT_PREFIX}חשב 12*8 · ${config.BOT_PREFIX}גיל 14.03.1995 · ${config.BOT_PREFIX}ימים-עד 25.12 · ${config.BOT_PREFIX}מידע כדורגל
📜 *היסטוריית ארנק* — ${config.BOT_PREFIX}היסטוריה (10 התנועות האחרונות)
📋 *דוח קבוצה למנהלים* — ${config.BOT_PREFIX}דוח-קבוצה · ${config.BOT_PREFIX}פרופיל-קבוצה
🪪 *כרטיס חבר* — ${config.BOT_PREFIX}כרטיס @חבר
🔗 *קישורים שמורים* — ${config.BOT_PREFIX}שמור-קישור <כתובת> · ${config.BOT_PREFIX}קישורים

━━━━━━━━━━━━━━
🏆 *היכל תהילה* — ${config.BOT_PREFIX}שיאים · 🎯 ${config.BOT_PREFIX}בחר 2 — הגרלה בין החברים
📈 *דוח שבועי אוטומטי* — ${config.BOT_PREFIX}דוח-שבועי on (כל ראשון 20:00)
🗒️ *סדר יום קבוצתי* — ${config.BOT_PREFIX}סדר-יום הוסף לסגור תשלום · ${config.BOT_PREFIX}סדר-יום סגור 1
💡 *קופסת הצעות* — ${config.BOT_PREFIX}הצעה רעיון · ${config.BOT_PREFIX}בעד 1 · ${config.BOT_PREFIX}הצעות
😴 *לא פעילים (מנהלים)* — ${config.BOT_PREFIX}מי-לא-פעיל 30

━━━━━━━━━━━━━━
🧠 *זיכרון קבוצתי חכם*
• ללמד עובדה: ${config.BOT_PREFIX}זכור וויפי = 12345678
• שליפה: ${config.BOT_PREFIX}מה-זה וויפי · רשימה: ${config.BOT_PREFIX}זיכרון · מחיקה: ${config.BOT_PREFIX}שכח וויפי
הבוט משתמש בעובדות האלה כשהוא עונה בקבוצה.

━━━━━━━━━━━━━━
❓ *חידון AI בכל נושא*
${config.BOT_PREFIX}חידון-ai כדורגל — שאלה, 4 אפשרויות, הראשון שצודק מקבל 40 🪙
📊 ${config.BOT_PREFIX}סיכום-שבוע — מי היה הכי פעיל ואיך נראית הקבוצה

━━━━━━━━━━━━━━
🏆 *טורניר שבועי בין קבוצות*
• טבלה: ${config.BOT_PREFIX}טורניר · השתתפות: ${config.BOT_PREFIX}טורניר off / on

━━━━━━━━━━━━━━
🎯 *קופה משותפת לקנייה קבוצתית*
• פתיחה (מנהל): ${config.BOT_PREFIX}קופה-יעד 300 מתנה לדני
• הפקדה מהארנק: ${config.BOT_PREFIX}הפקד 50
• מצב: ${config.BOT_PREFIX}קופה · סגירה והחזר: ${config.BOT_PREFIX}קופה-סגור

━━━━━━━━━━━━━━
🖼️ *אלבום המדיה של הקבוצה*
• שמירה: הגיבו על תמונה/סרטון וכתבו ${config.BOT_PREFIX}שמור
• צפייה: ${config.BOT_PREFIX}אלבום (או ${config.BOT_PREFIX}אלבום 10)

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
• ${config.BOT_PREFIX}מענק-הצטרפות on — 100 🪙 לכל מצטרף חדש (בהודעת הברכி בקבוצה)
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
 • ${config.BOT_PREFIX}קישור לקבוצה — לינק ההזמנה של הקבוצה (גם בלי !)
 • ${config.BOT_PREFIX}ארנק · תיק · רמה · פרופיל · עשירים · יומי · עבודה · גלגל · קופה — 🪙 כלכלה
 • ${config.BOT_PREFIX}חנות · קנה <מספר> [כמות] — תארים ופריטים · ${config.BOT_PREFIX}העבר @חבר 100
 • ${config.BOT_PREFIX}אמץ חתול מיצי · החיה שלי · האכל · שחק · קרב חיות @חבר
 • ${config.BOT_PREFIX}דו-קרב @חבר 100 (מקבל/מסרב) · בורסה · קנה מניה @חבר 100 · המניות שלי
 • ${config.BOT_PREFIX}הגרלה · ליגה · אתגר · השקעה · שוד

 ━━━━━━━━━━━━━━
 🔒 *${config.BOT_PREFIX}נעילה-לילה 23:30 06:00 — נעילה אוטומטית בלילה (מנהלים)*
 הקבוצה ננעלת בשעת הסגירה, הבוט שולח סטיקר לילה טוב, ונפתחת לבד בבוקר עם סטיקר בוקר טוב.
 • ${config.BOT_PREFIX}נעילה 14:00 16:00 — חלון שקט יומי · ${config.BOT_PREFIX}נעילה off — ניקוי
 • ${config.BOT_PREFIX}נעילות — מצב מלא · ${config.BOT_PREFIX}שבת-מוד on/off — נעילת שבת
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
/** מספרי השולח (לצורך לוגים/אבחון) */
function senderDigits(msg, remoteJid) {
  try {
    const c = msg.key.participant || remoteJid;
    return resolveOwnPhone(c) || String(c).split('@')[0].replace(/\D/g, '');
  } catch { return ''; }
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
// 🔗 קישורי הזמנה לקבוצה (קאש ל-10 דקות כדי לא להציף את וואטסאפ)
const inviteCache = new Map(); // remoteJid -> { code, at }
const inviteCooldown = new Map(); // remoteJid -> at (מונע ספאם של אותה בקשה)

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
  await sendTyping(sock, remoteJid, 250);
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
      '🎬 איזה סרטון להוריד? אפשר גם לשלוח לי קישור.' });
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
  await sendTyping(sock, remoteJid, 250);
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
// 👛 זהות אחת לארנק: LID ומספר טלפון של אותו אדם = אותו חשבון (הבעלים תמיד לפי מספרו)
try {
  setIdentityResolver((id, d) => {
    if (!d) return d;
    if (d === OWNER_DIGITS || d.endsWith(OWNER_DIGITS.slice(-9))) return OWNER_DIGITS;
    return lidPnMap.get(d) || lidPnMap.get(`${d}@lid`) || d;
  });
} catch {}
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
const COMMAND_VOCAB = (() => {
  try {
    return Array.from(new Set([...Object.keys(WORD2FEAT || {}), ...KNOWN_FIRST, ...KNOWN_FIRST])).filter((w) => w && String(w).length >= 3);
  } catch {
    return [];
  }
})();
function editDistance(a, b) {
  a = String(a); b = String(b);
  if (Math.abs(a.length - b.length) > 2) return 99;
  const prev = new Array(b.length + 1).fill(0).map((_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const keep = last + (a[i - 1] === b[j - 1] ? 0 : 1);
      last = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, keep);
    }
  }
  return prev[b.length];
}
function closestCommand(word) {
  let best = null;
  let bd = 99;
  for (const c of COMMAND_VOCAB) {
    const d = editDistance(word, c);
    if (d < bd) { bd = d; best = c; }
  }
  if (!best) return null;
  if (bd === 1 && word.length >= 3) return best;
  if (bd === 2 && word.length >= 5) return best;
  return null;
}

const META_ALWAYS = new Set(['עזרה', 'תפריט', 'פקודות', 'help', 'menu', 'התחל', 'start', 'מדריך', 'מדריך-מלא', 'guide', 'מצב', 'status', 'id', 'מזהה', 'מנהלים', 'מנהלים-רשימה', 'רשימת-מנהלים', 'אדמין', 'ניהול', 'admin', 'הגדרות', 'הגדרות-ניהול', 'settings', 'מנוע', 'קישורים', 'אנטי-קישורים', 'antilink', 'סטיקרים', 'אנטי-סטיקר', 'antisticker', 'קישורים-מותרים', 'לינקים-מותרים', 'linkallow', 'שומר', 'שומר-ai', 'aiguard', 'קללות', 'אנטי-קללות', 'סינון-קללות', 'מילה-אסורה', 'מחק-מילה', 'מילים-אסורות', 'רשימה-אסורה', 'ספאם-קשוח', 'אנטי-ספאם', 'ברוכים', 'ברוכים-הבאים', 'מענק-הצטרפות', 'welcome', 'חוקים', 'rules', 'תייג', 'כולם', 'tagall', 'אזהרה', 'אזהרות', 'נקה-אזהרות', 'נקה-אזהרה', 'שחרר', 'מושתקים', 'קיק', 'kick', 'קדם', 'promote', 'הורד-ניהול', 'הסר-ניהול', 'demote', 'נעל', 'lock', 'פתח', 'unlock', 'שם', 'תיאור', 'תיאור-קבוצה', 'נקה', 'מחק-תשובה', 'מחק', 'מחק-הודעה', 'delete', 'סטטוס-קבוצה', 'השתק', 'השתק-בוט', 'כבה-בוט', 'כבה', 'הדלק-בוט', 'הדלק', 'mute-bot', 'mute', 'אוטו-תמלול', 'תמלול-בלבד', 'פתח-בוט', 'בוט-פתח', 'unmute-bot', 'unmute', 'פרו', 'pro', 'פרו-בטל', 'פרו-ביטול', 'pro-cancel', 'פרו-מצב', 'מצב-פרו', 'פרו-סטטוס', 'סטטוס-פרו', 'pro-status', 'מנויים', 'מנוי-רשימה', 'pro-list', 'הורד', 'קבוצות', 'רשימת-קבוצות', 'groups', 'לקבוצה', 'לקבוצת', 'לקבוץ', 'togroup', 'מערכת', 'סטטוס-מערכת', 'system', 'לוג', 'יומן-מערכת', 'log', 'logs', 'גיבוי', 'גבה', 'backup', 'שם-בוט', 'botname', 'קידומת', 'פרפיקס', 'prefix', 'הפעל-מחדש', 'ריסטארט', 'restart', 'הצטרף', 'הצטרפות', 'join', 'אשר', 'אשר-קבוצה', 'approve', 'בטל-אישור', 'בטל-אישור-קבוצה', 'unapprove', 'עזוב', 'עזוב-קבוצה', 'leave', 'זהה', 'זיהוי', 'מי-זה', 'truecaller', 'tc', 'זהה-התחבר', 'זיהוי-התחבר', 'tc-login', 'זהה-קוד', 'זיהוי-קוד', 'tc-code', 'זהה-נתק', 'זיהוי-נתק', 'tc-logout', 'מי-צפה', 'מי-צפו', 'צפו', 'צפיות', 'סטטוס-צפיות', 'מי-ראה', 'status-views', 'נקה-צפיות', 'אפס-צפיות', 'נקה-צפיה', 'אנשי-קשר', 'רשימת-קשר', 'my-contacts', 'מי-שמר-אותי', 'מי-שמר', 'בדיקת-שמירה', 'בדוק-שמירה', 'בדוק-שמר', 'סריקה-עמוקה', 'סריקה-מעמיקה', 'deep-scan', 'אמור', 'אמור-בניסוי', 'כבוט', 'בתור-הבוט', 'as-bot', 'ערוץ-עוקבים', 'ערוץ', 'עוקבים', 'עוקבי-ערוץ', 'channel', 'me-התחבר', 'me-חבר', 'me-login', 'me-קוד', 'me-code', 'me-נתק', 'me-logout', 'me-מצב', 'me-סטטוס', 'me-status', 'me-זהה', 'me-זיהוי', 'me-search', 'ארנק', 'wallet', 'יתרה', 'כסף', 'תיק', 'inventory', 'רמה', 'רמות', 'level', 'סטטיסטיקות', 'גיבוי-עכשיו', 'גיבויים', 'שחזור', 'סיכום-יומי', 'קדם-זמני', 'תפריט-אישי', 'משימות', 'משימה', 'מי-אמר', 'אירוע', 'אירועים', 'נרשם', 'בטל-הרשמה', 'מי-באים', 'תפריט', 'מדריך', 'עשירים', 'rich', 'יומי', 'יומית', 'daily', 'עבודה', 'work', 'גלגל', 'wheel', 'מזל', 'חנות', 'shop', 'קנה', 'buy', 'העבר', 'pay', 'transfer', 'שלח-כסף', 'בורסה', 'השקעה', 'invest', 'דו-קרב', 'duel', 'קבל', 'accept', 'שוד', 'rob', 'ליגה', 'league', 'אתגר', 'challenge', 'טבלת-מטבעות', 'פרופיל', 'profile', 'כרטיס', 'אמץ', 'adopt', 'החיה', 'החיה-שלי', 'האכל', 'feed', 'שחק', 'play', 'קרב-חיות', 'pet-fight', 'מניות', 'המניות', 'קנה-מניה', 'מכור-מניה', 'השקעה', 'invest', 'קופה', 'treasury', 'קופה-יעד', 'הפקד', 'קופה-סגור', 'אלבום', 'גלריה', 'שמור', 'טורניר', 'דוח-קבוצה', 'היסטוריה', 'חשב', 'גיל', 'ימים-עד', 'מידע', 'ויקי', 'כרטיס', 'פרופיל-קבוצה', 'קישורים', 'שמור-קישור', 'מחק-קישור', 'דוח-שבועי', 'ברכות', 'סגור', 'בחר', 'שיאים', 'אנשי-קשר', 'חפש-איש', 'כרטיס-איש', 'סדר-יום', 'הצעה', 'הצעות', 'בעד', 'מי-לא-פעיל', 'זכור', 'מה-זה', 'זיכרון', 'שכח', 'חידון-ai', 'סיכום-שבוע', 'ליגה-חלוקה', 'מקבל', 'מסרב', 'מאשים', 'rich', 'נעילות', 'נעילה', 'נעילה-לילה', 'נעל-עכשיו', 'פתח-עכשיו', 'lock', 'night-lock', 'locks']);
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
// AI_BUSY_NOTE — לא משאירים שתיקה מוחלטת כשאין מנוע AI זמין (פעם בדקה לכל צ׳אט)
const aiBusyAt = new Map();
async function noteAiBusy(sock, jid) {
  const last = aiBusyAt.get(jid) || 0;
  if (Date.now() - last < 90000) return;
  aiBusyAt.set(jid, Date.now());
  try {
    await sock.sendMessage(jid, { text: 'לא הצלחתי לענות עכשיו. תנסה שוב בעוד רגע.' });
  } catch {}
}

function ack(sock, msg, emoji) {
  try {
    const jid = msg.key.remoteJid;
    if (isAssistantGroup(jid)) sock.sendMessage(jid, { react: { text: emoji, key: msg.key } }).catch(() => {});
  } catch {}
}

/** 📦 הורדה ופענוח של קובץ ZIP של ערכת סטיקרים (Baileys לא תומך בזה מובנה). */
async function downloadStickerPackZip(pack) {
  const { createDecipheriv, createHmac, hkdfSync } = await import('node:crypto');
  const url = pack?.url || (pack?.directPath ? `https://mmg.whatsapp.net${pack.directPath}` : '');
  if (!url || !pack?.mediaKey) throw new Error('no-media');
  const res = await fetch(url, { headers: { Origin: 'https://web.whatsapp.com' } });
  if (!res.ok) throw new Error(`http ${res.status}`);
  const enc = Buffer.from(await res.arrayBuffer());
  const mediaKey = Buffer.from(pack.mediaKey);
  const body = enc.subarray(0, enc.length - 10);
  const mac = enc.subarray(enc.length - 10);
  // שם המידע משתנה בין גרסאות — מנסים כמה וריאציות ומאמתים MAC
  const infos = ['WhatsApp Sticker Pack Keys', 'WhatsApp Sticker-Pack Keys', 'Sticker Pack'];
  let lastErr = null;
  for (const info of infos) {
    try {
      const expanded = Buffer.from(hkdfSync('sha256', mediaKey, Buffer.alloc(32), Buffer.from(info), 112));
      const iv = expanded.subarray(0, 16);
      const cipherKey = expanded.subarray(16, 48);
      const macKey = expanded.subarray(48, 80);
      const calc = createHmac('sha256', macKey).update(iv).update(body).digest().subarray(0, 10);
      if (!mac.equals(calc)) throw new Error('bad-mac');
      const d = createDecipheriv('aes-256-cbc', cipherKey, iv);
      const out = Buffer.concat([d.update(body), d.final()]);
      const pad = out[out.length - 1];
      return pad > 0 && pad <= 16 ? out.subarray(0, out.length - pad) : out;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('decrypt failed');
}

/** 📦 ערכת סטיקרים (ZIP) מהבעלים — מחלצת כל סטיקר ושומרת עם המשמעות שלו. */
async function saveStickerPack(sock, msg, rj) {
  const pack = msg.message?.stickerPackMessage || {};
  const metas = Array.isArray(pack.stickers) ? pack.stickers : [];
  const buf = await downloadStickerPackZip(pack);
  if (!buf || buf.length < 1000) throw new Error('pack download failed');
  const { fileURLToPath } = await import('node:url');
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const zipPath = fileURLToPath(new URL('./sticker-pack-tmp.zip', import.meta.url));
  fs.writeFileSync(zipPath, buf);
  const tmpDir = fileURLToPath(new URL('./sticker-pack-tmp/', import.meta.url));
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {}
  fs.mkdirSync(tmpDir, { recursive: true });
  const py = [
    'import sys, zipfile',
    'z = zipfile.ZipFile(sys.argv[1])',
    'for n in z.namelist():',
    '    if n.lower().endswith(".webp"):',
    '        z.extract(n, sys.argv[2])',
    '        print(n)',
  ].join('\n');
  const { stdout } = await promisify(execFile)('python3', ['-c', py, zipPath, tmpDir], { maxBuffer: 8 * 1024 * 1024 });
  const names = String(stdout || '').split('\n').map((x) => x.trim()).filter(Boolean);
  let saved = 0;
  console.log(`📦 pack meta: ${metas.length} רשומות, ${names.length} קבצים`);
  for (let i = 0; i < Math.min(names.length, 80); i++) {
    const name = names[i];
    try {
      const full = fileURLToPath(new URL(name, `file://${tmpDir.replace(/\/$/, '')}/`));
      const data = fs.readFileSync(full);
      if (!data.length) continue;
      const base = name.split('/').pop();
      // קודם לפי שם הקובץ, ואם אין — לפי הסדר בערכה
      const meta =
        metas.find((m) => String(m?.fileName || '').split('/').pop() === base) ||
        metas[i] ||
        {};
      const label = String(meta.accessibilityLabel || (Array.isArray(meta.emojis) ? meta.emojis.join(' ') : '') || '').slice(0, 300);
      const item = addSticker(data, { by: 'pack', msgId: `pack:${msg.key.id}:${base}` });
      if (item) {
        if (label) setLabel(item.id, label);
        saved++;
      }
    } catch {}
  }
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.rmSync(zipPath, { force: true });
  } catch {}
  console.log(`📦 sticker pack: ${saved}/${names.length} נשמרו`);
  await sock.sendMessage(rj, {
    text: `📦 נשמרו ${saved} סטיקרים מהערכה "${String(pack.name || '').slice(0, 40)}" (סה"כ ${listStickers().length} בספרייה).${saved ? '' : '\nאם לא נשמר כלום — שלח אותם אחד-אחד ואשמור כל אחד.'}`,
  });
  return saved;
}

/** 🎯 בחירת הסטיקר המתאים ביותר להודעה ולתשובה (AI + נפילה להתאמת מילים). */
const stickerLastAt = new Map();
async function chooseSticker({ jid, userText, answer }) {
  const items = listStickers().filter((x) => x.label);
  if (!items.length) return null;
  // לא מציף: סטיקר לכל 90 שניות בצ'אט
  const last = stickerLastAt.get(jid) || 0;
  if (Date.now() - last < 90000) return null;
  let picked = null;
  try {
    const catalog = items.map((x, i) => `${i + 1}. ${x.label}`).join('\n');
    const { text } = await chatAI(
      [
        `הודעת המשתמש: "${String(userText || '').slice(0, 400)}"`,
        answer ? `תשובת הבוט: "${String(answer).slice(0, 400)}"` : '',
        'סטיקרים זמינים:',
        catalog,
        'בחר את הסטיקר שהכי מתאים לרגע. אם אין סטיקר ממש מתאים — בחר 0.',
        'החזר JSON בלבד: {"n": <מספר>}',
      ].filter(Boolean).join('\n'),
      [],
      { system: 'אתה בוחר סטיקר מתאים לשיחה. JSON בלבד, בלי הסברים.', json: true, quality: 'fast', maxTokens: 40, temperature: 0 },
    );
    const m = String(text || '').match(/\{[\s\S]*?\}/);
    if (m) {
      const j = JSON.parse(m[0]);
      const n = Number(j.n);
      if (n >= 1 && n <= items.length) picked = items[n - 1];
    }
  } catch {}
  if (!picked) picked = pickSticker(`${userText || ''} ${answer || ''}`);
  if (!picked) return null;
  stickerLastAt.set(jid, Date.now());
  return picked;
}

/** 🖼️ ספריית סטיקרים — רק מהבעלים, רק בפרטי: שמירה + לימוד משמעות. */
async function ownerStickerFlow(sock, msg) {
  const rj = String(msg?.key?.remoteJid || '');
  if (!rj || rj.endsWith('@g.us')) return;
  if (!msg?.message) return;
  if (!isOwnerMsg(msg, rj)) return;
  if (msg.message.stickerPackMessage) {
    try {
      await saveStickerPack(sock, msg, rj);
    } catch (e) {
      console.warn('sticker pack fail:', String(e?.message || e).slice(0, 120));
      try {
        await sock.sendMessage(rj, { text: '😕 לא הצלחתי לקרוא את הערכה. שלח את הסטיקרים אחד-אחד ואשמור כל אחד.' });
      } catch {}
    }
    return;
  }
  const isSticker = !!msg.message.stickerMessage;
  const q = msg.message.extendedTextMessage;
  const quotedSticker = !!q?.contextInfo?.quotedMessage?.stickerMessage;
  if (!isSticker && !quotedSticker) return;
  try {
    if (isSticker) {
      const sid = msg.key.id;
      if (findByMsgId(sid)) return;
      const buf = await downloadMediaRetry(msg, 'sticker-lib');
      if (!buf || buf.length < 500) throw new Error('download failed');
      const item = addSticker(buf, { by: msg.pushName || 'owner', msgId: sid });
      let guess = '';
      try {
        guess = await describeImage(
          buf,
          'העתק את המשפט או הטקסט שכתוב על הסטיקר. אם אין טקסט — כתוב במשפט קצר מתי מתאים להשתמש בסטיקר הזה.',
        );
      } catch {}
      if (item && guess) setLabel(item.id, String(guess).slice(0, 300));
      console.log(`🖼️ sticker saved (${listStickers().length} בספרייה)`);
      await sock.sendMessage(rj, {
        text: `🖼️ נשמר בספרייה (${listStickers().length} סטיקרים).${guess ? `\n🧠 מה שהבנתי: "${String(guess).slice(0, 160)}"` : ''}\nאם זה לא מדויק — הגב לסטיקר הזה עם המשמעות במילים שלך.`,
      });
      return;
    }
    const text = String(q?.text || '').trim();
    if (!text) return;
    const target = findByMsgId(q?.contextInfo?.stanzaId);
    if (!target) return;
    setLabel(target.id, text);
    await sock.sendMessage(rj, { text: `✍️ עודכן: הסטיקר ייוחס ל-"${text.slice(0, 100)}".` });
  } catch (e) {
    console.warn('sticker lib fail:', String(e?.message || e).slice(0, 120));
    try {
      await sock.sendMessage(rj, { text: '😕 לא הצלחתי לשמור את הסטיקר, נסה לשלוח שוב.' });
    } catch {}
  }
}

/** פענוח תזכורת בשפה חופשית כשלוכסן המקומי לא הצליח. מחזיר {at|daily,text}, {error:'no-text'} או null. */
async function aiReminderParse(arg) {
  const stamp = new Date().toLocaleString('he-IL', {
    weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  try {
    const { text } = await chatAI(
      [
        `השעה עכשיו: ${stamp} (שעון ישראל).`,
        `בקשת התזכורת: "${String(arg).slice(0, 300)}"`,
        'החזר JSON בלבד, באחד מהמצבים:',
        '{"minutes": <דקות מעכשיו>} / {"time":"HH:MM","dayOffset":0|1} / {"daily":"HH:MM"}',
        'והוסף תמיד "text": "<מה להזכיר, בלי מילות הזמן>".',
        'אם אין זמן ברור בבקשה — {"error":"no-time"}. אם יש זמן אבל אין מה להזכיר — {"error":"no-text"}.',
      ].join('\n'),
      [],
      { system: 'אתה מחלץ זמן מטקסט עברי לתזכורת. מחזיר JSON בלבד, בלי הסברים.', json: true, quality: 'fast', maxTokens: 200 },
    );
    const m = String(text || '').match(/\{[\s\S]*\}/);
    if (!m) return null;
    const j = JSON.parse(m[0]);
    const rtext = String(j.text || '').trim().slice(0, 200);
    if (j.error) return { error: String(j.error) };
    if (Number.isFinite(j.minutes) && j.minutes >= 1 && j.minutes <= 43200) {
      return rtext ? { at: Date.now() + j.minutes * 60000, text: rtext, durationMin: Math.round(j.minutes) } : { error: 'no-text' };
    }
    if (/^\d{1,2}:\d{2}$/.test(String(j.daily || ''))) {
      return rtext ? { daily: String(j.daily), text: rtext } : { error: 'no-text' };
    }
    if (/^\d{1,2}:\d{2}$/.test(String(j.time || ''))) {
      const [h, mi] = String(j.time).split(':').map(Number);
      if (h > 23 || mi > 59) return null;
      const d = new Date();
      d.setDate(d.getDate() + (j.dayOffset === 1 ? 1 : 0));
      d.setHours(h, mi, 0, 0);
      if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
      return rtext ? { at: d.getTime(), text: rtext } : { error: 'no-text' };
    }
    return null;
  } catch {
    return null;
  }
}

/** שליחת כל התזכורות שהגיע זמנן (רץ כל 20 שניות). */
async function fireDueReminders(sock) {
  if (!sock) return;
  for (const jid of allReminderJids()) {
    let due = [];
    try {
      due = popDueReminders(jid);
    } catch (e) {
      console.warn('reminders pop:', String(e?.message || e).slice(0, 120));
      continue;
    }
    for (const r of due) {
      const lines = [`⏰ *תזכורת${r.daily ? ' יומית' : ''}!`, `📝 ${r.text}`];
      if (r.name) lines.push(`👤 ${r.name}`);
      try {
        await sock.sendMessage(jid, { text: lines.join('\n'), mentions: r.by ? [r.by] : [] });
        console.log(`⏰ reminder sent -> ${jid}: ${r.text}`);
      } catch (e) {
        console.warn('reminders send:', String(e?.message || e).slice(0, 120));
      }
    }
  }
}

/** בונה טבלה ושולחת כטקסט מסודר בוואצאפ (תמונה רק אם ביקשו במפורש). */
async function sendTableReply(sock, jid, request, context) {
  const reqText = String(request || '').trim();
  const wantImage = /(תמונה|image|כתמונה)/i.test(reqText);
  const cleanReq = reqText.replace(/^(?:תמונה|כתמונה|בתמונה|image|טקסט|text)\s*/i, '').replace(/\s+(?:טקסט|text)$/i, '').trim() || request;
  const tbl = await buildTable(cleanReq, context);
  const note = tbl.fromContext ? '' : '\n⚠️ הנתונים מהידע הכללי שלי — כדאי לוודא לפני שסומכים.';
  if (wantImage) {
    try {
      const png = await renderTablePng(tbl);
      await sock.sendMessage(jid, { image: png, caption: `📊 ${tbl.title || 'הטבלה שביקשת'}${note}` });
      return;
    } catch (e) {
      console.warn('table render fail:', String(e?.message || '').slice(0, 100));
    }
  }
  await sock.sendMessage(jid, { text: `${tableToWhatsAppText(tbl)}${note}` });
}

/** 📇 קבוצת אנשי הקשר — מזוהה מהקישור שנשלח ע"י הבעלים (פעם אחת, נשמר לקובץ). */
const CONTACTS_INVITE = 'D8oEUIqTKMW4ptrz7YIGAF';
let contactsJid = savedGroupJid();
const contactsAutoAt = new Map();
const ownerPending = new Map();

/** שמות הקבוצות המוכרות (bot-store.knownGroups) — לקריאה בלבד, נטען מהקובץ. */
function knownGroupsNow() {
  try {
    const j = JSON.parse(fs.readFileSync(new URL('./bot-store.json', import.meta.url), 'utf-8'));
    return j?.knownGroups || {};
  } catch {
    return {};
  }
}

async function resolveContactsGroup(sock) {
  if (contactsJid) return contactsJid;
  try {
    const info = await sock.groupGetInviteInfo(CONTACTS_INVITE);
    if (info?.id) {
      contactsJid = info.id;
      saveGroupJid(info.id);
      console.log(`📇 קבוצת אנשי הקשר זוהתה: ${info.id} (${info.subject || ''})`);
    }
  } catch (e) {
    console.warn('contacts group resolve:', String(e?.message || e).slice(0, 120));
  }
  return contactsJid;
}

/** 📇 סנכרון קישורי ההזמנה של כל הקבוצות — 8 בכל דקה. */
let invitesSyncing = false;
async function groupInvitesTick(sock) {
  if (invitesSyncing) return;
  const jids = Object.keys(knownGroupsNow()).filter((j) => j.endsWith('@g.us'));
  if (!jids.length) return;
  const st = listGroupInvites({ limit: 1 });
  if (st.total >= jids.length) {
    // יש רשומות לכולן — ממשיכים רק לרענון שבועי (נבדק בתוך syncGroupInvites)
  }
  invitesSyncing = true;
  try {
    const r = await syncGroupInvites(sock, jids, { limit: 8 });
    if (r.tried) console.log(`📇 קישורי קבוצות: ${r.ok} נוספו, ${r.denied} ללא הרשאת מנהל, נשארו ${r.remaining}`);
  } catch (e) {
    console.warn('group invites:', String(e?.message || e).slice(0, 100));
  } finally {
    invitesSyncing = false;
  }
}

/** 🔗 אימות קישורי הקבוצה — 6 בכל דקה, עד שכולם מסומנים. */
let linksValidating = false;
async function linksValidateTick(sock) {
  if (linksValidating) return;
  const st = listLinks({ limit: 1 });
  if (!st.unknown) return;
  linksValidating = true;
  try {
    const r = await validateLinks(sock, { limit: 6 });
    if (r.checked) console.log(`🔗 אימות קישורים: ${r.ok} תקינים, ${r.bad} מתים, נשארו ${r.remaining}`);
  } catch (e) {
    console.warn('links validate:', String(e?.message || e).slice(0, 100));
  } finally {
    linksValidating = false;
  }
}

/** ⏰ סגירת סקר טריוויה שזמנו עבר והכרזת התשובה הנכונה. */
async function triviaExpireTick(sock) {
  globalThis.__triviaJids = globalThis.__triviaJids || groupJids().filter((j) => j.endsWith('@g.us'));
  for (const it of expireTrivia()) {
    try {
      await sock.sendMessage(it.jid, { text: `⏰ הזמן נגמר! התשובה הנכונה: *${it.correct}*` });
    } catch {}
  }
}

/** ⏳ תזכורות זמן לסקר טריוויה פעיל. */
async function triviaTick(sock) {
  for (const jid of groupJids()) {
    let msgs = [];
    try { msgs = triviaCountdown(jid); } catch { msgs = []; }
    for (const t of msgs) {
      try { await sock.sendMessage(jid, { text: t }); } catch {}
    }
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
            if (op && op.op === 'joinPublish' && op.code) {
              (async () => {
                try {
                  const jid = await sock.groupAcceptInvite(String(op.code));
                  if (jid) {
                    addTarget(jid);
                    let subject = '';
                    try { subject = (await sock.groupMetadata(jid))?.subject || ''; } catch {}
                    console.log(`📣 הצטרפות לקבוצת פרסום: ${jid} (${subject})`);
                    const ownerDm = `${OWNER_DIGITS}@s.whatsapp.net`;
                    await sock.sendMessage(ownerDm, { text: `📣 הצטרפתי לקבוצת הפרסום *${subject || jid}* והיא נוספה ליעדים.` }).catch(() => {});
                  }
                } catch (e) {
                  console.warn('joinPublish:', String(e?.message || e).slice(0, 120));
                }
              })();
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
    locksTick(sock).catch((e) => console.warn('locks tick:', String(e?.message || e).slice(0, 120)));
    backupTick().catch((e) => console.warn('backup tick:', String(e?.message || e).slice(0, 100)));
    dailySummaryTick(sock).catch((e) => console.warn('summary tick:', String(e?.message || e).slice(0, 100)));
    tempAdminTick(sock).catch((e) => console.warn('temp admin tick:', String(e?.message || e).slice(0, 100)));
    tournamentTick(sock).catch((e) => console.warn('tournament tick:', String(e?.message || e).slice(0, 100)));
    weeklyTick(sock).catch((e) => console.warn('weekly tick:', String(e?.message || e).slice(0, 100)));
    triviaTick(sock).catch(() => {});
    triviaExpireTick(sock).catch(() => {});
    linksValidateTick(sock).catch(() => {});
    groupInvitesTick(sock).catch(() => {});
    greetingsTick(sock, Object.keys(knownGroupsNow()).filter((j) => j.endsWith('@g.us'))).catch(() => {});
    fireDueReminders(sock).catch(() => {});
    tickGroupTools(sock).catch(() => {});
    // 🛒 רענון רשימת הקבוצות החיות (פעם ב-6 שעות) + דילים אוטומטיים (פעם בדקה)
    refreshLiveGroups(sock).catch(() => {});
    dealsTick(sock).catch((e) => console.warn('deals tick:', (e?.message || '').slice(0, 120)));
    maybeUpdateYtDlp().catch(() => {});
    if (!globalThis.__linksBackfilled) {
      globalThis.__linksBackfilled = true;
      try {
        const r = backfillLinks();
        if (r.found) console.log(`🔗 כספת קישורים: נוספו ${r.found} קישורים מההיסטוריה (${r.total} סה״כ)`);
      } catch {}
    }
    if (!globalThis.__contactsResolved) {
      globalThis.__contactsResolved = true;
      resolveContactsGroup(sock).catch(() => {});
    }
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
            try { await sock.groupSettingUpdate(jid, 'not_announcement'); }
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

// 🙋 "בוט ..." / "מולטי, ..." בראש ההודעה = פנייה לבוט (גם בלי !)
const CALLS_BOT_LEAD = /^\s*(?:היי|הי|שלום|אהלן|הלו|נו|תגיד|תגידי)?[\s,]*ה?(?:מולטי(?:[\s-]?בוט)?|בוט|עוזרת?)(?=[\s,:!?.\-—]|$)/iu;

// 🎵 קבוצת "קליפ שיר": הבוט עושה שם דבר אחד בלבד — שם שיר נכנס, קליפ של 30 שניות
// (עטיפת השיר באנימציה + האודיו של הקטע הכי טוב) יוצא. שום צ'אט, שום פקודה, שום AI.
let SONG_CLIP_JID = (process.env.SONG_CLIP_GROUP || '').trim();
const SONG_CLIP_INVITE = (process.env.SONG_CLIP_INVITE || '').trim().replace(/^.*?chat\.whatsapp\.com\//i, '').replace(/[?#].*$/, '');

const SONG_CARD_BG = new URL('./assets/player-bg.png', import.meta.url).pathname;
const SOUND_STICKER_SECONDS = Math.max(2, Math.min(10, Number(process.env.SOUND_STICKER_SECONDS) || 10));
/** תקרת הקטע שנשלח בסטיקר: הקטע שמספקים Deezer/iTunes הוא 30 שניות. */
const SONG_MAX_SECONDS = 30;
const SONG_MIN_SECONDS = 3;
const SONG_CLIP_NOISE = /^(?:היי|הי|שלום|אהלן|הלו|בוקר טוב|ערב טוב|לילה טוב|תודה(?:\s*רבה)?|סבבה|אוקיי?|בסדר|חחח+|וואו+|מה נשמע|מה קורה|אחלה|מגניב|יפה|נכון|עזרה|תפריט|התחל|בוט|מולטי|מי אתה|מה אתה יודע|איך עובד)[\s!.,?]*$/iu;
const songClipQueue = [];
let songClipBusy = false;
/** בחירת עיצוב ממתינה: `${jid}:${sender}` → { q, title, artist, coverPath, audioPath, at } */
const songStylePending = new Map();
const STYLE_TTL = 10 * 60 * 1000;

async function runSongClipQueue() {
  if (songClipBusy) return;
  songClipBusy = true;
  try {
    while (songClipQueue.length) {
      const job = songClipQueue.shift();
      let assets = job.assets || null;
      const ownAssets = !assets;
      try {
        // 🔉 סטיקר קולי בעיצוב שנבחר (אם נשלף כבר בבחירת העיצוב — לא מורידים שוב)
        if (!assets) assets = await fetchSongAssets(job.q);
        const [artist, ...rest] = String(assets.title || '').split(' - ');
        const songName = rest.join(' - ') || artist;
        const res = await sendSoundSticker(job.sock, job.jid, {
          coverPath: assets.coverPath,
          audioPath: assets.audioPath,
          title: rest.length ? songName : job.q,
          artist: rest.length ? artist : '',
          styleId: job.styleId || 'frame',
          start: job.start ?? 0,
          seconds: job.seconds ?? SOUND_STICKER_SECONDS,
          emoji: '🎵',
        });
        const from = Number(job.start) || 0;
        const to = from + (Number(job.seconds) || SOUND_STICKER_SECONDS);
        console.log(`🔉 סטיקר קולי נשלח [${job.styleId || 'frame'}] ${from}-${to}s: ${assets.title.slice(0, 50)} (${Math.round(res.bytes / 1024)}KB)`);
      } catch (e) {
        console.warn('🎵 song clip fail:', String(e?.message || e).slice(0, 140));
        await job.sock.sendMessage(job.jid, { text: `😕 לא מצאתי את "${job.q.slice(0, 40)}" — נסו שם שיר + זמר.` }, { quoted: job.msg }).catch(() => {});
      } finally {
        // נכסים שנשלפו כאן נמחקים; נכסים של בחירת עיצוב נשארים לעריכה חוזרת
        if (ownAssets) { try { assets?.cleanup(); } catch {} }
        assets = null;
      }
    }
  } finally {
    songClipBusy = false;
  }
}

/** מוסיף בקשת סטיקר-שיר לתור (משותף לכל הקבוצות). */
function queueSongSticker(sock, jid, q, msg, styleId = 'frame') {
  songClipQueue.push({ sock, msg, jid, q, styleId });
  runSongClipQueue().catch((e) => console.warn('🎵 queue:', String(e?.message || '').slice(0, 120)));
  return songClipQueue.length;
}

const styleKey = (jid, sender) => `${jid}:${sender}`;
const styleMenuText = () =>
  '🎨 *בחרו עיצוב לסטיקר:*\n'
  + SONG_STYLES.map((st, i) => `${i + 1}. ${st.emoji} ${st.label}`).join('\n')
  + '\n\n✂️ *רוצים קטע אחר מהשיר?* הוסיפו שניות אחרי המספר:\n'
  + '• *1* — עיצוב 1, הקטע הרגיל\n'
  + '• *1 18* — עיצוב 1, משניה 18 עד סוף הקטע\n'
  + '• *1 18-28* — עיצוב 1, משניה 18 עד 28\n'
  + '• *1 20s* — עיצוב 1, 20 שניות מההתחלה\n\n'
  + `אפשר לבחור קטע מתוך ${SONG_MAX_SECONDS} השניות של השיר.`;

/** מפרש מפרט קטע: "18" (התחלה), "18-28" (טווח), "20s" (אורך). */
function parseSegment(spec) {
  const t = String(spec || '').trim().replace(/[–—]/g, '-').replace(/\s+/g, '');
  if (!t) return null;
  let m = t.match(/^(\d{1,2})-(\d{1,2})$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    return b > a ? { start: a, end: b } : null;
  }
  m = t.match(/^(\d{1,2})(?:s|ש|שנ|שניות)$/i);
  if (m) return { seconds: Number(m[1]) };
  m = t.match(/^(\d{1,2})$/);
  if (m) return { start: Number(m[1]) };
  return null;
}

/** מכניס את הקטע לטווח שהשיר מאפשר (עד 30 שניות). */
function normSegment(seg = {}) {
  const MIN = SONG_MIN_SECONDS;
  const MAX = SONG_MAX_SECONDS;
  const hasStart = seg.start != null;
  const hasEnd = seg.end != null;
  const hasLen = seg.seconds != null;
  const st0 = hasStart ? Math.max(0, Math.min(Number(seg.start) || 0, MAX - MIN)) : 0;
  let len;
  if (hasLen) len = Number(seg.seconds);
  else if (hasEnd) len = Math.min(Number(seg.end) || 0, MAX) - st0;
  else if (hasStart) len = MAX - st0;
  else len = SOUND_STICKER_SECONDS;
  if (!Number.isFinite(len) || len <= 0) len = SOUND_STICKER_SECONDS;
  len = Math.max(MIN, Math.min(len, MAX));
  const st = st0 + len > MAX ? Math.max(0, MAX - len) : st0;
  return { start: Math.round(st), seconds: Math.round(len) };
}

/** מפרש הודעת בחירה: מספר/שם עיצוב + מפרט קטע אופציונלי. */
function parseStyleText(text) {
  let t = String(text || '').trim().replace(/^[!/]\s*/, '').replace(/[,،]/g, ' ').replace(/\s+/g, ' ').trim();
  let styleId = null;
  const num = t.match(/^(\d{1,2})(?=$|\s)/);
  if (num) {
    styleId = SONG_STYLES[Number(num[1]) - 1]?.id || null;
    t = t.slice(num[1].length).trim();
  }
  if (!styleId) {
    const byName = SONG_STYLES.find((st) => t.includes(st.label) || t.toLowerCase().includes(st.id))
      || SONG_STYLES.find((st) => t.includes(st.label.split(' ')[0]));
    if (byName) {
      styleId = byName.id;
      t = t.replace(byName.label, ' ').replace(byName.label.split(' ')[0], ' ').trim();
    }
  }
  const parts = t.split(' ').filter(Boolean);
  const seg = parseSegment(parts[0]);
  const rest = parts.slice(seg ? 1 : 0).join(' ').trim();
  return { styleId, seg, rest };
}

/**
 * שולח תצוגה מקדימה של שלושת העיצובים וממתין לבחירה.
 * שומר את נכסי השיר (עטיפה+אודיו) עד הבחירה, ומוחק אחרי 10 דקות.
 */
async function offerSongStyles(sock, jid, sender, q, msg) {
  await sock.sendMessage(jid, { react: { text: '🎨', key: msg.key } }).catch(() => {});
  const assets = await fetchSongAssets(q);
  const [artist, ...rest] = String(assets.title || '').split(' - ');
  const title = rest.length ? rest.join(' - ') : q;
  const artistName = rest.length ? artist : '';

  try { noteRequest({ title, artist: artistName, coverUrl: assets.coverUrl }); } catch {}

  const collage = await renderCollage({ coverPath: assets.coverPath, title, artist: artistName });
  await sock.sendMessage(jid, { image: collage, caption: styleMenuText() })

  const key = styleKey(jid, sender);
  const prev = songStylePending.get(key);
  if (prev?.assets?.cleanup) { try { prev.assets.cleanup(); } catch {} }
  const myPrev = myStickerPending.get(key);
  if (myPrev?.avatarPath) { try { fs.unlinkSync(myPrev.avatarPath); } catch {} myStickerPending.delete(key); }
  songStylePending.set(key, { q, title, artist: artistName, assets, at: Date.now() });
  setTimeout(() => {
    const cur = songStylePending.get(key);
    if (cur && Date.now() - cur.at >= STYLE_TTL) {
      try { cur.assets?.cleanup?.(); } catch {}
      songStylePending.delete(key);
    }
  }, STYLE_TTL + 5000).unref?.();
  return songClipQueue.length;
}

/**
 * בחירת עיצוב וקטע מההודעה ("1", "1 18-28", "ניאון 20s").
 *
 * אחרי שהסטיקר נשלח הבחירה נשארת פתוחה לאותם נכסים, כדי שאפשר יהיה לשלוח
 * שוב עם קטע אחר ("2 12-22") בלי להוריד את השיר מחדש. בהודעה שאחרי השליחה
 * ממשיכים רק אם צוין קטע מפורש, כדי לא לחטוף מספרים של משחקים אחרים.
 */
async function trySongStyleChoice(sock, jid, sender, text, msg) {
  const key = styleKey(jid, sender);
  const pend = songStylePending.get(key);
  if (!pend || Date.now() - pend.at > STYLE_TTL) {
    if (pend) { try { pend.assets?.cleanup?.(); } catch {} songStylePending.delete(key); }
    return false;
  }
  const { styleId: picked, seg } = parseStyleText(text);
  const styleId = picked || pend.lastStyle || null;
  if (!styleId) return false;
  if (pend.lastStyle && !(seg && (seg.end != null || seg.seconds != null))) return false;

  const range = normSegment(seg ? { ...seg } : {});
  pend.lastStyle = styleId;
  pend.lastRange = range;
  songClipQueue.push({
    sock, msg, jid, q: pend.q, styleId, assets: pend.assets,
    start: range.start, seconds: range.seconds,
  });
  runSongClipQueue().catch((e) => console.warn('🎵 queue:', String(e?.message || '').slice(0, 120)));
  await sock.sendMessage(jid, { react: { text: '✨', key: msg.key } }).catch(() => {});
  return true;
}

/* ============ 🎵 קבוצת הסטיקרים: תפריט, משחק נחש, מצעד ============ */

const SONG_MENU_TEXT = [
  '🎵 *מה אפשר לעשות כאן — בלי פקודות, פשוט לכתוב*',
  '',
  '*🎨 סטיקר לשיר*',
  'כתבו שם שיר וזמר — למשל: עומר אדם מלכת הדור',
  'הבוט שולח ארבעה עיצובים ואתם בוחרים מספר.',
  '',
  '*✂️ בחירת הקטע* — הוסיפו שניות אחרי המספר:',
  '1 — העיצוב הראשון, הקטע הרגיל',
  '2 18-28 — עיצוב 2, משניה 18 עד 28',
  '3 20s — עיצוב 3, 20 שניות',
  '',
  '*🎯 נחש את השיר* — כתבו: נחש',
  '*🎲 תפתיע אותי* — כתבו: תפתיע',
  '*📊 מצעד השבוע* — כתבו: מצעד',
  '*🎧 הסטיקר שלי* — כתבו: הסטיקר שלי (בוחרים עיצוב לתמונה שלכם)',
  '*🎵 שיר על סטיקר* — שלחו סטיקר וכתבו לאיזה שיר להוסיף',
  '*❓ התפריט* — כתבו: עזרה',
  '',
  'הקטעים נחתכים מתוך 30 השניות של השיר.',
].join('\n');

/** מצב משחק "נחש את השיר" — אחד לקבוצה. */
const songGuess = new Map();

const webpSticker = (png) => sharp(png).resize(512, 512, { fit: 'cover' }).webp({ quality: 88 }).toBuffer();

async function sendSongMenu(sock, jid) {
  try {
    const png = fs.readFileSync(new URL('./assets/song-menu.png', import.meta.url));
    await sock.sendMessage(jid, { sticker: await webpSticker(png) }).catch(() => {});
  } catch (e) {
    console.warn('🎵 menu sticker:', String(e?.message || '').slice(0, 80));
  }
  await sock.sendMessage(jid, { text: SONG_MENU_TEXT }).catch(() => {});
}

async function sendWeeklyTop(sock, jid) {
  const items = topSongs(5);
  if (!items.length) {
    await sock.sendMessage(jid, { text: '📊 עוד אין מספיק בקשות שיר כדי לבנות מצעד — בקשו כמה שירים ואז כתבו "מצעד".' }).catch(() => {});
    return;
  }
  const png = await renderWeeklyTop(items);
  await sock.sendMessage(jid, { sticker: await webpSticker(png) }).catch(() => {});
}

const myStickerPending = new Map();
const MY_STICKER_TTL = 5 * 60 * 1000;

/** שולח את התמונה האישית בארבעת העיצובים וממתין לבחירה. */
async function sendMySticker(sock, jid, sender, msg) {
  let url = '';
  try { url = await sock.profilePictureUrl(sender, 'image'); } catch {}
  if (!url) {
    await sock.sendMessage(jid, { text: '🎧 אין תמונת פרופיל לשימוש — שימו תמונה וכתבו שוב "הסטיקר שלי".' }).catch(() => {});
    return;
  }
  const av = await avatarSquare(url);
  const name = msg.pushName || 'שלי';
  try {
    const collage = await renderCollage({ coverPath: av, title: name, artist: 'הסטיקר שלי' });
    const key = styleKey(jid, sender);
    const prev = myStickerPending.get(key);
    if (prev?.avatarPath) { try { fs.unlinkSync(prev.avatarPath); } catch {} }
    myStickerPending.set(key, { avatarPath: av, name, at: Date.now() });
    await sock.sendMessage(jid, {
      image: collage,
      caption: '🎧 *הסטיקר שלך* — באיזה עיצוב?\n'
        + SONG_STYLES.map((st, n) => `${n + 1}. ${st.emoji} ${st.label}`).join('\n')
        + '\n0. התמונה כמו שהיא\n\n'
        + '*אפשר לשלב שיר באותה הודעה:*\n2 עומר אדם מלכת הדור',
    }).catch(() => {});
    setTimeout(() => {
      const cur = myStickerPending.get(key);
      if (cur && Date.now() - cur.at >= MY_STICKER_TTL) {
        try { fs.unlinkSync(cur.avatarPath); } catch {}
        myStickerPending.delete(key);
      }
    }, MY_STICKER_TTL + 5000).unref?.();
  } catch (e) {
    try { fs.unlinkSync(av); } catch {}
    throw e;
  }
}

/* ---- 🎵 שיר + עיצוב לתמונה או לסטיקר שנשלח ---- */
const stickerSongPending = new Map();
const STICKER_SONG_TTL = 5 * 60 * 1000;

const SONG_ASK_TEXT = '🎵 *איזה שיר להוסיף?*\n'
  + 'כתבו שם שיר וזמר — למשל: עומר אדם מלכת הדור\n'
  + 'אפשר גם קטע: עומר אדם מלכת הדור 18-28\n\n'
  + 'בלי שיר? כתבו: בלי';

const VOICE_ASK_TEXT = '🎧 *קיבלתי את ההקלטה.* באיזה עיצוב לשים אותה?\n'
  + SONG_STYLES.map((st, i) => `${i + 1}. ${st.emoji} ${st.label}`).join('\n')
  + '\n0. בלי תבנית\n\n'
  + 'רוצה עטיפה של שיר אמיתי? הוסף שם:\n2 עומר אדם מלכת הדור';

const DESIGN_ASK_TEXT = '🎨 *באיזה עיצוב?*\n'
  + SONG_STYLES.map((st, i) => `${i + 1}. ${st.emoji} ${st.label}`).join('\n')
  + '\n0. התמונה כמו שהיא\n\n'
  + '*אפשר לשלב הכל בהודעה אחת:*\n2 עומר אדם מלכת הדור';

const mediaFiles = (p) => [p.pngPath, p.avatarPath, p.audioPath, p.voiceCard].filter(Boolean);

function dropStickerSong(key) {
  const p = stickerSongPending.get(key);
  if (!p) return;
  if (p.timer) clearTimeout(p.timer);
  for (const f of mediaFiles(p)) { try { fs.unlinkSync(f); } catch {} }
  stickerSongPending.delete(key);
}

/** מוציא את ההמתנה מהמפה בלי למחוק את הקבצים — הם נמחקים רק אחרי הרינדור. */
function takePending(key) {
  const p = stickerSongPending.get(key);
  if (!p) return null;
  if (p.timer) clearTimeout(p.timer);
  stickerSongPending.delete(key);
  return p;
}

function keepPending(key, pend) {
  stickerSongPending.set(key, pend);
  pend.timer = setTimeout(() => {
    const now = stickerSongPending.get(key);
    if (now && Date.now() - now.at >= STICKER_SONG_TTL) dropStickerSong(key);
  }, STICKER_SONG_TTL + 5000);
  pend.timer.unref?.();
}

function askText(sock, jid, text) {
  return sock.sendMessage(jid, { text }).catch(() => {});
}

/** מפרש "עיצוב + שיר" מאותה הודעה: "2 עומר אדם מלכת הדור". */
function parseDesignAndSong(text) {
  let t = String(text || '').trim().replace(/[,،]/g, ' ').replace(/\s+/g, ' ').trim();
  let styleId = null;
  const m = t.match(/^(\d{1,2})(?=$|\s)/);
  if (m) {
    const n = Number(m[1]);
    styleId = n === 0 ? 'plain' : (SONG_STYLES[n - 1]?.id || null);
    t = t.slice(m[1].length).trim();
  }
  if (!styleId) {
    const byName = SONG_STYLES.find((st) => t.includes(st.label) || t.toLowerCase().includes(st.id))
      || SONG_STYLES.find((st) => t.includes(st.label.split(' ')[0]));
    if (byName) {
      styleId = byName.id;
      t = t.replace(byName.label, ' ').replace(byName.label.split(' ')[0], ' ').trim();
    }
  }
  return { styleId, rest: t };
}

/** מפצל שאילתת שיר ממפרט קטע בסוף ההודעה ("... 18-28" / "... 20s"). */
function splitQuerySegment(text) {
  const t = String(text || '').trim();
  const m = t.match(/^(.*?)\s+((?:\d{1,2}\s*-\s*\d{1,2})|(?:\d{1,2}\s*(?:s|ש|שניות)))$/i);
  if (m && m[1].trim().length >= 2) return { query: m[1].trim(), seg: parseSegment(m[2]) };
  return { query: t, seg: null };
}

/** איפה נמצאת התמונה ולמי היא מיוחסת. */
function coverFor(pend) {
  return pend.mode === 'mine'
    ? { coverPath: pend.avatarPath, title: pend.name || 'שלי', artist: 'הסטיקר שלי' }
    : { coverPath: pend.pngPath, title: '', artist: '' };
}

/** תמונה או סטיקר שהתקבלו — שומרים ושואלים לעיצוב ולשיר. */
async function onIncomingMedia(sock, jid, sender, msg) {
  const key = styleKey(jid, sender);
  const isSticker = !!msg.message?.stickerMessage;
  let buf = null;
  try { buf = await downloadMediaMessage(msg, 'buffer', {}); } catch {}
  if (!buf?.length) return;
  try {
    const png = isSticker
      ? await sharp(buf).resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()
      : await sharp(buf).resize(512, 512, { fit: 'cover', position: 'centre' }).png().toBuffer();
    const path = `/tmp/stk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.png`;
    fs.writeFileSync(path, png);
    dropStickerSong(key);
    keepPending(key, { mode: 'media', pngPath: path, styleId: null, at: Date.now() });
    console.log(`🎵 media-in: ${isSticker ? 'sticker' : 'image'} → asking design+song`);
    await askText(sock, jid, DESIGN_ASK_TEXT);
  } catch (e) {
    console.warn('🎵 media-in fail:', String(e?.message || '').slice(0, 120));
  }
}

/** הקלטה קולית שהתקבלה — הופכים ל-Ogg/Opus ומבקשים עיצוב. */
async function onIncomingAudio(sock, jid, sender, msg) {
  const key = styleKey(jid, sender);
  let buf = null;
  try { buf = await downloadMediaMessage(msg, 'buffer', {}); } catch {}
  if (!buf?.length) return;
  const base = `/tmp/voice-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const src = `${base}.in`;
  const ogg = `${base}.ogg`;
  try {
    fs.writeFileSync(src, buf);
    await audioToOpus(src, ogg, 30);
    try { fs.unlinkSync(src); } catch {}
    const card = await renderVoiceCard({ name: msg.pushName || '', seconds: 0 });
    const cardPath = `${base}.png`;
    fs.writeFileSync(cardPath, card);
    dropStickerSong(key);
    keepPending(key, { mode: 'audio', audioPath: ogg, voiceCard: cardPath, at: Date.now() });
    console.log(`🎙️ voice-in: ${Math.round(fs.statSync(ogg).size / 1024)}KB → asking design`);
    await askText(sock, jid, VOICE_ASK_TEXT);
  } catch (e) {
    try { fs.unlinkSync(src); } catch {}
    try { fs.unlinkSync(ogg); } catch {}
    console.warn('🎙️ voice-in fail:', String(e?.message || '').slice(0, 120));
    await askText(sock, jid, '😕 לא הצלחתי לקרוא את ההקלטה — נסו שוב.');
  }
}

/** מטפל בתשובה: בחירת עיצוב, שם שיר, או "בלי". */
async function finishStickerSong(sock, jid, sender, msg, text) {
  const key = styleKey(jid, sender);
  const pend = stickerSongPending.get(key);
  if (!pend) return false;

  const raw = String(text || '').trim();
  const isSkip = /^(?:בלי(?:\s*שיר)?|דלג|לא|none|skip)$/i.test(raw);
  const { styleId: picked, rest } = parseDesignAndSong(raw);
  const styleId = picked || pend.styleId || null;

  // 🎙️ הקלטה של המשתמש — האודיו הוא שלה, העיצוב והעטיפה לבחירה
  if (pend.mode === 'audio') {
    const finalStyle = styleId || pend.styleId || 'plain';
    takePending(key);
    let assets = null;
    try {
      let cover = pend.voiceCard;
      // "בלי" בהקלטה = בלי שיר, רק כרטיס ההקלטה. כל טקסט אחר נחשב שם שיר לעטיפה.
      const wantSong = !isSkip && rest && rest.length >= 2 && !/^(?:בלי|בלי שיר|דלג|לא)$/i.test(rest.trim());
      if (wantSong) {
        assets = await fetchSongAssets(rest);
        cover = assets.coverPath;
      }
      await sendSoundSticker(sock, jid, {
        coverPath: cover,
        audioPath: pend.audioPath,
        title: '',
        artist: '',
        styleId: finalStyle,
        start: 0,
        seconds: 30,
        emoji: '🎙️',
      });
      console.log(`🔉 voice-sticker sent: style=${finalStyle} cover=${assets ? 'song' : 'card'}`);
    } catch (e) {
      console.warn('🎙️ voice-sticker fail:', String(e?.message || e).slice(0, 140));
      await askText(sock, jid, '😕 לא הצלחתי לבנות את הסטיקר מההקלטה — נסו שוב.');
    } finally {
      for (const f of mediaFiles(pend)) { try { fs.unlinkSync(f); } catch {} }
      try { assets?.cleanup(); } catch {}
    }
    return true;
  }

  // עיצוב בלבד — שומרים אותו ומבקשים שיר
  if (!isSkip && picked && !rest) {
    pend.styleId = picked;
    pend.at = Date.now();
    console.log(`🎨 media: design=${picked} → asking song`);
    await askText(sock, jid, SONG_ASK_TEXT);
    return true;
  }

  // "בלי", או עיצוב שנבחר ועכשיו ממתינים לשיר
  if (isSkip || (!rest && pend.styleId)) {
    takePending(key);
    try {
      const c = coverFor(pend);
      const png = await renderStyle(styleId || 'plain', c);
      await sock.sendMessage(jid, { sticker: await webpSticker(png) }).catch(() => {});
      console.log(`🖼️ media: static sticker style=${styleId || 'plain'}`);
    } finally {
      for (const f of mediaFiles(pend)) { try { fs.unlinkSync(f); } catch {} }
    }
    return true;
  }

  if (!rest) return false;
  const { query, seg } = splitQuerySegment(rest);
  if (!query || query.length < 2) return false;
  const range = normSegment(seg ? { ...seg } : {});
  const finalStyle = styleId || 'plain';
  console.log(`🎵 media-song: style=${finalStyle} query="${query.slice(0, 40)}" ${range.start}-${range.start + range.seconds}s`);

  takePending(key);
  let assets = null;
  try {
    assets = await fetchSongAssets(query);
    const [artist, ...more] = String(assets.title || '').split(' - ');
    const title = more.length ? more.join(' - ') : query;
    const artistName = more.length ? artist : '';
    const c = coverFor(pend);
    await sendSoundSticker(sock, jid, {
      coverPath: c.coverPath,
      audioPath: assets.audioPath,
      title: c.title,
      artist: c.artist,
      styleId: finalStyle,
      start: range.start,
      seconds: range.seconds,
      emoji: '🎵',
    });
    try { noteRequest({ title, artist: artistName, coverUrl: assets.coverUrl }); } catch {}
    console.log(`🔉 media-song sent: style=${finalStyle} ← ${title.slice(0, 40)}`);
  } catch (e) {
    console.warn('🎵 media-song fail:', String(e?.message || e).slice(0, 140));
    await askText(sock, jid, `😕 לא מצאתי את "${query.slice(0, 40)}" — נסו שם שיר + זמר.`);
  } finally {
    for (const f of mediaFiles(pend)) { try { fs.unlinkSync(f); } catch {} }
    try { assets?.cleanup(); } catch {}
  }
  return true;
}

/** בחירת עיצוב ל"הסטיקר שלי" — ואז שיר, או ישר עם שיר באותה הודעה. */
async function tryMyStickerChoice(sock, jid, sender, text, msg) {
  const key = styleKey(jid, sender);
  const pend = myStickerPending.get(key);
  if (!pend || Date.now() - pend.at > MY_STICKER_TTL) {
    if (pend) { try { fs.unlinkSync(pend.avatarPath); } catch {} myStickerPending.delete(key); }
    return false;
  }
  const { styleId, rest } = parseDesignAndSong(text);
  if (!styleId) return false;
  myStickerPending.delete(key);
  dropStickerSong(key);
  keepPending(key, {
    mode: 'mine', avatarPath: pend.avatarPath, name: pend.name, styleId, at: Date.now(),
  });
  console.log(`🎧 mine: design=${styleId}${rest ? ` song="${rest.slice(0, 40)}"` : ' → asking song'}`);
  if (rest && rest.length >= 2) {
    await finishStickerSong(sock, jid, sender, msg, rest);
    return true;
  }
  await askText(sock, jid, SONG_ASK_TEXT);
  return true;
}

async function handleSongClipRequest(sock, msg) {
  if (!msg || msg.key?.fromMe) return;
  const jid = msg.key.remoteJid;
  if (msg.message?.reactionMessage || msg.message?.protocolMessage) return;
  const sender = msg.key.participant || jid;
  const raw = String(getTextMessage(msg) || '').replace(/[\u200e\u200f\u200b\u200c\u200d\ufeff]/g, '').trim();
  // בחר עיצוב לסטיקר האישי, ואז בקשת שיר (1/2/3/4 + קטע)
  // 🖼️ תמונה או סטיקר שנשלחו לקבוצה — מציעים עיצוב ושיר
  if (msg.message?.audioMessage) {
    await onIncomingAudio(sock, jid, sender, msg);
    return;
  }

  if (msg.message?.stickerMessage || msg.message?.imageMessage) {
    await onIncomingMedia(sock, jid, sender, msg);
    return;
  }

  // ממתינים לשיר עבור סטיקר (או עבור "הסטיקר שלי")
  if (stickerSongPending.has(styleKey(jid, sender))) {
    if (await finishStickerSong(sock, jid, sender, msg, raw)) return;
    if (!raw) return;
    return;
  }

  if (await tryMyStickerChoice(sock, jid, sender, raw, msg)) return;
  if (await trySongStyleChoice(sock, jid, sender, raw, msg)) return;

  // 🎯 משחק פעיל — כל הודעה נחשבת ניחוש, וניחוש לא נכון לא מקבל תגובה (בלי רעש)
  if (songGuess.has(jid)) {
    if (await tryGuessAnswer(sock, jid, sender, raw, msg)) return;
    return;
  }

  // 🧠 זיהוי כוונה מהטקסט החופשי — בלי פקודות
  const intent = detectIntent(raw);
  if (intent !== 'song') {
    try {
      if (intent === 'help' || intent === 'styles') await sendSongMenu(sock, jid);
      else if (intent === 'weekly') await sendWeeklyTop(sock, jid);
      else if (intent === 'mine') await sendMySticker(sock, jid, sender, msg);
      else if (intent === 'guess') await startGuess(sock, jid);
      else if (intent === 'surprise') {
        await sock.sendMessage(jid, { react: { text: '🎲', key: msg.key } }).catch(() => {});
        await offerSongStyles(sock, jid, sender, pickSeed(), msg);
      }
    } catch (e) {
      console.warn('🎵 intent fail:', String(e?.message || e).slice(0, 140));
      await sock.sendMessage(jid, { text: '😕 לא הצלחתי להשלים את זה — נסו שוב בעוד רגע.' }).catch(() => {});
    }
    return;
  }

  let text = raw
    .replace(/^[!/]\s*/, '')
    .replace(/^(?:סטיקר(?:\s*קולי)?|מדבקה|sound\s*sticker|שיר|שירים|מוזיקה|song|music|נגן|תשלח(?:\s*לי)?|תביא(?:\s*לי)?|תמצא(?:\s*לי)?)\s*[:\-]?\s*/i, '')
    .trim();
  if (!text) return;
  // 🎵 בקבוצת הסטיקרים כל מילה נחשבת בקשת שיר — בלי סינון ברכות ובלי מינימום תווים.
  // מספר בודד מדולג כשאין בחירה פתוחה, כדי שמספרי תפריט לא יהפכו לחיפוש שיר.
  const stickerGroup = !!SONG_CLIP_JID && jid === SONG_CLIP_JID;
  if (stickerGroup) {
    if (/^\d{1,2}$/.test(text) && !songStylePending.has(styleKey(jid, sender))) return;
  } else if (text.length < 2 || SONG_CLIP_NOISE.test(text)) return;
  console.log(`🎵 בקשת שיר: "${text.slice(0, 60)}"`);
  try {
    await offerSongStyles(sock, jid, sender, text, msg);
  } catch (e) {
    console.warn('🎵 styles fail:', String(e?.message || e).slice(0, 140));
    await sock.sendMessage(jid, { text: `😕 לא מצאתי את "${text.slice(0, 40)}" — נסו שם שיר + זמר.` }).catch(() => {});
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

  // ⭐ עליית רמה: ברכה + סטיקר של הרמה + המטבעות שכבר נזקפו בארנק
  setXpNotifier(async ({ jid, userId, name, to, coins }) => {
    try {
      const tagName = name || `@${String(userId).split('@')[0].split(':')[0].replace(/\D/g, '')}`;
      const sticker = await levelSticker(to).catch(() => null);
      if (sticker) await sock.sendMessage(jid, { sticker }).catch(() => {});
      const wallet = (await import('./wallet.js')).W(userId);
      const pts = Number(gdata(jid).points?.[userId] || 0);
      const need = XP_PER_LEVEL - (pts % XP_PER_LEVEL);
      await sock.sendMessage(jid, {
        text: [
          `🎉 *מזל טוב ${tagName}!*`,
          `⭐ עלית לרמה *${to}* — קיבלת *+${Number(coins || 0).toLocaleString('he-IL')}* 🪙`,
          wallet ? `👛 יתרה: ${Number(wallet.coins || 0).toLocaleString('he-IL')} 🪙 · עוד ${need} XP לרמה ${to + 1}` : '',
        ].filter(Boolean).join('\n'),
      });
    } catch (e) {
      console.warn('level up announce:', String(e?.message || e).slice(0, 120));
    }
  });

  // עטיפת שליחה: כל הודעה שהבוט שולח נרשמת, כדי לזהות אותה ולדלג עליה
  // + שורת קבוצה-ראשית אוטומטית בסוף כל הודעת טקסט/כיתוב (אם MAIN_GROUP_URL הוגדר)
  const rawSend = sock.sendMessage.bind(sock);
  sock.sendPrivateRaw = rawSend; // 📝 רישום לסטטוס (status-signup.js): היחיד שמותר לו לענות בפרטי — עוקף את חסימת הפרטי שלמטה
  sock.sendMessage = (...args) => {
    // 🔒 שליחה לקבוצות רק לקבוצות שהוגדרו במפורש (SEND_GROUPS). פרטי/סטטוס/ערוצים — חופשי
    // 🔇 פרטי: הבוט לא כותב שום הודעה בצ'אט פרטי (קבוצות/סטטוס/ערוצים — כרגיל)
    if (/@(s\.whatsapp\.net|lid)$/.test(String(args[0] || ''))) {
      // 👑 לבעלים מותר לקבל תשובות בפרטי (לניהול ספריית הסטיקרים וכו')
      const _dmTo = String(args[0]);
      const _dmOwner = _dmTo.split('@')[0].replace(/\D/g, '') === OWNER_DIGITS || resolveOwnPhone(_dmTo) === OWNER_DIGITS;
      if (!_dmOwner) {
        console.log(`🔇 חסום (פרטי): ${_dmTo.split('@')[0].slice(-4)}`);
        return Promise.resolve(undefined);
      }
    }
    // 📣 קבוצת יעד לפרסום: שולחים בה אך ורק פרסומים — שום תגובה, ברכה או התראה
    if (String(args[0] || '').endsWith('@g.us') && isPublishTarget(String(args[0])) && !isPublishContent(args[1])) {
      console.log(`📣 חסום: הודעה לא-פרסומית בקבוצת פרסום ${args[0]}`);
      return Promise.resolve(undefined);
    }
    // 📺 קבוצת שורטים: רק וידאו (בלי שום טקסט)
    if (isShortsGroup(String(args[0] || ''))) {
      if (!args[1]?.video) { console.log('📺 חסום (קבוצת שורטים): לא וידאו'); return Promise.resolve(undefined); }
      return rawSend(...args);
    }
    if (String(args[0] || '').endsWith('@g.us') && String(args[0]) !== contactsJid && !config.SEND_GROUPS.includes(String(args[0])) && !config.ALLOWED_GROUPS.includes(String(args[0])) && !isDealTarget(String(args[0])) && !isPublishGroup(String(args[0]))) {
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
      // 🎵 קבוצת הקליפים: כיתוב נקי, בלי כותרות פרסומיות
      const isClipGroup = !!SONG_CLIP_JID && toJid === SONG_CLIP_JID;
      const header = (skipAd || isJobsGroup || isClipGroup) ? '' : proHeader();
      const footer = (isJobsGroup || isClipGroup) ? '' : donateFooter();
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
    setInterval(() => fireDueReminders(activeSock).catch(() => {}), 20000).unref?.();
    startAssistantJobs(() => activeSock);
    setInterval(() => { try { schedulerOps(activeSock); } catch (e) { console.warn('ops:', String(e?.message || e).slice(0, 100)); } }, 3000);
  }

  // 🎵 הגדרת קבוצת קליפי השירים (מפוענח אחרי שהחיבור נפתח)
  const setupSongClipGroup = async () => {
    if (!(SONG_CLIP_INVITE || SONG_CLIP_JID)) return;
    try {
      let jid = SONG_CLIP_JID;
      if (!jid && SONG_CLIP_INVITE) {
        const info = await sock.groupGetInviteInfo(SONG_CLIP_INVITE).catch((e) => {
          console.warn('🎵 groupGetInviteInfo fail:', String(e?.message || '').slice(0, 120));
          return null;
        });
        if (info?.id) {
          jid = info.id;
          console.log(`🎵 קישור ההזמנה פוענח: ${info.subject || ''} → ${jid}`);
        }
      }
      if (!jid) return;
      // החברות נבדקת מול רשימת הקבוצות של הבוט (המשתתפים מופיעים כ-@lid ולא כמספר טלפון)
      const joined0 = await sock.groupFetchAllParticipating().catch(() => ({}));
      const isMember = (m, list) => !!list?.[jid] || !!m?.participants?.some((p) => !!p?.id);
      let meta = await sock.groupMetadata(jid).catch(() => null);
      if (!isMember(meta, joined0) && SONG_CLIP_INVITE) {
        const joined = await sock.groupAcceptInvite(SONG_CLIP_INVITE).catch((e) => {
          console.warn('🎵 הצטרפות לקבוצת הקליפים נכשלה:', String(e?.message || '').slice(0, 120));
          return null;
        });
        if (joined) console.log(`🎵 הצטרפתי לקבוצת הקליפים: ${joined}`);
        meta = await sock.groupMetadata(jid).catch(() => null);
      }
      const inGroup = isMember(meta);
      console.log(`🎵 קבוצה "${meta?.subject || '?'}" — ${meta?.participants?.length || 0} חברים, הבוט ${inGroup ? 'בפנים ✅' : 'לא בפנים ❌'}`);
      SONG_CLIP_JID = jid;
      if (!config.ALLOWED_GROUPS.includes(jid)) config.ALLOWED_GROUPS.push(jid);
      if (!config.SEND_GROUPS.includes(jid)) config.SEND_GROUPS.push(jid);
      console.log(`🎵 קבוצת קליפי שירים מוכנה: ${jid}`);
    } catch (e) {
      console.warn('🎵 song group setup:', String(e?.message || '').slice(0, 100));
    }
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
      try {
        const _credit = `${String(config.BOT_NAME).replace(/\s*🤖\s*/g, ' ').trim()} 🤖 · נבנה ע"י ${config.BOT_CREATOR} 👑`;
        Promise.resolve(sock.updateProfileStatus(_credit)).catch(() => {});
      } catch {}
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
      setTimeout(() => setupSongClipGroup().catch(() => {}), 3000);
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
        for (const p of pids) { if (p) registerJoin(id, p); }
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
          if (gd.toggles.joinBonus) {
            const w = W(p, name);
            if (w && !w.joinBonus) {
              w.joinBonus = true;
              addCoinsPublic(w, 100, 'מענק הצטרפות');
              msg += '\n\n🎁 קיבלת 100 🪙 במתנה — כתוב !ארנק כדי לראות.';
            }
          }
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
  // 🗳️ הצבעות בסקרים מגיעות בחלק מהגרסאות כ-messages.update — מטפלים גם שם
  sock.ev.on('messages.update', (updates) => {
    try {
      for (const u of updates || []) {
        const jid = u?.key?.remoteJid;
        if (!jid) continue;
        const up = u?.update || {};
        const items = [];
        for (const p of up.pollUpdates || []) items.push(p);
        if (up.pollUpdateMessage) items.push(up.pollUpdateMessage);
        if (up.message?.pollUpdateMessage) items.push({ ...up.message.pollUpdateMessage, _wrapped: true });
        if (!items.length) continue;
        console.log(`🗳️ poll update ב-${jid} (${items.length})`);
        for (const it of items) {
          const creationKey = it.pollUpdateMessageKey || it.pollCreationMessageKey || it.pollCreationMessage?.key || up.key || u.key;
          const vote = it.vote || it.pollUpdateMessage?.vote || (it._wrapped ? it.vote : undefined);
          if (!creationKey?.id || !vote) { console.warn('poll update: חסר מפתח/הצבעה'); continue; }
          const pseudo = {
            key: {
              remoteJid: jid,
              participant: u.key.participant || it.voterPn || it.senderJid || jid,
              participantAlt: u.key.participantAlt || it.voterLid || undefined,
              id: u.key.id,
              fromMe: false,
            },
            message: { pollUpdateMessage: { pollCreationMessageKey: creationKey, vote, senderTimestampMs: it.senderTimestampMs } },
            pushName: u.pushName || '',
          };
          handlePollVote({ sock, msg: pseudo })
            .then((ok) => { if (ok) console.log(`🗳️ הצבעה נרשמה ב-${jid}`); })
            .catch((e) => console.warn('poll vote (update):', String(e?.message || e).slice(0, 120)));
        }
      }
    } catch (e) {
      console.warn('messages.update:', String(e?.message || e).slice(0, 120));
    }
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
        // 🗳️ הצבעה בסקר טריוויה — מפענחים ועונים למצביע אם צדק
        if (msg?.message?.pollUpdateMessage) {
          handlePollVote({ sock, msg }).catch((e) => console.warn('poll vote:', String(e?.message || e).slice(0, 120)));
          return;
        }
        // 👑 "מי יצר/בנה אותך" — תשובה קבועה, בלי מודל (שלא ימציא יוצר)
        if (!msg.key.fromMe) {
          const _ct = (getTextMessage(msg) || '').trim();
          if (_ct && _ct.length <= 80 && CREATOR_Q.test(_ct)) {
            await sock.sendMessage(msg.key.remoteJid, { text: AI_CREATOR_LINE }).catch(() => {});
            return;
          }
        }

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
        // 🔗 כספת קישורים — קולט קישורי הזמנה מכל קבוצה, גם אם הבוט מושתק/לא פעיל שם
        if (isGroup) {
          try {
            const _capText = getTextMessage(msg);
            if (_capText && /chat\.whatsapp\.com\//i.test(_capText)) {
              const added = captureLinks(remoteJid, _capText, msg.pushName || '', msg.key.participant || remoteJid);
              if (added) console.log(`🔗 נשמרו ${added} קישורי קבוצה חדשים (${linksCount()} סה״כ)`);
            }
          } catch {}
        }
        if (isGroup && isShortsGroup(remoteJid)) return; // 📺 קבוצת שורטים — לא מגיב לכלום
        if (/@(s\.whatsapp\.net|lid)$/.test(remoteJid) && !msg.key.fromMe && !isOwnerMsg(msg, remoteJid)) return; // 🔇 פרטי — לא מגיב (למעט הבעלים)
        // 📣 פרסום מהבעלים בפרטי (טקסט/תמונה/סרטון/מסמך) לכל קבוצות היעד
        if (!isGroup && isOwnerMsg(msg, remoteJid)) {
          try {
            const dmRaw = (getTextMessage(msg) || '').trim();
            const dmText = dmRaw.replace(/^[!.]\s*/, '');
            const ownMedia = msg.message?.imageMessage ? 'image'
              : msg.message?.videoMessage ? 'video'
              : (msg.message?.documentMessage ? 'document' : (msg.message?.audioMessage ? 'audio' : null));
            if (ownMedia) {
              // שומרים את המדיה האחרונה של הבעלים — לפרסום עם הפקודה "פרסם"
              ownerPending.set(remoteJid, { msg, at: Date.now() });
              if (ownerPending.size > 20) ownerPending.delete(ownerPending.keys().next().value);
              if (!/^פרסם/.test(dmText)) {
                // לא פקודת פרסום — ממשיכים כרגיל (סטיקר/תמונה/אחר)
                if (!dmText) {
                  await sock.sendMessage(remoteJid, { text: `📣 שמרתי את המדיה. לפרסום בכל ${targetList().length} קבוצות: כתוב *פרסם*` }).catch(() => {});
                }
                return;
              }
            }

            const mAdd = dmText.match(/^פרסם-הוסף\s+(.+)$/is);
            if (mAdd) {
              const arg = mAdd[1].trim();
              let gid = '';
              if (arg.endsWith('@g.us')) gid = arg;
              else if (/chat\.whatsapp\.com\//i.test(arg)) {
                const code = arg.split('chat.whatsapp.com/')[1].split(/[?\s]/)[0];
                const info = await sock.groupGetInviteInfo(code).catch(() => null);
                gid = info?.id || '';
              } else {
                const known = knownGroupsNow();
                const hits = Object.entries(known).filter(([, v]) => String(v?.subject || '').toLowerCase().includes(arg.toLowerCase()));
                if (hits.length === 1) gid = hits[0][0];
                else if (hits.length > 1) {
                  await sock.sendMessage(remoteJid, { text: `יש כמה התאמות:\n${hits.slice(0, 8).map(([j, v]) => `• ${v?.subject || j}\n  ${j}`).join('\n')}\nשלח את המזהה המלא.` });
                  return;
                }
              }
              if (!gid) {
                await sock.sendMessage(remoteJid, { text: 'לא מצאתי את הקבוצה. שלח מזהה (@g.us), קישור הזמנה, או שם מדויק.' });
                return;
              }
              const r = addTarget(gid);
              const subj = knownGroupsNow()[gid]?.subject || gid;
              await sock.sendMessage(remoteJid, { text: r.ok ? `✅ נוספה: ${subj}\nסה״כ ${r.count} קבוצות יעד.` : `ℹ️ ${r.error} (${r.count ?? targetList().length} יעדים)` });
              return;
            }

            const mRem = dmText.match(/^פרסם-הסר\s+(.+)$/is);
            if (mRem) {
              const arg = mRem[1].trim();
              let gid = arg.endsWith('@g.us') ? arg : '';
              if (!gid) {
                const known = knownGroupsNow();
                const hits = Object.entries(known).filter(([, v]) => String(v?.subject || '').toLowerCase().includes(arg.toLowerCase()));
                if (hits.length === 1) gid = hits[0][0];
              }
              if (!gid) {
                const idx = Number(arg);
                const list0 = targetList();
                if (idx >= 1 && idx <= list0.length) gid = list0[idx - 1];
              }
              const r = removeTarget(gid);
              await sock.sendMessage(remoteJid, { text: r.ok ? `🗑️ הוסרה. נותרו ${r.count} קבוצות יעד.` : `ℹ️ ${r.error}` });
              return;
            }

            if (/^סנכרן-קישורים(?:\s+(\d+))?$/i.test(dmText)) {
              const lim = Number((dmText.match(/(\d+)/) || [])[1] || 15);
              const jids = Object.keys(knownGroupsNow()).filter((j) => j.endsWith('@g.us'));
              await sock.sendMessage(remoteJid, { text: `📇 מסנכרן קישורי הזמנה ל-${Math.min(lim, jids.length)} קבוצות…` });
              syncGroupInvites(sock, jids, { limit: lim, refreshDays: 0 })
                .then((r) => sock.sendMessage(remoteJid, { text: `📇 נוספו ${r.ok} קישורים, ${r.denied} קבוצות שבהן אני לא מנהל (אין לי הרשאה ליצור קישור). נשארו ${r.remaining}.` }))
                .catch((e) => sock.sendMessage(remoteJid, { text: `😕 ${String(e?.message || e).slice(0, 80)}` }));
              return;
            }

            if (/^בדוק-קישורים(?:\s+(\d+))?$/i.test(dmText)) {
              const lim = Number((dmText.match(/(\d+)/) || [])[1] || 25);
              await sock.sendMessage(remoteJid, { text: `🔎 בודק ${lim} קישורים מול וואטסאפ — זה לוקח בערך ${Math.ceil((lim * 0.9) / 60)} דקות…` });
              validateLinks(sock, { limit: lim })
                .then((r) => sock.sendMessage(remoteJid, { text: `🔗 נבדקו ${r.checked} קישורים: ${r.ok} תקינים, ${r.bad} לא זמינים. נשארו לבדיקה: ${r.remaining}.\nלצפייה: פאנל הניהול → 🔗` }))
                .catch((e) => sock.sendMessage(remoteJid, { text: `😕 בדיקה נכשלה: ${String(e?.message || e).slice(0, 80)}` }));
              return;
            }

            if (/^פרסם-רשימה$/i.test(dmText)) {
              const list0 = targetList();
              if (!list0.length) {
                await sock.sendMessage(remoteJid, { text: '📭 אין קבוצות יעד. הוסף עם: פרסם-הוסף <שם/קישור>' });
                return;
              }
              const known = knownGroupsNow();
              const lines = list0.map((j, i) => `${i + 1}. ${known[j]?.subject || j}\n   ${j}`);
              await sock.sendMessage(remoteJid, { text: `📣 *קבוצות הפרסום* (${list0.length})\n\n${lines.join('\n')}\n\nלהסרה: פרסם-הסר <מספר>` });
              return;
            }

            if (/^פרסם-(הפסק|כבה|off)$/i.test(dmText)) {
              setPublishEnabled(false);
              await sock.sendMessage(remoteJid, { text: '⏸️ הפרסום הושבת. להפעלה: פרסם-המשך' });
              return;
            }
            if (/^פרסם-(המשך|הפעל|on)$/i.test(dmText)) {
              setPublishEnabled(true);
              await sock.sendMessage(remoteJid, { text: `▶️ הפרסום הופעל — ${targetList().length} קבוצות יעד.` });
              return;
            }

            const mPub = dmText.match(/^פרסם(?:\s+([\s\S]+))?$/i);
            if (mPub) {
              const typed = (mPub[1] || '').trim();
              const [kind, mediaMsg] = ownMedia ? [ownMedia, msg] : [null, null];
              const quoted = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
              const quotedCtx = msg.message?.extendedTextMessage?.contextInfo;
              const qText = quoted ? (quoted.conversation || quoted.extendedTextMessage?.text || quoted.imageMessage?.caption || quoted.videoMessage?.caption || '') : '';
              const qKind = quoted?.imageMessage ? 'image' : quoted?.videoMessage ? 'video' : quoted?.documentMessage ? 'document' : quoted?.audioMessage ? 'audio' : null;

              let payload = null;
              let useMedia = kind ? { msg, kind } : (qKind ? { msg: { key: { remoteJid, id: quotedCtx.stanzaId, fromMe: false }, message: quoted }, kind: qKind } : null);
              if (!useMedia) {
                const pend = ownerPending.get(remoteJid);
                if (pend && Date.now() - pend.at < 15 * 60 * 1000) {
                  const pm = pend.msg.message || {};
                  const pk = pm.imageMessage ? 'image' : pm.videoMessage ? 'video' : pm.documentMessage ? 'document' : pm.audioMessage ? 'audio' : null;
                  if (pk) { useMedia = { msg: pend.msg, kind: pk }; ownerPending.delete(remoteJid); }
                }
              }
              if (useMedia) {
                await sock.sendMessage(remoteJid, { text: '⏳ מוריד את המדיה ומפרסם…' }).catch(() => {});
                try {
                  const buf = await downloadMediaMessage(useMedia.msg, 'buffer', {});
                  const meta = useMedia.msg.message?.[`${useMedia.kind}Message`] || {};
                  payload = { media: { kind: useMedia.kind, buffer: buf, mimetype: meta.mimetype, caption: (typed || meta.caption || qText || '').slice(0, 900), fileName: meta.fileName } };
                } catch (e) {
                  await sock.sendMessage(remoteJid, { text: `😕 לא הצלחתי להוריד את המדיה (${String(e?.message || e).slice(0, 60)})` });
                  return;
                }
              } else {
                const body = typed || qText;
                if (!body) {
                  await sock.sendMessage(remoteJid, { text: `📣 מה לפרסם?\n• פרסם <טקסט> — טקסט\n• שלח תמונה/סרטון ואז פרסם — מדיה\n• השב על הודעה עם פרסם — אותה הודעה\n\nניהול: פרסם-רשימה · פרסם-הוסף <קבוצה> · פרסם-הסר <מספר> · פרסם-הפסק / פרסם-המשך` });
                  return;
                }
                payload = { text: body };
              }
              const res = await publishOwnerContent(sock, payload, remoteJid);
              await sock.sendMessage(remoteJid, {
                text: res.ok
                  ? `✅ פורסם ל-${res.sent}/${res.total} קבוצות${res.failed?.length ? `\n❌ נכשלו ${res.failed.length}` : ''}`
                  : `⚠️ ${res.error}`,
              });
              return;
            }
          } catch (e) {
            console.warn('publish dm:', String(e?.message || e).slice(0, 120));
          }
        }

        // 📣 קבוצת יעד לפרסום — הבוט לא מגיב לכלום, רק מפרסם כשהוא מתבקש
        if (isGroup && isPublishTarget(remoteJid)) return;

        // 📇 קבוצת אנשי הקשר — מענה בלעדי: חיפוש לפי שם/מילה/מספר, עם או בלי !
        if (isGroup && contactsJid && remoteJid === contactsJid) {
          try {
            const _raw = String(getTextMessage(msg) || '').trim();
            const q = _raw.replace(/^[!./]\s*/, '').trim();
            if (q) {
              const listM = q.match(/^(אנשי-קשר|רשימת-אנשים|אנשים|contacts)(?:\s+(\d{1,3}))?$/i);
              if (listM) {
                const r = listContacts(Number(listM[2] || 1));
                await sock.sendMessage(remoteJid, { text: r.text });
                return;
              }
              const findM = q.match(/^(חפש-איש|מצא-איש|חיפוש-איש|find-person)\s+([\s\S]+)$/i);
              if (findM) {
                const needle = findM[2].trim();
                const hits = searchContacts(needle, 6);
                await sock.sendMessage(remoteJid, {
                  text: hits.length ? hits.map((c) => contactCard(c)).join('\n\n') : `🔍 לא מצאתי "${needle}" (${contactsCount()} רשומות).`,
                });
                return;
              }
              const numM = q.match(/^(כרטיס-איש|איש|contact)\s+(\d{1,4})$/i);
              if (numM) {
                const c = findByNumber(numM[2]);
                await sock.sendMessage(remoteJid, { text: c ? contactCard(c) : `לא מצאתי רשומה ${numM[2]}.` });
                return;
              }
              const last = contactsAutoAt.get(remoteJid) || 0;
              if (Date.now() - last > 2500) {
                const runs = (q.match(/\+?\d[\d\-\s()]{6,18}\d/g) || []).map((x) => x.replace(/\D/g, '')).filter((d) => d.length >= 7);
                for (const d of runs) {
                  const byNum = searchContacts(d, 3);
                  if (byNum.length) {
                    contactsAutoAt.set(remoteJid, Date.now());
                    await sock.sendMessage(remoteJid, { text: byNum.map((c) => contactCard(c)).join('\n\n') });
                    return;
                  }
                }
                const hits = matchMention(q, 3);
                if (hits.length) {
                  contactsAutoAt.set(remoteJid, Date.now());
                  await sock.sendMessage(remoteJid, { text: hits.map((c) => contactCard(c)).join('\n\n') });
                  return;
                }
              }
            }
          } catch (e) {
            console.warn('contacts group:', String(e?.message || e).slice(0, 120));
          }
          return;
        }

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
        if (!isGroupAllowed(remoteJid, isGroup) && remoteJid !== (config.MGMT_GROUP || '') && remoteJid !== contactsJid) {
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
                await sendTyping(sock, remoteJid, 250);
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
              await sendTyping(sock, remoteJid, 250);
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
              await sendTyping(sock, remoteJid, 250);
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
          xpMessage(remoteJid, sender, msg.pushName || '');
          bumpMission(remoteJid, sender, 'msg');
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
              tr.answered = tr.answered || [];
              if (letter === tr.correct) {
                gd.trivia = null;
                saveStore();
                xpGain(remoteJid, sender, msg.pushName || '', 5);
                bumpMission(remoteJid, sender, 'trivia');
                await sock.sendMessage(remoteJid, { text: `🎉 *נכון מאוד!* התשובה: ${tr.correct}${tr.options ? `) ${tr.options[['א', 'ב', 'ג', 'ד'].indexOf(tr.correct)]}` : ''}\n+5 XP! (${(msg.pushName || 'שחקן')})` });
              } else if (!tr.answered.includes(sender)) {
                tr.answered.push(sender);
                saveStore();
                await sock.sendMessage(remoteJid, { text: `❌ *${letter}* — לא נכון. נסו שוב! (${(msg.pushName || 'שחקן')})` });
              }
            }
          } else if (tr && Date.now() >= tr.until) {
            gd.trivia = null;
            saveStore();
            await sock.sendMessage(remoteJid, { text: `⏰ הזמן נגמר! התשובה הנכונה: ${tr.correct}` });
          }
          // ❓ חידון AI — תשובה במספר
          if (!rawText.startsWith(prefix) && /^[1-4]$/.test(String(rawText).trim()) && aiQuizOf(remoteJid)) {
            const ar = answerAiQuiz(remoteJid, sender, msg.pushName || gd.names[sender] || '', String(rawText).trim());
            if (ar) { await sock.sendMessage(remoteJid, { text: ar.text }); return; }
          }
          // 🎤 חידון "מי אמר את זה" — תשובה במספר
          if (!rawText.startsWith(prefix) && /^[1-4]$/.test(String(rawText).trim()) && quizActive(remoteJid)) {
            const qr = quizAnswer(remoteJid, sender, String(rawText).trim());
            if (qr) { await sock.sendMessage(remoteJid, { text: qr.text }); return; }
          }

          // 🎮 תשובות בלי ! — משחקים (איקס-עיגול / מילים-מעורבבות / מלחמת-משפטים) ואז סקר
          const tRaw = (rawText || '').trim();
          const isPlainNum = !rawText.startsWith(prefix) && /^\d+$/.test(tRaw);
          // 🪢 איש תלוי — אות בודדת (או המילה השלמה) בלי !
          if (!rawText.startsWith(prefix) && tRaw && hangmanActive(remoteJid) && /^[\u05d0-\u05eaA-Za-z]{1,20}$/.test(tRaw)) {
            const hSender = msg.key.participant || remoteJid;
            const hres = hangmanGuess(remoteJid, hSender, msg.pushName || gd.names[hSender] || 'שחקן', tRaw);
            if (hres) { await sock.sendMessage(remoteJid, { text: hres.text }); return; }
          }
          if (!rawText.startsWith(prefix) && tRaw && gd.scramble && !isPlainNum) {
            if (isScrambleAnswer(tRaw, gd.scramble.word)) {
              const word = gd.scramble.word;
              gd.scramble = null;
              saveStore();
              xpGain(remoteJid, sender, msg.pushName || '', 3);
              const nm = msg.pushName || gd.names[sender] || 'שחקן';
              await sock.sendMessage(remoteJid, { text: `✅ *נכון!* ${nm} פיצח/ה את "*${word}*" — *+3 נקודות!* 🎉` });
            } else {
              gd.scramble.attempts = (gd.scramble.attempts || 0) + 1;
              saveStore();
            }
          }
          // 🎨 בחירת עיצוב לפי שם ("מסגרת זהב") — רק למי שממתין לבחירה
          if (!isPlainNum && tRaw && songStylePending.has(styleKey(remoteJid, sender))) {
            if (await trySongStyleChoice(sock, remoteJid, sender, tRaw, msg)) return;
          }
          if (isPlainNum) {
            const nNum = +tRaw;
            // 🎨 בחירת עיצוב לסטיקר השיר — רק מי שביקש, רק מספר מהתצוגה
            if (await trySongStyleChoice(sock, remoteJid, sender, tRaw, msg)) return;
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
                  xpGain(remoteJid, w, gd.names[w] || '', 10);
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
                    // 🔇 לא מקצים — משתיקים עד שהבעלים/מנהל יחליט (!שחרר / !קיק)
                    muteUser(gdMod, modSender);
                    saveStore();
                    await sock.sendMessage(remoteJid, {
                      text: `${icon} ${delText}\n🔇 ${who} הושתק אחרי 3 אזהרות — הודעותיו יימחקו עד שהבעלים יחליט מה לעשות איתו.\nלשחרור: ${prefix}שחרר · להרחקה: ${prefix}קיק`,
                      mentions: [modSender],
                    });
                  } else {
                    await sock.sendMessage(remoteJid, { text: `${icon} ${delText} (אזהרה ${n}/3) (${who})`, mentions: [modSender] });
                  }
                };
                if (phishingEnabled(remoteJid) && isSuspiciousLink(rawText)) { await punish('🎣', 'קישור חשוד (פישינג) נמחק.'); return; }
                if (T.antiSticker && hasSticker) { await punish('🧷', 'סטיקר נמחק (סטיקרים אסורים בקבוצה).'); return; }
                if (T.antilink && hasBlockedLink(rawText, gdMod.linkAllow)) {
                  if (isNewbie(remoteJid, modSender, 24) && !isMuted(gdMod, modSender)) {
                    await deleteMsg(sock, remoteJid, msg);
                    muteUser(gdMod, modSender);
                    saveStore();
                    await sock.sendMessage(remoteJid, {
                      text: `🚪 ${who} הצטרף/ה עכשיו ושלח/ה קישור — ההודעה נמחקה והמשתמש הושתק עד שמישהו מהמנהלים ישחרר.`,
                      mentions: [modSender],
                    });
                    return;
                  }
                  await punish('🔗', 'קישורים חסומים בקבוצה! ההודעה נמחקה.');
                  return;
                }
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
        // 🔗 שאלו "מה הקישור לקבוצה" → הבוט מחזיר את לינק ההזמנה של הקבוצה הזו
        if (isGroup && rawText && !msg.key.fromMe) {
          const _lkRaw = String(rawText).replace(/[\u200e\u200f\u200b\u200c\u200d\ufeff]/g, '').replace(new RegExp(`^\\s*${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), '').replace(/@\d+/g, '').trim();
          const _hasLinkWord = /(קישור|קישורים|לינק|לינקים|הזמנה|הזמנות|invite|link)/i.test(_lkRaw);
          const _hasGroupWord = /(קבוצה|קבוצת|בקבוצה|גרופ|group|כאן|שלנו|הזו|הזה)/i.test(_lkRaw);
          const _isCmd = /^(קישורים|אנטי-קישורים|קישורים-מותרים|לינקים-מותרים|antilink|linkallow|פיצר|פיצרים)(\s|$)/i.test(_lkRaw);
          const _gdLk = gdata(remoteJid);
          const _botMuted = !!(_gdLk.botMutedUntil && Date.now() < _gdLk.botMutedUntil);
          if (_hasLinkWord && _hasGroupWord && !_isCmd && !_botMuted) {
            const _now = Date.now();
            const _last = inviteCooldown.get(remoteJid) || 0;
            if (_now - _last < 15000) return;
            inviteCooldown.set(remoteJid, _now);
            let _code = null;
            const _c = inviteCache.get(remoteJid);
            if (_c && _now - _c.at < 10 * 60 * 1000) _code = _c.code;
            if (!_code) {
              try { _code = await sock.groupInviteCode(remoteJid); } catch (e) { _code = null; }
              if (_code) inviteCache.set(remoteJid, { code: _code, at: _now });
            }
            const _link = _code ? `https://chat.whatsapp.com/${_code}` : null;
            if (_link) {
              let _name = '';
              try { _name = (await getGroupMeta(sock, remoteJid))?.subject || ''; } catch {}
              await sock.sendMessage(remoteJid, {
                text: `🔗 *קישור ההזמנה${_name ? ` של "${_name}"` : ''}:*\n${_link}`,
              }, { quoted: msg });
            } else {
              await sock.sendMessage(remoteJid, {
                text: `😢 אני לא מצליח להוציא קישור הזמנה — צריך שאני אהיה *מנהל* בקבוצה. קדמו אותי ונסו שוב.`,
              }, { quoted: msg });
            }
            return;
          }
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
        } else if (isGroup && !mentioned && !hasImage && !isReplyToBot(msg) && CALLS_BOT_LEAD.test(text)) {
          // 🙋 פונים לבוט בשם ("בוט מה קורה", "מולטי, תכין...") — עונים גם בלי קידומת
          text = stripBotName(text) || 'שלום';
          assistantAddressed = true;
          console.log(`🙋 פנייה בשם הבוט ב-${remoteJid}: "${text.slice(0, 40)}"`);
        } else if (isGroup && remoteJid !== contactsJid && !mentioned && !hasImage && !isReplyToBot(msg)) {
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
        // 👛 ארנק — מטבעות גלובליים, חנות, יומי/עבודה/גלגל, העברות, בורסה/דו-קרב/שוד, ליגה
        {
          const _wOk = await handleWallet({
            sock,
            msg,
            jid: remoteJid,
            text,
            prefix,
            usedPrefix,
            isGroup: !!isGroup,
            sender: msg.key.participant || (msg.key.fromMe ? remoteJid : remoteJid),
            name: msg.pushName || '',
            isOwner: isOwnerMsg(msg, remoteJid),
            isAdmin: await (async () => {
              try {
                if (isOwnerMsg(msg, remoteJid)) return true;
                return await isSenderAdmin(sock, remoteJid, msg.key.participant || remoteJid);
              } catch { return false; }
            })(),
          }).catch((e) => (console.warn('wallet:', String(e?.message || e).slice(0, 120)), false));
          if (_wOk) return;
        }

        // 🔒 נעילות אוטומטיות — לילה / חלונות שקט
        {
          const _lOk = await handleLocks({
            sock,
            msg,
            jid: remoteJid,
            text,
            prefix,
            usedPrefix,
            isOwner: isOwnerMsg(msg, remoteJid),
            isAdmin: await (async () => {
              try {
                if (isOwnerMsg(msg, remoteJid)) return true;
                return await isSenderAdmin(sock, remoteJid, msg.key.participant || remoteJid);
              } catch { return false; }
            })(),
          }).catch((e) => (console.warn('locks:', String(e?.message || e).slice(0, 120)), false));
          if (_lOk) return;
        }

        // 📖 מדריך · 👤 תפריט פרטי · 💾 גיבוי · 📊 סיכום יומי · 🎖️ מנהל זמני
        {
          const isP = !isGroup;
          const uMsgs = (t) => /^(מדריך|פקודות|guide|מדריך-מלא|help-full)$/i.test(t);

          if (uMsgs(text)) {
            await sock.sendMessage(remoteJid, { text: guideText(prefix) });
            return;
          }

          // 🔎 עזרה ממוקדת — מחפש מילה במדריך
          {
            const hm = text.match(/^(עזרה|help|מדריך)\s+(.{2,30})$/i);
            if (hm) {
              const q = hm[2].trim().toLowerCase();
              const hits = guideText(prefix)
                .split('\n')
                .filter((l) => /[•🎯🖼📜📋]/.test(l) && l.toLowerCase().includes(q))
                .slice(0, 8);
              await sock.sendMessage(remoteJid, {
                text: hits.length
                  ? `🔎 *מה שמצאתי על "${hm[2].trim()}":*\n\n${hits.join('\n')}\n\nלמדריך המלא: ${prefix}מדריך`
                  : `🔎 לא מצאתי "${hm[2].trim()}" במדריך. נסה מילה אחרת, או ${prefix}מדריך למדריך המלא.`,
              });
              return;
            }
          }

          if (/^(מי-אמר|quote-quiz)$/i.test(text)) {
            const q = startQuoteQuiz(remoteJid);
            await sock.sendMessage(remoteJid, { text: q.ok ? q.text : `😕 ${q.error}` });
            return;
          }
          if (/^(אירוע|event)(?:\s|$)/i.test(text)) {
            if (!(await needAdmin())) return;
            const res = addGroupEvent(remoteJid, text.replace(/^(אירוע|event)\s*/i, '').trim(), msg.key.participant || '');
            await sock.sendMessage(remoteJid, {
              text: res.ok ? `🎪 נרשם אירוע: *${res.text}* — ${new Date(res.at).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}\nלהרשמה: !נרשם` : `😕 ${res.error}`,
            });
            return;
          }
          if (/^(אירועים|events)$/i.test(text)) {
            await sock.sendMessage(remoteJid, { text: eventsText(remoteJid).text });
            return;
          }
          if (/^(נרשם|אני-בפנים|rsvp)$/i.test(text)) {
            const r = rsvpEvent(remoteJid, msg.key.participant || remoteJid, msg.pushName || '', true);
            await sock.sendMessage(remoteJid, {
              text: r.ok ? `🎪 נרשמת ל-*${r.event.text}*. סה״כ ${r.count} נרשמו.` : `😕 ${r.error}`,
            });
            return;
          }
          if (/^(בטל-הרשמה|לא-מגיע|unrsvp)$/i.test(text)) {
            const r = rsvpEvent(remoteJid, msg.key.participant || remoteJid, msg.pushName || '', false);
            await sock.sendMessage(remoteJid, { text: r.ok ? `ביטלת את ההרשמה. סה״כ ${r.count} נרשמו.` : `😕 ${r.error}` });
            return;
          }
          {
            const m = text.match(/^סדר-יום(?:\s+(.+))?$/is);
            if (m) {
              const arg = (m[1] || '').trim();
              if (!arg) {
                await sock.sendMessage(remoteJid, { text: agendaText(remoteJid) });
                return;
              }
              const sub = arg.match(/^(הוסף|הוספה)\s+([\s\S]+)$/i);
              if (sub) {
                const r = agendaAdd(remoteJid, sub[2], msg.key.participant || remoteJid, msg.pushName || '');
                await sock.sendMessage(remoteJid, { text: r.ok ? `🗒️ נוסף לסדר היום (${r.n} פריטים). לצפייה: ${prefix}סדר-יום` : `😕 ${r.error}` });
                return;
              }
              const done = arg.match(/^סגור\s+(\d{1,2})$/i);
              if (done) {
                const it = agendaDone(remoteJid, done[1]);
                await sock.sendMessage(remoteJid, { text: it ? `✅ סומן כבוצע: ${it.t}` : 'לא מצאתי פריט כזה.' });
                return;
              }
              if (/^(נקה|איפוס)$/i.test(arg)) {
                if (!(await needAdmin())) return;
                const n = agendaClear(remoteJid);
                await sock.sendMessage(remoteJid, { text: `🗒️ סדר היום נוקה (${n} פריטים).` });
                return;
              }
              await sock.sendMessage(remoteJid, { text: `🗒️ שימוש: ${prefix}סדר-יום · ${prefix}סדר-יום הוסף <פריט> · ${prefix}סדר-יום סגור 2` });
              return;
            }
          }
          {
            const m = text.match(/^(הצעה|הצע|suggest)\s+([\s\S]+)$/is);
            if (m) {
              const r = addSuggestion(remoteJid, m[2], msg.key.participant || remoteJid, msg.pushName || '');
              await sock.sendMessage(remoteJid, {
                text: r.ok ? `💡 קיבלתי את ההצעה! (${r.n} הצעות עד כה)\nלהצבעה: ${prefix}בעד · לרשימה: ${prefix}הצעות` : `😕 ${r.error}`,
              });
              return;
            }
          }
          if (/^(הצעות|suggestions)$/i.test(text)) {
            await sock.sendMessage(remoteJid, { text: suggestionsText(remoteJid) });
            return;
          }
          {
            const m = text.match(/^בעד(?:\s+(\d{1,2}))?$/i);
            if (m) {
              const r = voteSuggestion(remoteJid, m[1] || 1, msg.key.participant || remoteJid);
              await sock.sendMessage(remoteJid, {
                text: r ? `${r.voted ? '👍 הצבעת' : '↩️ הסרת את ההצבעה'} עבור: ${r.item.t} (${r.votes} 👍)` : 'לא מצאתי הצעה כזו.',
              });
              return;
            }
          }
          {
            const m = text.match(/^(בחר|הגרל|pick)(?:\s+(\d{1,2}))?$/i);
            if (m) {
              const meta = await getGroupMeta(sock, remoteJid).catch(() => null);
              const pool = (meta?.participants || []).map((p) => p.id).filter((id) => id && !String(id).includes(sock.user?.id?.split(':')[0] || '###'));
              if (!pool.length) {
                await sock.sendMessage(remoteJid, { text: `🎯 לא הצלחתי לקרוא את חברי הקבוצה.` });
                return;
              }
              const want = Math.min(Number(m[2] || 1) || 1, 10);
              const picked = pickMembers(pool, want);
              const names = picked.map((id) => (gdata(remoteJid).names[id] || String(id).split('@')[0]));
              await sock.sendMessage(remoteJid, {
                text: want === 1 ? `🎯 הבוט בחר: *${names[0]}*` : `🎯 הבוט בחר ${want}:\n${names.map((n2, i) => `${i + 1}. ${n2}`).join('\n')}`,
                mentions: picked,
              });
              return;
            }
          }

          {
            const m = text.match(/^(מי-לא-פעיל|לא-פעילים|inactive)(?:\s+(\d{1,3}))?$/i);
            if (m) {
              if (!(await needAdmin())) return;
              const days = Number(m[2] || 30);
              const meta = await getGroupMeta(sock, remoteJid).catch(() => null);
              await sock.sendMessage(remoteJid, { text: inactiveText(remoteJid, days, meta?.participants || []) });
              return;
            }
          }

          if (/^(שמור-קישור|שמור-לינק|save-link)(?:\s+(.+))?$/is.test(text)) {
            const arg = text.replace(/^(שמור-קישור|שמור-לינק|save-link)\s*/i, '').trim();
            const url = extractUrl(arg) || extractUrl(quotedText || '');
            if (!url) {
              await sock.sendMessage(remoteJid, { text: `🔗 כתבו: ${prefix}שמור-קישור https://... (או הגיבו על הודעה עם קישור)` });
              return;
            }
            const r = await saveLink(remoteJid, url, msg.key.participant || remoteJid, msg.pushName || '');
            await sock.sendMessage(remoteJid, {
              text: r.ok ? `🔗 נשמר: *${r.title}*\n${url}\n\nלכל הקישורים: ${prefix}קישורים` : `😕 ${r.error}`,
            });
            return;
          }
          if (/^(קישורים|קישורים-שמורים|links)$/i.test(text)) {
            await sock.sendMessage(remoteJid, { text: linksText(remoteJid) });
            return;
          }
          {
            const m = text.match(/^(מחק-קישור|delete-link)\s+(\d{1,2})$/i);
            if (m) {
              if (!(await needAdmin())) return;
              const rem = deleteLink(remoteJid, Number(m[2]));
              await sock.sendMessage(remoteJid, { text: rem ? `🗑️ נמחק: ${rem.title}` : 'לא מצאתי קישור כזה.' });
              return;
            }
          }

          if (/^(מי-באים|רשימת-נרשמים|attendees)$/i.test(text)) {
            await sock.sendMessage(remoteJid, { text: whoComing(remoteJid).text });
            return;
          }

          if (/^(שמור|שמור-מדיה|אלבום-שמור)$/i.test(text)) {
            const ctxQ = msg.message?.extendedTextMessage?.contextInfo;
            const direct = msg.message?.imageMessage || msg.message?.videoMessage;
            const target = ctxQ?.quotedMessage && ctxQ.stanzaId
              ? { message: ctxQ.quotedMessage, key: { remoteJid, id: ctxQ.stanzaId, participant: ctxQ.participant || '' } }
              : direct ? msg : null;
            const media = target?.message?.imageMessage || target?.message?.videoMessage;
            if (!media) {
              await sock.sendMessage(remoteJid, { text: `🖼️ הגיבו על תמונה או סרטון עם ${prefix}שמור כדי להוסיף לאלבום הקבוצה.` });
              return;
            }
            try {
              const buf = await downloadMediaMessage(target, 'buffer', {});
              const res = addToAlbum(remoteJid, {
                by: msg.key.participant || remoteJid,
                name: msg.pushName || '',
                buf,
                mimetype: media.mimetype || '',
                caption: media.caption || '',
              });
              await sock.sendMessage(remoteJid, {
                text: res.ok
                  ? `🖼️ נשמר באלבום הקבוצה (${res.count} פריטים). לצפייה: ${prefix}אלבום`
                  : `😕 ${res.error}`,
              });
            } catch (e) {
              await sock.sendMessage(remoteJid, { text: `😕 לא הצלחתי להוריד את המדיה (${String(e?.message || e).slice(0, 60)})` });
            }
            return;
          }

          if (/^(אלבום|גלריה)(?:\s+(\d+))?$/i.test(text)) {
            const want = Number((text.match(/\s(\d+)\s*$/) || [])[1] || 5);
            const items = albumItems(remoteJid, want).reverse();
            if (!items.length) {
              await sock.sendMessage(remoteJid, { text: `🖼️ האלבום ריק. הגיבו על תמונה עם ${prefix}שמור כדי להתחיל.` });
              return;
            }
            await sock.sendMessage(remoteJid, { text: `🖼️ *אלבום הקבוצה* — ${items.length} אחרונים מתוך ${albumCount(remoteJid)}` });
            for (const it of items) {
              const cap = `📸 ${it.name || 'חבר/ה'} · ${new Date(it.at).toLocaleDateString('he-IL')}${it.caption ? `\n${it.caption}` : ''}`;
              try {
                const buf = fs.readFileSync(it.full);
                await sock.sendMessage(remoteJid, it.video ? { video: buf, caption: cap, gifPlayback: false } : { image: buf, caption: cap });
              } catch (e) {
                console.warn('album send:', String(e?.message || e).slice(0, 100));
              }
            }
            return;
          }

          // 📇 ספר אנשי קשר — רק בקבוצה שהוגדרה
          if (contactsJid && remoteJid === contactsJid) {
            const listM = text.match(/^(אנשי-קשר|רשימת-אנשים|אנשים|contacts)(?:\s+(\d{1,3}))?$/i);
            if (listM) {
              const r = listContacts(Number(listM[2] || 1));
              await sock.sendMessage(remoteJid, { text: r.text });
              return;
            }
            const findM = text.match(/^(חפש-איש|מצא-איש|מי-זה-באנשים|find-person)\s+([\s\S]+)$/i);
            if (findM) {
              const q = findM[2].trim();
              const hits = searchContacts(q, 6);
              if (!hits.length) {
                await sock.sendMessage(remoteJid, { text: `🔍 לא מצאתי "${q}" בספר אנשי הקשר (${contactsCount()} רשומות).` });
                return;
              }
              await sock.sendMessage(remoteJid, { text: hits.map((c) => contactCard(c)).join('\n\n') });
              return;
            }
            const numM = text.match(/^(כרטיס-איש|איש|contact)\s+(\d{1,4})$/i);
            if (numM) {
              const c = findByNumber(numM[2]);
              await sock.sendMessage(remoteJid, { text: c ? contactCard(c) : `לא מצאתי רשומה מספר ${numM[2]}.` });
              return;
            }
          }

          if (/^(זכור|תזכור-ש|learn)\s+(.+)$/is.test(text)) {
            const raw = text.replace(/^(זכור|תזכור-ש|learn)\s+/i, '');
            const r = rememberFact(remoteJid, raw, msg.key.participant || remoteJid, msg.pushName || '');
            await sock.sendMessage(remoteJid, {
              text: r.ok ? `📌 שמתי בזיכרון: *${r.key}* → ${r.value}\nלשליפה: ${prefix}מה-זה ${r.key}` : `😕 ${r.error}`,
            });
            return;
          }
          if (/^(מה-זה|מה זה|מה-זה\?)\s+(.+)$/is.test(text)) {
            const key = text.replace(/^(מה-זה|מה זה)\s*/i, '').replace(/\?$/, '').trim();
            const f = recallFact(remoteJid, key);
            await sock.sendMessage(remoteJid, {
              text: f ? `📌 *${key}:* ${f.value}${f.name ? `\n(נרשם ע"י ${f.name})` : ''}` : `לא מצאתי "${key}" בזיכרון. ללמד אותי: ${prefix}זכור ${key} = ...`,
            });
            return;
          }
          if (/^(זיכרון|מה-אתה-זוכר|memory)$/i.test(text)) {
            await sock.sendMessage(remoteJid, { text: memoryText(remoteJid) });
            return;
          }
          if (/^(שכח|מחק-זיכרון)\s+(.+)$/is.test(text)) {
            if (!(await needAdmin())) return;
            const key = text.replace(/^(שכח|מחק-זיכרון)\s+/i, '').trim();
            const ok = forgetFact(remoteJid, key);
            await sock.sendMessage(remoteJid, { text: ok ? `🗑️ מחקתי את "${key}" מהזיכרון.` : `לא מצאתי "${key}".` });
            return;
          }
          if (/^(חידון-ai|חידון\s+ai|ai-quiz)/i.test(text)) {
            const topic = text.replace(/^(חידון-ai|חידון\s+ai|ai-quiz)\s*/i, '').trim();
            await sendTyping(sock, remoteJid, 400);
            const q = await startAiQuiz(remoteJid, topic).catch((e) => ({ ok: false, error: String(e?.message || e).slice(0, 60) }));
            await sock.sendMessage(remoteJid, { text: q.ok ? q.text : `😕 ${q.error || 'לא הצלחתי'}` });
            return;
          }
          {
            const m = text.match(/^(חשב|חשבון|calc)\s+(.+)$/is);
            if (m) {
              const r = calcExpr(m[2]);
              await sock.sendMessage(remoteJid, {
                text: r ? `🧮 ${r.expr.replace(/\s+/g, ' ')} = *${Number(r.value).toLocaleString('he-IL', { maximumFractionDigits: 6 })}*` : `🧮 לא הצלחתי לחשב את זה. דוגמה: ${prefix}חשב 12*8+3`,
              });
              return;
            }
          }
          {
            const m = text.match(/^(גיל|בן-כמה|age)\s+(.+)$/is);
            if (m) {
              const a = ageInfo(m[2]);
              if (!a) {
                await sock.sendMessage(remoteJid, { text: `🎂 כתוב תאריך ככה: ${prefix}גיל 14.03.1995` });
                return;
              }
              const lines = [`🎂 *${a.years} שנים, ${a.months} חודשים ו-${a.days} ימים*`, `📅 ${a.totalDays.toLocaleString('he-IL')} ימים בסך הכול`];
              if (a.until === 0) lines.push('🎉 יום ההולדת היום!');
              else lines.push(a.until === 365 ? '🎉 יום ההולדת מחר!' : `⏳ ${a.until} ימים עד יום ההולדת הבא`);
              await sock.sendMessage(remoteJid, { text: lines.join('\n') });
              return;
            }
          }
          {
            const m = text.match(/^(ימים-עד|כמה-ימים|ספירה-לאחור|countdown)\s+(.+)$/is);
            if (m) {
              const r = daysUntil(m[2]);
              if (!r) {
                await sock.sendMessage(remoteJid, { text: `📅 כתוב תאריך ככה: ${prefix}ימים-עד 25.12` });
                return;
              }
              const ds = r.date.toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' });
              await sock.sendMessage(remoteJid, {
                text: r.diff === 0 ? `🎉 זה היום! (${ds})` : `📅 ${r.diff} ימים עד ${ds}`,
              });
              return;
            }
          }
          {
            const m = text.match(/^(מידע|ויקי|wiki)\s+(.{2,60})$/is);
            if (m) {
              await sendTyping(sock, remoteJid, 300);
              const w = await wikiSummary(m[2].trim()).catch(() => null);
              await sock.sendMessage(remoteJid, {
                text: w
                  ? `📚 *${w.title}*\n\n${w.extract.slice(0, 900)}${w.extract.length > 900 ? '…' : ''}\n\n🔗 ${w.url}`
                  : `😕 לא מצאתי מידע על "${m[2].trim()}". נסה ניסוח אחר.`,
              });
              return;
            }
          }

          {
            const m = text.match(/^(דוח-שבועי|weekly-report)\s*[:\-]?\s*(on|off|הפעל|כבה)?$/i);
            if (m) {
              const gd = gdata(remoteJid);
              if (!m[2]) {
                await sock.sendMessage(remoteJid, {
                  text: `📈 דוח שבועי אוטומטי: *${gd.toggles.weeklyReport ? 'פעיל ✅' : 'כבוי'}*\nכל יום ראשון ב-20:00 הבוט מסכם את השבוע בקבוצה.\n\n${prefix}דוח-שבועי on / off`,
                });
                return;
              }
              if (!(await needAdmin())) return;
              gd.toggles.weeklyReport = !!parseOnOff(m[2]);
              saveStore();
              await sock.sendMessage(remoteJid, {
                text: gd.toggles.weeklyReport ? '📈 דוח שבועי הופעל — כל ראשון ב-20:00.' : '📈 הדוח השבועי כובה.',
              });
              return;
            }
          }

          if (/^(סיכום-שבוע|weekly)$/i.test(text)) {
            await sock.sendMessage(remoteJid, { text: weeklySummary(remoteJid, userGains, prefix) });
            return;
          }

          {
            const m = text.match(/^(סגור|שקט|ששש)$/i);
            if (m) {
              const gd = gdata(remoteJid);
              if (isGroup && !(await needAdmin())) return;
              gd.botMutedUntil = Date.now() + 5 * 60 * 1000;
              saveStore();
              await sock.sendMessage(remoteJid, { text: '🔇 סגור — לא אכתוב כאן 5 דקות. לחזרה: !פתח-בוט (או פשוט תכתבו לי שוב)' });
              return;
            }
          }
          {
            const m = text.match(/^(ברכות|ברכות-זמנים|greetings)\s*[:\-]?\s*(on|off|הפעל|כבה|הכל)?$/i);
            if (m) {
              const arg = (m[2] || '').toLowerCase();
              if (!arg) {
                const stt = greetingStatus(remoteJid);
                await sock.sendMessage(remoteJid, {
                  text: `⏰ ברכות לפי שעות: *${stt.on ? 'פעיל ✅' : 'כבוי'}*${stt.global ? ' (גלובלי)' : ''}\n🌙 23:00 לילה טוב · ☀️ 06:00 בוקר טוב · 🕯️ שישי 15:00 שבת שלום · ✨ שבת 18:00 מוצאי שבוע טוב\n\n${prefix}ברכות on / off${isOwnerMsg(msg, remoteJid) ? ` · ${prefix}ברכות הכל — לכל הקבוצות` : ''}`,
                });
                return;
              }
              const on = /^(on|הפעל|הכל)$/i.test(arg);
              if (/^(הכל|all)$/i.test(arg)) {
                if (!isOwnerMsg(msg, remoteJid)) {
                  await sock.sendMessage(remoteJid, { text: '⛔ הפעלה לכולן — לבעלים בלבד.' });
                  return;
                }
                setGreetingGlobal(on);
                await sock.sendMessage(remoteJid, { text: on ? '⏰ ברכות הופעלו לכל הקבוצות ✅' : '⏰ ברכות כובו לכל הקבוצות.' });
                return;
              }
              if (isGroup && !(await needAdmin())) return;
              const now = setGreeting(remoteJid, on);
              await sock.sendMessage(remoteJid, { text: now ? '⏰ ברכות לפי שעות הופעלו בקבוצה הזו ✅' : '⏰ הברכות כובו בקבוצה הזו.' });
              return;
            }
          }

          if (/^(טורניר|tournament)$/i.test(text)) {
            await sock.sendMessage(remoteJid, { text: tournamentText(remoteJid) });
            return;
          }
          if (/^(טורניר|tournament)\s+(on|off|הפעל|כבה)$/i.test(text)) {
            if (!(await needAdmin())) return;
            const on = /(on|הפעל)/i.test(text.split(/\s+/)[1] || '');
            const now = setTournament(remoteJid, on);
            await sock.sendMessage(remoteJid, { text: now ? '🏆 הקבוצה משתתפת בטורניר השבועי בין הקבוצות.' : '🏆 ההשתתפות בטורניר כובתה בקבוצה הזו.' });
            return;
          }

          if (/^(משימות|missions|משימה-היום)$/i.test(text)) {
            await sock.sendMessage(remoteJid, { text: missionsText(remoteJid, msg.key.participant || remoteJid, prefix) });
            return;
          }
          {
            const mm = text.match(/^משימה\s+(\d)$/);
            if (mm) {
              const res = claimMission(remoteJid, msg.key.participant || remoteJid, mm[1]);
              await sock.sendMessage(remoteJid, {
                text: res.ok ? `🎁 מימשת משימה! +${res.reward} 🪙 · יתרה: ${Number(res.coins).toLocaleString('he-IL')}` : `לא ניתן לממש: ${res.error}`,
              });
              return;
            }
          }

          if (isP && !usedPrefix && /^(היי|הי|שלום|אהלן|הלו|התחל|start|menu|תפריט|בוקר טוב|ערב טוב|מה נשמע)[\s!.?]*$/i.test(text)) {
            const uw = W(msg.key.participant || remoteJid, msg.pushName || '');
            if (uw && !uw.dmGreeted) {
              uw.dmGreeted = true;
              await sock.sendMessage(remoteJid, { text: privateMenu(prefix, msg.pushName || '') });
              return;
            }
          }
          if (/^(תפריט-אישי|תפריט אישי|private-menu)$/i.test(text)) {
            await sock.sendMessage(remoteJid, { text: privateMenu(prefix, msg.pushName || '') });
            return;
          }

          if (/^(גיבוי-עכשיו|גבה-עכשיו|backup-now)$/i.test(text)) {
            if (!isOwnerMsg(msg, remoteJid)) { await sock.sendMessage(remoteJid, { text: 'רק הבעלים.' }); return; }
            const res = await backupNow('manual');
            await sock.sendMessage(remoteJid, {
              text: res.ok ? `💾 גיבוי נוצר: ${res.file} (${Math.round(res.size / 1024)}KB)` : `גיבוי נכשל: ${res.error}`,
            });
            return;
          }
          if (/^(גיבויים|backups)$/i.test(text)) {
            if (!isOwnerMsg(msg, remoteJid)) { await sock.sendMessage(remoteJid, { text: 'רק הבעלים.' }); return; }
            const list = listBackups();
            await sock.sendMessage(remoteJid, {
              text: list.length
                ? `💾 *גיבויים אחרונים:*\n${list.slice(0, 10).map((b) => `• ${b.file} (${Math.round(b.size / 1024)}KB)`).join('\n')}\n\nלשחזור: ${prefix}שחזור <שם קובץ>`
                : 'אין גיבויים עדיין.',
            });
            return;
          }
          {
            const m = text.match(/^(שחזור|restore)\s+(\S+)$/i);
            if (m) {
              if (!isOwnerMsg(msg, remoteJid)) { await sock.sendMessage(remoteJid, { text: 'רק הבעלים.' }); return; }
              const res = await restoreBackup(m[2].trim());
              await sock.sendMessage(remoteJid, {
                text: res.ok
                  ? `♻️ שוחזרו: ${res.restored.join(', ')}\nכדי שהבוט יטען את הנתונים מחדש צריך הפעלה מחדש (הקבצים הישנים נשמרו עם סיומת .before-restore).`
                  : `שחזור נכשל: ${res.error}`,
              });
              return;
            }
          }

          {
            const m = text.match(/^(סיכום-יומי|daily-summary)(?:\s+(\S+))?$/i);
            if (m) {
              if (!(await needAdmin())) return;
              const cfg = summaryCfg(remoteJid);
              const arg = (m[2] || '').trim();
              const g = gdata('__global__');
              if (!g.summaryJids || typeof g.summaryJids !== 'object') g.summaryJids = {};
              if (/^(off|כבה|בטל)$/i.test(arg)) {
                cfg.on = false;
                delete g.summaryJids[remoteJid];
                saveStore();
                await sock.sendMessage(remoteJid, { text: '📊 הסיכום היומי כובה.' });
                return;
              }
              if (/^\d{1,2}(:\d{2})?$/.test(arg)) {
                const mins = (() => {
                  const mm = arg.match(/^(\d{1,2})(?::(\d{2}))?$/);
                  const h = +mm[1];
                  const mi = +(mm[2] || 0);
                  return h <= 23 && mi <= 59 ? h * 60 + mi : null;
                })();
                if (mins == null) { await sock.sendMessage(remoteJid, { text: `שעה לא תקינה. דוגמה: ${prefix}סיכום-יומי 21:00` }); return; }
                cfg.on = true;
                cfg.at = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
                g.summaryJids[remoteJid] = cfg.at;
                saveStore();
                await sock.sendMessage(remoteJid, { text: `📊 סיכום יומי יישלח כל יום ב-${cfg.at} ✅` });
                return;
              }
              await sock.sendMessage(remoteJid, {
                text: `📊 סיכום יומי: ${cfg.on ? `פעיל ב-${cfg.at}` : 'כבוי'}\nלהפעלה: ${prefix}סיכום-יומי 21:00 · לכיבוי: ${prefix}סיכום-יומי off`,
              });
              return;
            }
          }

          {
            const m = text.match(/^(קדם-זמני|tempadmin)(?:\s|$)/i);
            if (m) {
              if (!(await needAdmin())) return;
              if (!(await needBotAdmin())) return;
              const target = extractTarget(msg);
              const mins = Number((text.match(/(\d{1,4})/) || [])[1] || 0);
              if (!target || !mins) {
                await sock.sendMessage(remoteJid, { text: `שימוש: ${prefix}קדם-זמני @חבר 30 (דקות)` });
                return;
              }
              const res = await addTempAdmin(sock, remoteJid, target, mins, msg.key.participant || '');
              if (!res.ok) { await sock.sendMessage(remoteJid, { text: `לא הצלחתי: ${res.error}` }); return; }
              trackTempAdminGroup(remoteJid);
              invalidateMeta(remoteJid);
              await sock.sendMessage(remoteJid, {
                text: `🎖️ @${String(target).split('@')[0]} קודם/ה למנהל ל-${mins} דקות — ההרשאה תוסר אוטומטית.`,
                mentions: [target],
              });
              return;
            }
          }
        }

        // 🎯 טריוויה כסקר ואצאפ + 🪢 איש תלוי
        if (isGroup) {
          const _tm = text.match(/^(טריוויה|trivia)$/i);
          if (_tm) {
            ack(sock, msg, '⏳');
            const tr = await startTriviaPoll({ sock, jid: remoteJid, prefix }).catch(() => null);
            if (!tr) {
              await sock.sendMessage(remoteJid, { text: '😕 לא הצלחתי להכין שאלה עכשיו — נסו שוב בעוד רגע.' });
            } else {
              ack(sock, msg, '✅');
              const secs = Math.max(30, Math.round(((gdata(remoteJid).trivia?.until || 0) - Date.now()) / 1000));
              await sock.sendMessage(remoteJid, {
                text: `⏰ יש לכם ${secs} שניות לענות — פשוט לוחצים על התשובה הנכונה בסקר למעלה.\nהראשון שעונה נכון מקבל XP.`,
              }).catch(() => {});
            }
            return;
          }
          const _hm = text.match(/^(איש[- ]תלוי|תלוי|hangman)(?:\s+(ביטול|בטל|stop|off))?$/i);
          if (_hm) {
            if (_hm[2]) {
              gdata(remoteJid).hangman = null;
              saveStore();
              await sock.sendMessage(remoteJid, { text: '🪢 המשחק בוטל.' });
              return;
            }
            const opening = startHangman(remoteJid, msg.key.participant || remoteJid, msg.pushName || '');
            await sock.sendMessage(remoteJid, { text: `🪢 *משחק איש תלוי — מתחילים!*\n${opening}` });
            return;
          }
        }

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
                await sendTyping(sock, remoteJid, 250);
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
          const hist = [...(chatHistory.get(remoteJid) || [])].slice(-6)
            .map((h) => `${h.role === 'user' ? (h.sender || msg.pushName || 'משתמש') : 'בוט'}: ${h.content}`.slice(0, 220));
          if (!hist.length) {
            try {
              hist.push(...recentChat(remoteJid, 12).filter((l) => l.text).map((l) => `${l.name || ''}: ${l.text}`.slice(0, 220)));
            } catch {}
          }
          const _fwU = (text.split(/\s+/)[0] || '').toLowerCase().replace(/^[:\-]+|[:\-]+$/g, '');
          // ⚡ הודעת שיחה רגילה לא צריכה סבב AI נוסף של ניתוב — רק טקסטים שנראים כמו בקשה
          const looksLikeCommand = /(תמונה|צייר|ציור|שיר|מוזיקה|נגן|סרט|וידאו|קליפ|הורד|זכור|שכח|תזכיר|תזכורת|חפש|גוגל|טבלה|סקר|תסכם|סכם|התראה|תרגם|שבת|מזג|חדשות|שער|מטבע|דולר|ביטקוין|מניה|אתר|מדריך|עזרה|תמלל|דבר|קול|רקע|פרופיל|קנה|עבודה|עבודות)/.test(text);
          const under = (skipAI || imgEditFollow || !looksLikeCommand)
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
              let em = fallbackReact(); // בלי קריאת AI לכל הודעה — חוסך ממכסת הטוקנים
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
              `👑 יוצר: ${config.BOT_CREATOR}\n` +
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
                '🎵 איזה שיר לחפש?' });
              return;
            }
            const songSender = msg.key.participant || (msg.key.fromMe ? 'me' : remoteJid);
            await offerSongDownloads(sock, remoteJid, songSender, q, moreMode ? 5 : 0);
            return;
          }
        }

        // --- 🔉 סטיקר קולי של שיר: מוצגים שלושה עיצובים, והמשתמש בוחר ---
        {
          const m = text.match(/^(סטיקר[-\s]?קולי|סטיקר|מדבקה|sound\s*sticker)\s*[:\-]?\s*([\s\S]*)$/is);
          if (m) {
            const q = (m[2] || '').trim();
            if (!q) {
              await sock.sendMessage(remoteJid, { text: '🔉 איזה שיר? כתוב למשל: ' + prefix + 'סטיקר עומר אדם מלכת הדור' });
              return;
            }
            const sndr = msg.key.participant || (msg.key.fromMe ? 'me' : remoteJid);
            try {
              await offerSongStyles(sock, remoteJid, sndr, q, msg);
            } catch (e) {
              console.warn('🎵 styles fail:', String(e?.message || e).slice(0, 140));
              await sock.sendMessage(remoteJid, { text: `😕 לא מצאתי את "${q.slice(0, 40)}" — נסו שם שיר + זמר.` }).catch(() => {});
            }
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
                '🎬 מה לחפש?' });
              return;
            }
            await sendTyping(sock, remoteJid, 250);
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
            await sendTyping(sock, remoteJid, 250);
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
            const ownerNow =
              isOwnerMsg(msg, remoteJid) ||
              [msg.key?.participant, msg.key?.participantAlt, msg.key?.participantPn, msg.key?.senderPn]
                .some((c) => c && resolveOwnPhone(c) === OWNER_DIGITS);
            if (ownerNow) return true;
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
              await sock.sendMessage(remoteJid, { text: `🤬 "${w}" נוספה לרשימה האסורה ${works ? '✅ (נבדק — המילה תסונן)' : '⚠️ (לא זוהתה בבדיקה — נסה מילה אחרת)'}` });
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
                ? `🤬 *מילים אסורות:*\n• ${extra.join('\n• ')}\n\n📊 ${extra.length} מילים + רשימת בסיס מובנית.\nסינון: *${gd.toggles.anticurse ? 'פעיל ✅' : 'כבוי ⚠️'}*\nלבדיקה: ${prefix}בדוק-מילה <מילה>`
                : `🤬 אין מילים נוספות — פעיל סינון בסיס מובנה (${gd.toggles.anticurse ? 'פעיל ✅' : 'כבוי ⚠️'}).\nהוספה: ${prefix}מילה-אסורה <מילה> (מנהלים)`,
            });
            return;
          }
          {
            const m = text.match(/^(בדוק-מילה|בדיקת-מילה)(?=\s|:|-|$)\s*[:\-]?\s*(.*)$/is);
            if (m) {
              const w = cleanCurseWord(m[2] || '');
              if (!w) {
                await sock.sendMessage(remoteJid, { text: `🔍 כתוב: ${prefix}בדוק-מילה <מילה>` });
                return;
              }
              const gd = gdata(remoteJid);
              const hit = hasCurse(`בדיקה ${w} בדיקה`, gd.curseExtra);
              await sock.sendMessage(remoteJid, {
                text: `🔍 "${w}" — ${hit ? 'תסונן ✅' : 'לא תסונן ❌'}\nסינון קללות בקבוצה: *${gd.toggles.anticurse ? 'פעיל ✅' : 'כבוי ⚠️'}*${hit ? '' : `\nלהוספה: ${prefix}מילה-אסורה ${w}`}`,
              });
              return;
            }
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

          // 🎁 מענק-הצטרפות on/off — 100 מטבעות לחדש, בהודעת הברכה בלבד
          {
            const m = text.match(/^(מענק-הצטרפות|ברוכים-פרטי|join-bonus)\s*[:\-]?\s*(on|off|הפעל|כבה|כן|לא)?$/i);
            if (m) {
              const gd = gdata(remoteJid);
              if (!m[2]) {
                await sock.sendMessage(remoteJid, {
                  text: `🎁 מענק הצטרפות: *${gd.toggles.joinBonus ? 'פעיל ✅' : 'כבוי'}*\nכשפעיל — כל מצטרף חדש מקבל 100 🪙 בהודעת הברכה בקבוצה (הבוט לא שולח הודעות פרטיות).\n\n${prefix}מענק-הצטרפות on / off`,
                });
                return;
              }
              if (!(await needAdmin())) return;
              gd.toggles.joinBonus = !!parseOnOff(m[2]);
              saveStore();
              await sock.sendMessage(remoteJid, {
                text: gd.toggles.joinBonus ? '🎁 מענק הצטרפות הופעל ✅ — כל חדש יקבל 100 🪙 בהודעת הברכה.' : '🎁 מענק ההצטרפות כובה.',
              });
              return;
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
                muteUser(gd, target);
                saveStore();
                await sock.sendMessage(remoteJid, {
                  text: `⚠️ @${String(target).split('@')[0]} הגיע ל-3 אזהרות — 🔇 הושתק (הודעותיו יימחקו).\nלשחרור: ${prefix}שחרר · להרחקה: ${prefix}קיק`,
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
              const target = await resolveCanonical(sock, remoteJid, raw) || raw;
              const gd = gdata(remoteJid);
              const cleared = clearWarnsMatching(gd, target, raw);
              clearWarnsAll(gd, target, raw);
              const wasMuted = isMuted(gd, target) || isMuted(gd, raw);
              if (wasMuted) { unmuteUser(gd, target); unmuteUser(gd, raw); }
              saveStore();
              await sock.sendMessage(remoteJid, {
                text: `⚠️ אזהרות של @${String(target).split('@')[0]} אופסו ✅${cleared ? ` (${cleared} רשומות)` : ''}${wasMuted ? '\n🔊 וההשתקה הוסרה — הוא יכול לכתוב שוב.' : ''}`,
                mentions: [target],
              });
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
                clearWarnsMatching(gd, target);
                clearWarnsAll(gd, target);
                saveStore();
                await sock.sendMessage(remoteJid, { text: `🔊 @${String(target).split('@')[0]} שוחרר והאזהרות שלו אופסו ✅`, mentions: [target] });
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
          // 🩺 בדיקת מערכת — בריאות כללית (מנהלים)
          {
            const m = text.match(/^(בדיקת-מערכת|system-check|בריאות)\s*$/i);
            if (m) {
              if (!(await needAdmin())) return;
              const os = await import('node:os');
              const fsMod = await import('node:fs');
              const { providerCooldown } = await import('./ai-chat.js');
              const up = Math.round(process.uptime() / 60);
              const mem = os.totalmem();
              const used = mem - os.freemem();
              let diskFree = '—';
              try {
                const st = fsMod.statfsSync('/');
                diskFree = `${Math.round((st.bavail * st.bsize) / (1024 ** 3))}GB פנויים`;
              } catch {}
              let users = 0;
              let lastBk = 'אין';
              try {
                users = Object.keys(JSON.parse(fsMod.readFileSync(new URL('./wallet.json', import.meta.url), 'utf-8')).users || {}).length;
              } catch {}
              const bks = listBackups();
              if (bks.length) {
                const ts = bks[0].file.match(/(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})/);
                if (ts) lastBk = `${ts[1]} ${ts[2]}:${ts[3]}`;
              }
              const cooling = ['OpenAI', 'OpenRouter', 'Cerebras', 'Mistral', 'Groq', 'Gemini', 'Pollinations']
                .filter((l) => providerCooldown(l) > 0)
                .map((l) => `${l} (${Math.ceil(providerCooldown(l) / 60000)}׳)`);
              const gd = gdata(remoteJid);
              await sock.sendMessage(remoteJid, {
                text: [
                  '🩺 *בדיקת מערכת*',
                  `• יוצר: ${config.BOT_CREATOR} 👑`,
                  `• חיבור: ${activeSock?.user?.id ? 'מחובר ✅' : 'לא מחובר ❌'}`,
                  `• זמן ריצה: ${up} דקות · זיכרון: ${Math.round(used / (1024 ** 2))}MB בשימוש מתוך ${Math.round(mem / (1024 ** 3))}GB`,
                  `• דיסק: ${diskFree}`,
                  `• ארנקים: ${users} משתמשים`,
                  `• גיבוי אחרון: ${lastBk}`,
                  `• AI: ${cooling.length ? `בקפיאה: ${cooling.join(', ')}` : 'כל הספקים זמינים'}`,
                  `• קבוצה זו: ${(gd.muted || []).length} מושתקים · ${Object.keys(gd.warns || {}).length} מוזהרים`,
                ].join('\n'),
              });
              return;
            }
          }

          // 🩺 בדיקת ניהול — אבחון מהיר: תפקיד הבוט ומצב הקבוצה
          {
            const m = text.match(/^(בדיקת-ניהול|דיאגנוסטיקה|bot-check)\s*$/i);
            if (m) {
              if (!(await needAdmin())) return;
              const role = await botRole(sock, remoteJid).catch((e) => `error:${String(e?.message || e).slice(0, 30)}`);
              const meta = await getGroupMeta(sock, remoteJid).catch(() => null);
              const botId = sock.user?.id || 'לא ידוע';
              await sock.sendMessage(remoteJid, {
                text: [
                  '🩺 *בדיקת ניהול*',
                  `• תפקיד הבוט: *${role}*`,
                  `• הקבוצה כרגע: ${meta?.announce ? 'נעולה (רק מנהלים)' : 'פתוחה לכולם'}`,
                  `• משתתפים: ${meta?.participants?.length ?? '?'}`,
                  `• מזהה הבוט: ${String(botId).split('@')[0]}`,
                  '',
                  role === 'admin' || role === 'superadmin'
                    ? '✅ אני מנהל — `!נעל` ו-`!פתח` אמורים לעבוד.'
                    : '⚠️ אני *לא* מנהל בקבוצה — קדמו אותי למנהל כדי שאוכל לנעול ולפתוח.',
                ].join('\n'),
              });
              return;
            }
          }

          // 📋 דוח הקבוצה — תמונת מצב למנהלים
          {
            if (/^(דוח-קבוצה|דוח|group-report)\s*$/i.test(text)) {
              if (!(await needAdmin())) return;
              const gd = gdata(remoteJid);
              const meta = await getGroupMeta(sock, remoteJid).catch(() => null);
              const participants = meta?.participants || [];
              const admins = participants.filter((x) => x.admin).length;
              const names = gd.names || {};
              ensureWeek();
              const week = userGains(remoteJid).slice(0, 3);
              const weekAgo = Date.now() - 7 * 86400000;
              const joined = Object.entries(gd.joinedAt || {}).filter(([, at]) => at > weekAgo).length;
              const lockCfg = gd.locks || {};
              const mutedN = (gd.muted || []).length;
              const warnsN = Object.keys(gd.warns || {}).length;
              const lines = [
                `📋 *דוח הקבוצה*`,
                '',
                `👥 חברים: ${participants.length || '—'} · מנהלים: ${admins || '—'}`,
                `🆕 הצטרפו השבוע: ${joined} · 🔇 מושתקים: ${mutedN} · ⚠️ מוזהרים: ${warnsN}`,
              ];
              if (week.length) {
                lines.push('', '*הפעילים השבוע:*');
                week.forEach((p, i) => lines.push(`${['🥇', '🥈', '🥉'][i]} ${names[p.u] || String(p.u).split('@')[0]} — ${p.gained} נק׳`));
              }
              const nightOn = lockCfg.night?.on ? `פעיל (${lockCfg.night.close}–${lockCfg.night.open})` : 'כבוי';
              lines.push('', `🌙 נעילת לילה: ${nightOn}`, `🤖 תפקיד הבוט: ${await botRole(sock, remoteJid).catch(() => 'unknown')}`);
              await sock.sendMessage(remoteJid, { text: lines.join('\n') });
              return;
            }
          }

          // 🧠 בדיקת מנוע ה-AI — איזה ספק ענה, כמה מהר ומי בקפיאה
          {
            const m = text.match(/^(בדיקת-ai|בדיקת-מנוע|ai-check|מנוע-בדיקה)\s*$/i);
            if (m) {
              if (!(await needAdmin())) return;
              const t0 = Date.now();
              const r = await chatAI('ענה במילה אחת: עובד').catch(() => null);
              const ms = Date.now() - t0;
              const { providerCooldown } = await import('./ai-chat.js');
              const labels = ['OpenAI', 'OpenRouter', 'Cerebras', 'Mistral', 'Groq', 'Gemini', 'Pollinations'];
              const cooling = labels.filter((l) => providerCooldown(l) > 0)
                .map((l) => `${l} (${Math.ceil(providerCooldown(l) / 60000)} דק׳)`);
              await sock.sendMessage(remoteJid, {
                text: [
                  '🧠 *בדיקת מנוע*',
                  r && r.text ? `✅ ספק שענה: ${r.provider} · ${ms}ms` : `❌ לא הצלחתי לקבל תשובה (${ms}ms)`,
                  cooling.length ? `⏸️ בקפיאה: ${cooling.join(', ')}` : '🟢 כל הספקים זמינים',
                ].join('\n'),
              });
              return;
            }
          }

          {
            const m = text.match(/^(נעל|נעילה|lock|פתח|פתיחה|unlock)\s*$/i);
            if (m) {
              if (!(await needAdmin())) return;
              const lock = /^(נעל|נעילה|lock)$/i.test(m[1]);
              const role = await botRole(sock, remoteJid).catch(() => 'unknown');
              console.log(`🔐 ${lock ? 'נעילה' : 'פתיחה'} → ${remoteJid} | תפקיד הבוט: ${role}`);
              const res = await setGroupAnnounce(sock, remoteJid, lock);
              console.log(`🔐 תוצאה: ok=${res.ok} announce=${res.announce} ניסיונות=${res.attempts} err=${res.error.slice(0, 80)}`);
              if (res.ok) {
                await sock.sendMessage(remoteJid, { text: lock ? '🔒 הקבוצה ננעלה — רק מנהלים יכולים לכתוב ✅' : '🔓 הקבוצה נפתחה — כולם יכולים לכתוב ✅' });
              } else {
                const hint = role === 'member' || role === 'not-found'
                  ? 'אני לא מנהל בקבוצה — קדמו אותי למנהל ונסו שוב.'
                  : `וואצאפ לא שינה את המצב (הקבוצה עדיין ${res.announce ? 'נעולה' : 'פתוחה'}). ${res.error ? `שגיאה: ${res.error.slice(0, 80)}` : 'נסה שוב בעוד רגע.'}`;
                await sock.sendMessage(remoteJid, { text: `😢 ${lock ? 'הנעילה' : 'הפתיחה'} לא הצליחה — ${hint}` });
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
            await sendTyping(sock, remoteJid, 250);
            try {
              await sock.sendMessage(remoteJid, { text: await searchWeb(qq) });
              ack(sock, msg, '✅');
            } catch {
              await sock.sendMessage(remoteJid, { text: `😕 החיפוש נכשל. נסו שוב:\nhttps://www.google.com/search?q=${encodeURIComponent(qq)}` });
            }
            return;
          }
        }

        // --- ⏰ תזכורות ---
        {
          const m = text.match(/^(תזכורת|תזכיר)\s*([\s\S]*)$/i);
          if (m) {
            const arg = (m[2] || '').trim();
            const usage = '⏰ מתי להזכיר, ומה? למשל: "עוד דקה לאכול".';
            const by = msg.key.participant || (msg.key.fromMe ? 'me' : remoteJid);
            const who = String(msg.pushName || '').slice(0, 40);
            const saveReminder = async (r) => {
              const saved = addReminder(remoteJid, { ...r, by, name: who });
              await sock.sendMessage(remoteJid, {
                text: `✅ *תזכורת — ${fmtReminderTime(saved)}*\n📝 ${saved.text}\n\nלביטול: "מחק תזכורת 1".`,
              });
            };
            if (!arg) {
              await sock.sendMessage(remoteJid, { text: usage });
              return;
            }
            let rem = parseReminderInput(arg);
            if (rem && rem.needsText) {
              await sock.sendMessage(remoteJid, { text: '⏰ מתי? לא הבנתי מה להזכיר. תגיד לי למשל: "עוד דקה לאכול".' });
              return;
            }
            if (rem && rem.past) {
              await sock.sendMessage(remoteJid, { text: `⏰ הזמן הזה כבר עבר. תגיד לי זמן עתידי, למשל: "מחר ב-9 ${rem.text}".` });
              return;
            }
            // הבוט מבין לבד: אם המפענח המקומי לא תפס — שואלים את ה-AI ומריצים בשקט
            const looksLikeTime = /(?:דק|שע|יום|מחר|שבוע|חודש|רבע|חצי|עוד|בשעה|\d{1,2}:\d{2}|\d+\s*ב)/.test(arg);
            if (!rem && looksLikeTime) {
              const guess = await aiReminderParse(arg);
              if (guess && (guess.at || guess.daily)) rem = guess;
              else if (guess && guess.error === 'no-text') {
                await sock.sendMessage(remoteJid, { text: '⏰ מתי? לא הבנתי מה להזכיר. תגיד לי למשל: "עוד דקה לאכול".' });
                return;
              }
            }
            if (!rem || (!rem.at && !rem.daily && !rem.everyHour)) {
              await sock.sendMessage(remoteJid, { text: `⏰ לא הבנתי מתי. ${usage}` });
              return;
            }
            await saveReminder(rem);
            return;
          }
        }
        {
          if (/^תזכורות(?:\s+(?:שלי|הכל))?$/i.test(text)) {
            const list = listReminders(remoteJid);
            if (!list.length) {
              await sock.sendMessage(remoteJid, { text: '⏰ אין תזכורות פעילות כאן. תגיד לי למשל: "עוד דקה לאכול".' });
              return;
            }
            const lines = list.map((r, i) => `${i + 1}. *${fmtReminderTime(r)}* — ${r.text}${r.name ? ` (${r.name})` : ''}`);
            await sock.sendMessage(remoteJid, {
              text: `⏰ *התזכורות כאן:*\n${lines.join('\n')}\n\n🗑️ למחיקה: "מחק תזכורת 1".`,
            });
            return;
          }
        }
        {
          const m = text.match(/^מחק-תזכורת\s*([\s\S]*)$/i);
          if (m) {
            const arg = (m[1] || '').trim();
            if (!arg) {
              await sock.sendMessage(remoteJid, { text: '🗑️ איזו תזכורת למחוק? תגיד לי מספר.' });
              return;
            }
            const rm = removeReminder(remoteJid, arg);
            if (rm === null) {
              await sock.sendMessage(remoteJid, { text: '🗑️ אין תזכורת במספר הזה.' });
              return;
            }
            await sock.sendMessage(remoteJid, {
              text: rm === 'all' ? '🗑️ נמחקו כל התזכורות.' : `🗑️ נמחקה התזכורת: ${rm.text}`,
            });
            return;
          }
        }

        // --- 🎨 תמונה (AI) ---
        {
          const m = text.match(/^(תמונה|תמונות|צייר|ציור|תצייר|image|draw)\s*[:\-]?\s*([\s\S]+)?$/is);
          if (m) {
            const q = (m[2] || '').trim();
            if (!q) {
              await sock.sendMessage(remoteJid, { text: '🎨 מה לצייר?' });
              return;
            }
            ack(sock, msg, '⏳');
            await sendTyping(sock, remoteJid, 250);
            try {
              const { buffer, provider } = await generateImage(q);
              if (!buffer || !buffer.length) throw new Error('empty');
              await sock.sendMessage(remoteJid, { image: buffer, caption: `🎨 ${q.slice(0, 200)}` });
              ack(sock, msg, '✅');
              console.log(`🎨 image sent (${provider})`);
            } catch (e) {
              console.warn('image fail:', String(e?.message || e).slice(0, 120));
              ack(sock, msg, '❌');
              await sock.sendMessage(remoteJid, { text: '😕 לא הצלחתי ליצור את התמונה כרגע, נסו שוב בעוד רגע.' });
            }
            return;
          }
        }

        // --- 📊 סקר (poll) ---
        {
          const m = text.match(/^(סקר|poll)\s*([\s\S]+)$/i);
          if (m) {
            const parts = m[2].split('|').map((x) => x.trim()).filter(Boolean);
            if (parts.length < 3) {
              await sock.sendMessage(remoteJid, { text: '📊 סקר בנוי ככה: שאלה ואז אפשרויות מופרדות בקו.\nלמשל: סקר איפה נפגשים? | פארק | קניון | ים' });
              return;
            }
            try {
              await sock.sendMessage(remoteJid, {
                poll: {
                  name: parts[0].slice(0, 200),
                  values: parts.slice(1, 13).map((v) => v.slice(0, 80)),
                  selectableCount: 1,
                },
              });
              ack(sock, msg, '✅');
            } catch (e) {
              console.warn('poll fail:', String(e?.message || e).slice(0, 100));
              await sock.sendMessage(remoteJid, { text: '😕 לא הצלחתי ליצור את הסקר.' });
            }
            return;
          }
        }

        // --- 🔊 הקראה בקול (TTS) ---
        {
          const m = text.match(/^(דבר|הקרא|קריין|tts|say)\s*[:\-]?\s*([\s\S]*)$/i);
          if (m) {
            const body = ((m[2] || '').trim() || quotedText).slice(0, 700);
            if (!body) {
              await sock.sendMessage(remoteJid, { text: '🔊 מה להקריא? כתוב: דבר שלום לכולם' });
              return;
            }
            ack(sock, msg, '⏳');
            try {
              const p = new URL(`./tts-${Date.now()}.mp3`, import.meta.url).pathname;
              const tts = new EdgeTTS({ voice: 'he-IL-HilaNeural', lang: 'he-IL', outputFormat: 'audio-24khz-48kbitrate-mono-mp3', timeout: 30000 });
              await tts.ttsPromise(body, p);
              const buf = fs.readFileSync(p);
              try { fs.unlinkSync(p); } catch {}
              if (buf?.length) {
                await sock.sendMessage(remoteJid, { audio: buf, mimetype: 'audio/mpeg', ptt: false });
                ack(sock, msg, '✅');
              }
            } catch (e) {
              console.warn('tts fail:', String(e?.message || e).slice(0, 120));
              ack(sock, msg, '❌');
              await sock.sendMessage(remoteJid, { text: '😕 ההקראה נכשלה, נסו שוב.' });
            }
            return;
          }
        }

        // --- 🌍 תרגום (בתגובה להודעה) ---
        {
          if (/^(תרגם|תרגמי|translate)(\s+ל?(?:אנגלית|עברית|ערבית|רוסית|ספרדית|צרפתית|גרמנית))?\s*$/i.test(text)) {
            const src = (quotedText || '').trim();
            if (!src) {
              await sock.sendMessage(remoteJid, { text: '🌍 הגב (Reply) להודעה שאתה רוצה לתרגם וכתוב תרגם.' });
              return;
            }
            const LANGS = { אנגלית: 'en', עברית: 'he', ערבית: 'ar', רוסית: 'ru', ספרדית: 'es', צרפתית: 'fr', גרמנית: 'de' };
            const lm = text.match(/ל(אנגלית|עברית|ערבית|רוסית|ספרדית|צרפתית|גרמנית)/);
            const auto = /[\u0590-\u05FF]/.test(src) ? 'en' : 'he';
            const target = lm ? LANGS[lm[1]] : auto;
            try {
              await sendTyping(sock, remoteJid, 250);
              await sock.sendMessage(remoteJid, { text: `🌍 ${await translateText(src, target)}` });
            } catch (e) {
              await sock.sendMessage(remoteJid, { text: '😕 התרגום נכשל, נסו שוב.' });
            }
            return;
          }
        }

        // --- 🧠 מה אמרנו על... (חיפוש בהיסטוריית הקבוצה) ---
        {
          const m = text.match(/^(?:מה (?:אמרנו|נאמר|סיכמנו|החלטנו|היה)\s+(?:על|לגבי|בנושא)?|תמצא (?:בשיחה|בקבוצה)\s+(?:על|לגבי)?)\s*([\s\S]{2,80})$/i);
          if (m) {
            const q = m[1].trim().replace(/[?؟!.]/g, '');
            const words = q.split(/\s+/).filter((w) => w.length >= 3);
            const logs = recentChat(remoteJid, 200).filter((l) => {
              if (!l.text) return false;
              if (l.text.includes(q)) return true;
              return words.some((w) => l.text.includes(w));
            });
            if (!logs.length) {
              await sock.sendMessage(remoteJid, { text: `🔍 לא מצאתי אזכורים של "${q}" בשיחה האחרונה.` });
              return;
            }
            ack(sock, msg, '⏳');
            try {
              const transcript = logs.slice(-40).map((l) => `${(l.name || 'חבר').split(' ')[0]}: ${String(l.text).slice(0, 220)}`).join('\n');
              const { text: sum } = await chatAI(
                `אלה הודעות מהקבוצה שקשורות ל-"${q}". סכם בעברית מה נאמר/הוחלט לגביו, עד 6 שורות, בלי הקדמות:\n\n${transcript.slice(0, 4000)}`,
                [],
                { system: 'אתה מסכם שיחות קבוצתיות בעברית. תמציתי ומדויק.', quality: 'fast', maxTokens: 500 },
              );
              await sock.sendMessage(remoteJid, { text: sum?.trim() ? `🔍 *${q}*\n${sum.trim()}` : `🔍 נמצאו ${logs.length} הודעות על "${q}" אבל לא הצלחתי לסכם.` });
              ack(sock, msg, '✅');
            } catch {
              await sock.sendMessage(remoteJid, { text: `🔍 נמצאו ${logs.length} הודעות שקשורות ל-"${q}".` });
            }
            return;
          }
        }

        // --- 📝 סיכום יומי ---
        {
          if (/^(סיכום-יום|סיכום היום|מה קרה היום)\s*$/i.test(text)) {
            ack(sock, msg, '⏳');
            try {
              const out = await recapChat(remoteJid, { hours: 24, min: 3, title: '📝 *סיכום היום בקבוצה*' });
              await sock.sendMessage(remoteJid, { text: out || '📝 היום עוד לא היה מספיק כדי לסכם — נסו שוב בערב.' });
              ack(sock, msg, '✅');
            } catch {
              await sock.sendMessage(remoteJid, { text: '😕 הסיכום נכשל, נסו שוב.' });
            }
            return;
          }
        }

        // --- 🎂 ימי הולדת ---
        {
          const m = text.match(/^(?:יומולדת|יום הולדת)\s*([\s\S]*)$/i);
          if (m) {
            const arg = (m[1] || '').trim();
            const sender = msg.key.participant || (msg.key.fromMe ? 'me' : remoteJid);
            if (!arg) {
              const gd = gdata(remoteJid);
              const list = Object.entries(gd.birthdays || {});
              await sock.sendMessage(remoteJid, {
                text: list.length
                  ? `🎂 *ימי הולדת:*\n${list.map(([who, b]) => `• ${(gd.names || {})[who] || who.split('@')[0]}: ${b.d}.${b.m}`).join('\n')}`
                  : '🎂 אין עדיין ימי הולדת. כתבו למשל: יומולדת 25.12',
              });
              return;
            }
            const dm = arg.match(/(\d{1,2})[./-](\d{1,2})/);
            if (!dm) {
              await sock.sendMessage(remoteJid, { text: '🎂 תאריך בפורמט יום.חודש — למשל: יומולדת 25.12' });
              return;
            }
            setBirthday(remoteJid, sender, msg.pushName || '', `${dm[1]}.${dm[2]}`);
            await sock.sendMessage(remoteJid, { text: `🎂 נרשם! ${msg.pushName || ''} — ${dm[1]}.${dm[2]}. אאחל לך כאן ביום הגדול 🎉` });
            return;
          }
        }

        // --- 📊 טבלה (תמונה) ---
        {
          const tm = text.match(/^טבלה(?:\s+([\s\S]+))?$/);
          if (tm) {
            const reqTxt = (tm[1] || '').trim() || quotedText;
            if (!reqTxt) {
              await sock.sendMessage(remoteJid, { text: '📊 מה לשים בטבלה?' });
              return;
            }
            const direct = parseDelimitedTable(reqTxt);
            if (direct) {
              await sock.sendMessage(remoteJid, { text: `${tableToWhatsAppText(direct)}\n\n(סידרתי את הטבלה ששלחת כמו שהיא — בלי AI)` });
              return;
            }
            ack(sock, msg, '⏳');
            await sendTyping(sock, remoteJid, 250);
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
                'היי 🙂 מה תרצה לשאול?' });
              return;
            }
            {
              const _snd = msg.key.participant || (msg.key.fromMe ? 'me' : remoteJid);
              if (!(await checkFreeQuota(sock, remoteJid, _snd, msg.key.fromMe, isGroup))) return;
            }
            await sendTyping(sock, remoteJid, 250);
            const history = chatHistory.get(remoteJid) || [];
            const ans = (await aiChat(q, {
              history,
              sender: msg.pushName || '',
              quoted: quotedText,
              thread: getThreadContext(),
              persona: gdata(remoteJid).personality || '',
              extraSystem: [assistantContext(remoteJid), memoryContext(remoteJid)].filter(Boolean).join('\n\n'),
              quality: q.length <= 240 ? 'fast' : 'smart',
              maxTokens: q.length <= 240 ? 700 : 1200,
            })) || '';
            if (!ans) { await noteAiBusy(sock, remoteJid); return; } // כשל AI
            pushHistory(remoteJid, 'user', q, msg.pushName || '');
            pushHistory(remoteJid, 'assistant', ans);
            await sock.sendMessage(remoteJid, { text: ans });
            try {
              const st = await chooseSticker({ jid: remoteJid, userText: q || rawText, answer: ans });
              const stBuf = st && stickerBuffer(st);
              if (stBuf) await sock.sendMessage(remoteJid, { sticker: stBuf });
            } catch {}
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

        // 📇 בקבוצת אנשי הקשר: כל מילה שנכתבת נבדקת מול הספר
        if (contactsJid && remoteJid === contactsJid && !rawText.startsWith(prefix) && rawText.length <= 300) {
          const last = contactsAutoAt.get(remoteJid) || 0;
          if (Date.now() - last > 6000) {
            // 📞 מספר טלפון בהודעה — מזהים לפי הספרה
            const runs = (String(rawText).match(/\+?\d[\d\-\s()]{6,18}\d/g) || [])
              .map((x) => x.replace(/\D/g, ''))
              .filter((d) => d.length >= 7 && d.length <= 15);
            for (const d of runs) {
              const byNum = searchContacts(d, 3);
              if (byNum.length) {
                contactsAutoAt.set(remoteJid, Date.now());
                await sock.sendMessage(remoteJid, { text: byNum.map((c) => contactCard(c)).join('\n\n') });
                return;
              }
            }
            const hits = matchMention(rawText, 2);
            if (hits.length) {
              contactsAutoAt.set(remoteJid, Date.now());
              await sock.sendMessage(remoteJid, { text: hits.map((c) => contactCard(c)).join('\n\n') });
              return;
            }
          }
          // בקבוצת אנשי הקשר לא מפעילים שום מענה AI אוטומטי על טקסט חופשי
          return;
        }

        // 🤔 פקודה לא מוכרת? מציעים את הקרובה ביותר
        if (usedPrefix && isGroup) {
          const fwU = String(text).trim().split(/\s+/)[0] || '';
          if (fwU.length >= 3 && !/[\d]/.test(fwU) && !WORD2FEAT[fwU] && !KNOWN_FIRST.has(fwU) && !META_ALWAYS.has(fwU)) {
            const sug = closestCommand(fwU);
            if (sug) {
              await sock.sendMessage(remoteJid, { text: `🤔 לא מכיר את "${prefix}${fwU}". התכוונת ל-${prefix}${sug}?` });
              return;
            }
          }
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
          await sendTyping(sock, remoteJid, 250);
          const history = chatHistory.get(remoteJid) || [];
          const ans = (await aiChat(text, {
            history,
            sender: msg.pushName || '',
            quoted: quotedText,
            thread: getThreadContext(),
            intent: aiIntent,
            persona: gdata(remoteJid).personality || '',
            extraSystem: [assistantContext(remoteJid), memoryContext(remoteJid)].filter(Boolean).join('\n\n'),
            quality: text.length <= 240 ? 'fast' : 'smart',
            maxTokens: text.length <= 240 ? 700 : 1200,
          })) || '';
          if (!ans) { await noteAiBusy(sock, remoteJid); return; } // כשל AI
          pushHistory(remoteJid, 'user', text, msg.pushName || '');
          pushHistory(remoteJid, 'assistant', ans);
          await sock.sendMessage(remoteJid, { text: ans });
          try {
            const st = await chooseSticker({ jid: remoteJid, userText: text || rawText, answer: ans });
            const stBuf = st && stickerBuffer(st);
            if (stBuf) await sock.sendMessage(remoteJid, { sticker: stBuf });
          } catch {}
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
      if (SONG_CLIP_JID && msg?.key?.remoteJid === SONG_CLIP_JID) {
        handleSongClipRequest(sock, msg).catch((e) => console.warn('song clip:', String(e?.message || '').slice(0, 120)));
        continue;
      }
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
      ownerStickerFlow(sock, msg).catch((e) => console.warn('🖼️ ownerStickerFlow:', String(e?.message || '').slice(0, 120)));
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
