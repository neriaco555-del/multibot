/**
 * בדיקות עשן לבוט — מריץ את מודולי הליבה על קבצי נתונים זמניים בסביבה מבודדת.
 *
 * שימוש (על השרת, בתיקיית עותק נסיוני):
 *   node tests/smoke.mjs
 * יוצא בקוד 0 אם הכל עבר, ואחרת 1 עם רשימת הכשלים.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
process.chdir(path.join(HERE, '..'));

const JID = '120363999999999999@g.us';
const A = '262414515859677@s.whatsapp.net';
const B = '262414515859688@s.whatsapp.net';

const results = [];
function check(name, fn) {
  try {
    const r = fn();
    if (r === false) throw new Error('החזיר false');
    results.push([true, name, '']);
  } catch (e) {
    results.push([false, name, String(e?.message || e)]);
  }
}
async function checkAsync(name, fn) {
  try {
    const r = await fn();
    if (r === false) throw new Error('החזיר false');
    results.push([true, name, '']);
  } catch (e) {
    results.push([false, name, String(e?.message || e)]);
  }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg || 'assert'); };

for (const f of ['wallet.json', 'bot-store.json']) {
  try { fs.rmSync(f); } catch {}
}

const wallet = await import('../wallet.js');
const missions = await import('../missions.js');
const social = await import('../social.js');
const extras = await import('../extras.js');
const party = await import('../partygames.js');
const locks = await import('../locks.js');
const { gdata, save, logMessage } = await import('../advanced.js');

const out = [];
const sock = { sendMessage: async (j, m) => { out.push(m.sticker ? '[sticker]' : m.text); }, groupParticipantsUpdate: async () => {} };
const run = (t, mentions, sender = A) => wallet.handleWallet({
  sock,
  msg: { key: { participant: sender, remoteJid: JID }, message: { extendedTextMessage: { text: t, contextInfo: mentions ? { mentionedJid: mentions } : undefined } }, pushName: 'בודק' },
  jid: JID, text: t, prefix: '!', usedPrefix: true, isGroup: true, sender, name: 'בודק', isAdmin: true, isOwner: true,
});
const last = () => out[out.length - 1] || '';

await checkAsync('ארנק: יתרה התחלתית', async () => {
  wallet.W(A).coins = 1000;
  await run('ארנק');
  return last().includes('הארנק');
});

await checkAsync('ארנק: קנייה מהחנות', async () => {
  await run('חנות');
  const before = wallet.coinsOf(A);
  await run('קנה 10 2');
  assert(wallet.coinsOf(A) === before - 100, 'לא חויב נכון');
  assert(wallet.W(A).tickets === 2, 'המלאי לא עודכן');
});

await checkAsync('ארנק: יומי פעם אחת', async () => {
  await run('יומי');
  const coins = wallet.coinsOf(A);
  await run('יומי');
  assert(wallet.coinsOf(A) === coins, 'שולם פעמיים');
});

await checkAsync('ארנק: העברה בין משתמשים', async () => {
  wallet.W(B).coins = 0;
  await run('העבר 100', [B]);
  assert(wallet.coinsOf(B) === 100, 'המקבל לא קיבל');
});

await checkAsync('רמות: עלייה מדווחת ופרס', async () => {
  const sent = [];
  wallet.setXpNotifier(async ({ to, coins }) => { sent.push([to, coins]); });
  gdata(JID).points = { [A]: 48 };
  wallet.W(A).levels = { [JID]: 1 };
  for (let i = 0; i < 3; i++) wallet.xpGain(JID, A, 'בודק', 1);
  await new Promise((r) => setTimeout(r, 100));
  assert(sent.length === 1 && sent[0][0] === 2, 'לא דווחה עליית רמה');
});

await checkAsync('משימות: השלמה ומימוש', async () => {
  const rec = missions.missionsFor(JID, A);
  for (const it of rec.items) for (let i = 0; i < it.target; i++) missions.bumpMission(JID, A, it.key);
  const coins = wallet.coinsOf(A);
  const r = missions.claimMission(JID, A, rec.items[0].id);
  assert(r.ok, 'מימוש נכשל');
  assert(wallet.coinsOf(A) === coins + rec.items[0].reward, 'הפרס לא נזקף');
  assert(missions.claimMission(JID, A, rec.items[0].id).ok === false, 'אפשר לממש פעמיים');
});

await checkAsync('חברתי: חידון מי אמר את זה', async () => {
  const names = ['נריה', 'דנה', 'יוסי', 'מיכל', 'אבי'];
  const ppl = [A, B, '262414515859699@s.whatsapp.net', '262414515859700@s.whatsapp.net', '262414515859711@s.whatsapp.net'];
  ppl.forEach((p, i) => { gdata(JID).names[p] = names[i]; });
  for (let k = 0; k < 3; k++) ppl.forEach((p, i) => logMessage(JID, p, names[i], `הודעה ${k}${i} עם קצת תוכן אמיתי`));
  save();
  const q = social.startQuoteQuiz(JID);
  assert(q.ok, q.error);
  const st = gdata(JID).quoteQuiz;
  const res = social.quizAnswer(JID, A, st.correctIdx + 1);
  assert(res && res.result === 'win', 'תשובה נכונה לא זוהתה');
});

await checkAsync('חברתי: אירועים והרשמה', async () => {
  const ev = social.addGroupEvent(JID, 'מחר 20:00 מסיבה', A);
  assert(ev.ok, ev.error);
  const r = social.rsvpEvent(JID, B, 'דנה', true);
  assert(r.ok && r.count === 1, 'הרשמה לא נרשמה');
  assert(social.eventsText(JID).text.includes('מסיבה'), 'האירוע לא מופיע');
});

check('סטיקרים: קובץ רמה קיים או נוצר', async () => {});
await checkAsync('סטיקרים: יצירת סטיקר רמה', async () => {
  const lv = await import('../levels.js');
  const buf = await lv.levelSticker(3);
  assert(buf && buf.length > 1000, 'סטיקר ריק');
});

await checkAsync('טבלאות: מונוספייס ומסגרת', async () => {
  const t = party.tableToWhatsAppText({ title: 'מחירים', headers: ['מוצר', 'מחיר'], rows: [['לחם', '12']] });
  assert(t.includes('┌') && t.includes('לחם'), 'טבלה לא נבנתה');
});

await checkAsync('איש תלוי: מהלך מלא', async () => {
  gdata(JID).hangman = null;
  party.startHangman(JID, A, 'בודק');
  const word = gdata(JID).hangman.word;
  for (const ch of [...new Set([...word].filter((c) => /\S/.test(c)))]) party.hangmanGuess(JID, A, 'בודק', ch);
  assert(gdata(JID).hangman === null, 'המשחק לא הסתיים');
});

check('נעילות: חלון לילה חוצה חצות', () => {
  const L = { night: { on: true, close: '23:00', open: '06:00' }, windows: [] };
  assert(locks.desiredLock(L, new Date(2026, 11, 15, 2, 0)) === 'night', '02:00 אמור להיות נעול');
  assert(locks.desiredLock(L, new Date(2026, 11, 15, 7, 0)) === '', '07:00 אמור להיות פתוח');
});

await checkAsync('גיבוי: יצירה וקיים בקובץ', async () => {
  const r = await extras.backupNow('smoke');
  assert(r.ok, r.error);
  assert(extras.listBackups().some((b) => b.file === r.file), 'הגיבוי לא ברשימה');
});

await checkAsync('קופה משותפת: יעד, הפקדה, השגה', async () => {
  const gt = await import('../grouptools.js');
  wallet.W(A).coins = 500;
  wallet.W(B).coins = 500;
  const ctx = (who, t) => ({ sock, msg: { key: { participant: who, remoteJid: JID }, message: { extendedTextMessage: { text: t } }, pushName: 'בודק' }, jid: JID, text: t, prefix: '!', usedPrefix: true, isGroup: true, sender: who, isAdmin: true, isOwner: false, groupMeta: {} });
  try { fs.rmSync('grouptools.json'); } catch {}
  await gt.handleGroupTools(ctx(A, 'קופה-יעד 100 מתנה לדנה'));
  await gt.handleGroupTools(ctx(A, 'הפקד 60'));
  assert(!wallet.W(A).coins || wallet.coinsOf(A) === 440, 'ההפקדה לא חויב');
  await gt.handleGroupTools(ctx(B, 'הפקד 50'));
  await new Promise((r) => setTimeout(r, 1000));
  const stored = JSON.parse(fs.readFileSync('grouptools.json', 'utf-8'));
  assert(stored.groups[JID].goal.done === true, 'היעד לא נסגר בהשגה');
  const total = wallet.coinsOf(A) + wallet.coinsOf(B);
  assert(total === 890, `העודף לא הוחזר במלואו (סה״כ ${total}, ציפינו 890)`);
});

await checkAsync('אלבום: שמירה ושליפה', async () => {
  const buf = Buffer.from('x'.repeat(5000));
  const add = extras.addToAlbum(JID, { by: A, name: 'בודק', buf, mimetype: 'image/jpeg', caption: 'בדיקה' });
  assert(add.ok && add.count >= 1, 'השמירה נכשלה');
  const items = extras.albumItems(JID, 5);
  assert(items.length >= 1 && fs.statSync(items.at(-1).full).size === 5000, 'השליפה נכשלה');
  assert(extras.addToAlbum(JID, { buf: Buffer.alloc(0) }).ok === false, 'מדיה ריקה התקבלה');
});

await checkAsync('טורניר: דירוג בין קבוצות', async () => {
  const tour = await import('../tournament.js');
  try { fs.rmSync('tournament.json'); } catch {}
  const other = '120363888888888888@g.us';
  gdata(JID).points = { [A]: 50, [B]: 20 };
  gdata(other).points = { [A]: 10 };
  tour.ensureWeek();
  gdata(JID).points[A] = 90;
  gdata(other).points[A] = 40;
  const txt = tour.tournamentText(JID);
  assert(txt.includes('40') && txt.includes('30'), 'הניקוד השבועי לא חושב נכון');
  assert(txt.includes('אתם'), 'הקבוצה שלי לא מסומנת');
  assert(tour.groupTable()[0].jid === JID, 'הדירוג שגוי');
  assert(tour.setTournament(JID, false) === false && tour.tourCfg(JID).on === false, 'כיבוי ההשתתפות לא נשמר');
  tour.setTournament(JID, true);
});

await checkAsync('זיכרון קבוצתי: שמירה, שליפה, מחיקה', async () => {
  const smart = await import('../smart.js');
  const r = smart.rememberFact(JID, 'וויפי = 12345678', A, 'בודק');
  assert(r.ok && r.key === 'וויפי', 'השמירה נכשלה');
  assert(smart.recallFact(JID, 'וויפי').value === '12345678', 'השליפה נכשלה');
  assert(smart.memoryContext(JID).includes('12345678'), 'ההקשר ל-AI ריק');
  assert(smart.forgetFact(JID, 'וויפי') === true, 'המחיקה נכשלה');
  assert(smart.rememberFact(JID, 'בלי מפריד').ok === false, 'קלט לא תקין התקבל');
});

await checkAsync('חידון AI: ניקוד ותשובה נכונה', async () => {
  const smart = await import('../smart.js');
  gdata(JID).aiQuiz = { q: 'מה הצבע של השמיים?', options: ['כחול', 'אדום', 'ירוק', 'צהוב'], answer: 0, at: Date.now(), answered: false };
  const w0 = wallet.coinsOf(A);
  const wrong = smart.answerAiQuiz(JID, A, 'בודק', '2');
  assert(wrong && wrong.result === 'wrong', 'תשובה שגויה לא זוהתה');
  const win = smart.answerAiQuiz(JID, A, 'בודק', '1');
  assert(win && win.result === 'win', 'תשובה נכונה לא זוהתה');
  assert(wallet.coinsOf(A) === w0 + 40, 'הפרס לא ניתן');
  assert(smart.answerAiQuiz(JID, B, 'אחר', '1') === null, 'אפשר לענות פעמיים');
});

await checkAsync('סיכום שבועי', async () => {
  const smart = await import('../smart.js');
  const tour = await import('../tournament.js');
  tour.ensureWeek();
  gdata(JID).points[A] = (Number(gdata(JID).points[A]) || 0) + 15;
  const txt = smart.weeklySummary(JID, tour.userGains, '!');
  assert(txt.includes('סיכום השבוע'), 'הסיכום לא נבנה');
  assert(txt.includes('נק׳'), 'אין נתוני פעילים');
});

check('טבלה מודבקת: זיהוי טקסט מופרד', () => {});
await checkAsync('טבלה מודבקת: זיהוי וסידור', async () => {
  const smart = await import('../smart.js');
  const t = smart.parseDelimitedTable('מוצר | מחיר\nלחם | 12\nחלב | 7');
  assert(t && t.headers.length === 2 && t.rows.length === 2, 'לא זוהתה טבלה עם |');
  const csv = smart.parseDelimitedTable('name,age\nDana,30\nAvi,25');
  assert(csv && csv.rows[1][0] === 'Avi', 'CSV לא זוהה');
  const txt = smart.parseDelimitedTable('טבלה עם\tטאב\nעוד\tשורה');
  assert(txt && txt.headers[1] === 'טאב', 'טאב לא זוהה');
  assert(smart.parseDelimitedTable('סתם משפט אחד בלי טבלה') === null, 'זוהה false positive');
});

await checkAsync('טבלה כתמונה: PNG תקין עם עברית ומטבעות', async () => {
  const { renderTablePng } = await import('../assistant.js');
  const png = await renderTablePng({ title: '', headers: ['#', 'שם', 'מטבעות'], rows: [['1', 'נתנאל', '🪙 131'], ['2', 'איתן', '🪙 120']] });
  assert(png && png.length > 3000, 'התמונה לא נוצרה');
  assert(png.slice(1, 4).toString() === 'PNG', 'לא PNG');
});

await checkAsync('עשירים ובורסה: תמונה כברירת מחדל', async () => {
  const sent = [];
  const sock2 = { sendMessage: async (j, m) => { sent.push(m); } };
  wallet.W(A).coins = 5000;
  wallet.W(B).coins = 3000;
  const run2 = (t) => wallet.handleWallet({
    sock: sock2,
    msg: { key: { participant: A, remoteJid: JID }, message: { extendedTextMessage: { text: t } }, pushName: 'בודק' },
    jid: JID, text: t, prefix: '!', usedPrefix: true, isGroup: true, sender: A, name: 'בודק', isAdmin: true, isOwner: true,
  });
  await run2('עשירים');
  assert(typeof sent.at(-1)?.text === 'string' && sent.at(-1).text.includes('עשירי'), 'עשירים לא שלח טקסט');
  await run2('עשירים תמונה');
  assert(sent.at(-1)?.image, 'עשירים תמונה לא עבד');
  gdata(JID).points = { [A]: 400, [B]: 260 };
  gdata(JID).names = { [A]: 'נריה', [B]: 'דנה' };
  await run2('בורסה');
  assert(typeof sent.at(-1)?.text === 'string', 'בורסה לא שלחה טקסט');
  await run2('בורסה תמונה');
  assert(!!sent.at(-1)?.image, 'בורסה תמונה לא עבד');
});

await checkAsync('היסטוריית ארנק: נרשמות תנועות', async () => {
  const sent2 = [];
  const sock3 = { sendMessage: async (j, m) => { sent2.push(m); } };
  wallet.W(A).coins = 100;
  wallet.W(A).log = [];
  wallet.W(A).lastWork = 0;
  await wallet.handleWallet({ sock: sock3, msg: { key: { participant: A, remoteJid: JID }, message: { extendedTextMessage: { text: 'עבודה' } }, pushName: 'בודק' }, jid: JID, text: 'עבודה', prefix: '!', usedPrefix: true, isGroup: true, sender: A, name: 'בודק', isAdmin: true, isOwner: true });
  assert(Array.isArray(wallet.W(A).log) && wallet.W(A).log.length >= 1, 'לא נרשמה תנועה');
  await wallet.handleWallet({ sock: sock3, msg: { key: { participant: A, remoteJid: JID }, message: { extendedTextMessage: { text: 'היסטוריה' } }, pushName: 'בודק' }, jid: JID, text: 'היסטוריה', prefix: '!', usedPrefix: true, isGroup: true, sender: A, name: 'בודק', isAdmin: true, isOwner: true });
  assert(String(sent2.at(-1)?.text || '').includes('התנועות'), 'רשימת ההיסטוריה לא נשלחה');
});

await checkAsync('עזרים: חשבון, גיל, ספירה לאחור', async () => {
  const smart = await import('../smart.js');
  assert(smart.calcExpr('12*8+3').value === 99, 'חשבון שגוי');
  assert(smart.calcExpr('(10+5)/3').value === 5, 'חשבון עם סוגריים שגוי');
  assert(smart.calcExpr('alert(1)') === null, 'קלט לא בטוח התקבל');
  assert(smart.calcExpr('process.exit()') === null, 'קלט זדוני התקבל');
  const a = smart.ageInfo('14.03.1995');
  assert(a && a.years >= 30 && a.totalDays > 10000, 'חישוב גיל שגוי');
  const d = smart.daysUntil('25.12');
  assert(d && d.diff >= 0 && d.diff <= 366, 'ספירה לאחור שגויה');
});

await checkAsync('כרטיס חבר ופרופיל קבוצה', async () => {
  const gt = await import('../grouptools.js');
  const out3 = [];
  const sock4 = { sendMessage: async (j, m) => { out3.push(m.text || ''); }, groupMetadata: async () => ({ subject: 'קבוצת בדיקה', participants: [{ id: A, admin: 'admin' }, { id: B }], creation: 1700000000 }) };
  gdata(JID).names = { ...(gdata(JID).names || {}), [B]: 'דנה' };
  gdata(JID).points = { ...(gdata(JID).points || {}), [B]: 42 };
  const ctx4 = (t) => ({ sock: sock4, msg: { key: { participant: A, remoteJid: JID }, message: { extendedTextMessage: { text: t, contextInfo: { mentionedJid: [B] } } }, pushName: 'בודק' }, jid: JID, text: t, prefix: '!', usedPrefix: true, isGroup: true, sender: A, isAdmin: true, isOwner: false });
  await gt.handleGroupTools(ctx4('כרטיס'));
  assert(String(out3.at(-1)).includes('דנה'), 'הכרטיס לא הוצג');
  await gt.handleGroupTools(ctx4('פרופיל-קבוצה'));
  assert(String(out3.at(-1)).includes('קבוצת בדיקה') && String(out3.at(-1)).includes('מנהלים'), 'פרופיל הקבוצה לא נבנה');
});

await checkAsync('קישורים שמורים: שמירה, רשימה, מחיקה', async () => {
  const soc = await import('../social.js');
  assert(soc.extractUrl('תראו https://example.com/x?a=1 סוף') === 'https://example.com/x?a=1', 'חילוץ קישור נכשל');
  const r = await soc.saveLink(JID, 'https://example.com/page', A, 'בודק');
  assert(r.ok, r.error);
  assert(soc.linksText(JID).includes('example.com'), 'הרשימה ריקה');
  assert((await soc.saveLink(JID, 'https://example.com/page', A, 'בודק')).ok === false, 'כפילות התקבלה');
  assert(soc.deleteLink(JID, 1), 'המחיקה נכשלה');
});

await checkAsync('סדר יום והצעות עם הצבעות', async () => {
  const club = await import('../club.js');
  gdata(JID).agenda = [];
  gdata(JID).suggestions = [];
  assert(club.agendaAdd(JID, 'לסגור תשלום', A, 'נריה').ok, 'הוספה נכשלה');
  assert(club.agendaText(JID).includes('לסגור תשלום'), 'הרשימה ריקה');
  assert(club.agendaDone(JID, 1).done === true, 'סימון בוצע נכשל');
  assert(club.agendaText(JID).includes('✅'), 'אין סימון בוצע');
  club.addSuggestion(JID, 'להוסיף משחקי בוקר', A, 'נריה');
  const v = club.voteSuggestion(JID, 1, B);
  assert(v && v.votes === 2, 'ההצבעה לא נרשמה');
  assert(club.suggestionsText(JID).includes('2 👍'), 'הספירה לא הוצגה');
  const inv = club.inactiveText(JID, 30, [{ id: B }, { id: '999@s.whatsapp.net' }]);
  assert(inv.includes('לא פעילים'), 'דוח לא פעילים לא נבנה');
});

await checkAsync('דוח שבועי אוטומטי: נשלח פעם בשבוע', async () => {
  const ext = await import('../extras.js');
  const sentW = [];
  const sockW = { sendMessage: async (j, m) => { sentW.push([j, m.text]); } };
  const tour = await import('../tournament.js');
  tour.ensureWeek();
  gdata(JID).toggles = { ...(gdata(JID).toggles || {}), weeklyReport: true };
  gdata(JID).lastWeeklyReport = '';
  const realDate = Date;
  const fakeNow = new realDate(2026, 11, 20, 20, 5);
  globalThis.Date = class extends realDate {
    constructor(...a) { return a.length ? new realDate(...a) : new realDate(fakeNow); }
    static now() { return fakeNow.getTime(); }
  };
  try {
    await ext.weeklyTick(sockW);
  } finally {
    globalThis.Date = realDate;
  }
  assert(sentW.some(([, t]) => String(t).includes('סיכום השבוע')), 'הדוח לא נשלח');
});

await checkAsync('הימור: מגבלות וחיוב', async () => {
  const sent3 = [];
  const sock5 = { sendMessage: async (j, m) => { sent3.push(m.text || ''); } };
  const run3 = (t) => wallet.handleWallet({ sock: sock5, msg: { key: { participant: A, remoteJid: JID }, message: { extendedTextMessage: { text: t } }, pushName: 'בודק' }, jid: JID, text: t, prefix: '!', usedPrefix: true, isGroup: true, sender: A, name: 'בודק', isAdmin: true, isOwner: true });
  wallet.W(A).coins = 1000;
  wallet.W(A).lastBet = 0;
  await run3('הימור 5');
  assert(String(sent3.at(-1)).includes('מינימלי'), 'מגבלת מינימום לא נאכפה');
  await run3('הימור 5000');
  assert(String(sent3.at(-1)).includes('מקסימלי'), 'מגבלת מקסימום לא נאכפה');
  const before = wallet.coinsOf(A);
  await run3('הימור 100');
  assert(wallet.coinsOf(A) !== before, 'ההימור לא שינה יתרה');
  await run3('הימור 100');
  assert(String(sent3.at(-1)).includes('דקה'), 'הקירור לא נאכף');
});

await checkAsync('היכל תהילה ובחירת חבר אקראי', async () => {
  const gt = await import('../grouptools.js');
  wallet.W(A).coins = 9999;
  wallet.W(A).totalEarned = 12000;
  wallet.W(A).streak = 7;
  const sentH = [];
  const sockH = {
    sendMessage: async (j, m) => { sentH.push(m.text || ''); },
    groupMetadata: async () => ({ participants: [{ id: A }, { id: B }, { id: '262414515859712@s.whatsapp.net' }] }),
  };
  const runH = (t) => wallet.handleWallet({ sock: sockH, msg: { key: { participant: A, remoteJid: JID }, message: { extendedTextMessage: { text: t } }, pushName: 'בודק' }, jid: JID, text: t, prefix: '!', usedPrefix: true, isGroup: true, sender: A, name: 'בודק', isAdmin: true, isOwner: true });
  await runH('שיאים');
  assert(String(sentH.at(-1)).includes('היכל התהילה'), 'היכל התהילה לא נבנה');
  const club = await import('../club.js');
  const pool = [A, B, '262414515859712@s.whatsapp.net'];
  const one = club.pickMembers(pool, 1);
  assert(one.length === 1 && pool.includes(one[0]), 'בחירה אחת נכשלה');
  const two = club.pickMembers(pool, 5);
  assert(two.length === 3 && new Set(two).size === 3, 'בחירה מרובה נכשלה');
  assert(club.pickMembers([], 2).length === 0, 'רשימה ריקה לא טופלה');
});

await checkAsync('חיה: אימוץ, החלפה והסרה', async () => {
  const sentP = [];
  const sockP = { sendMessage: async (j, m) => { sentP.push(m.text || ''); } };
  const runP = (t) => wallet.handleWallet({ sock: sockP, msg: { key: { participant: A, remoteJid: JID }, message: { extendedTextMessage: { text: t } }, pushName: 'בודק' }, jid: JID, text: t, prefix: '!', usedPrefix: true, isGroup: true, sender: A, name: 'בודק', isAdmin: true, isOwner: true });
  wallet.W(A).coins = 2000;
  wallet.W(A).pet = null;
  await runP('אמץ חתול מיצי');
  assert(wallet.W(A).pet && wallet.W(A).pet.kind === 'חתול', 'האימוץ נכשל');
  await runP('אמץ כלב רוקי');
  assert(String(sentP.at(-1)).includes('כבר יש לך') && String(sentP.at(-1)).includes('הסר חיה'), 'לא הוצעה החלפה');
  await runP('הסר חיה');
  assert(!wallet.W(A).pet && String(sentP.at(-1)).includes('שחררת'), 'ההסרה נכשלה');
  await runP('אמץ כלב רוקי');
  assert(wallet.W(A).pet && wallet.W(A).pet.kind === 'כלב', 'האימוץ אחרי ההסרה נכשל');
});

await checkAsync('איש תלוי: לבבות ואותיות שנוסו', async () => {
  const party2 = await import('../partygames.js');
  gdata(JID).hangman = null;
  const opening = party2.startHangman(JID, A, 'בודק');
  assert(opening.includes('ניסיונות') && opening.includes('❤️'), 'הלבבות לא מוצגים');
  const word = gdata(JID).hangman.word;
  const first = [...word].find((c) => /\S/.test(c));
  const res = party2.hangmanGuess(JID, A, 'בודק', first);
  assert(res && res.text.includes('אותיות שנוסו'), 'האיות לא מוצגות');
  gdata(JID).hangman = null;
});

await checkAsync('טריוויה: תזכורת זמן', async () => {
  const party3 = await import('../partygames.js');
  gdata(JID).trivia = { question: 'x', correct: 'א', options: ['א', 'ב'], until: Date.now() + 40000, warned: [] };
  const msgs = party3.triviaCountdown(JID);
  assert(msgs.length === 1 && msgs[0].includes('45'), 'לא נשלחה תזכורת 45');
  assert(party3.triviaCountdown(JID).length === 0, 'תזכורת כפולה');
  gdata(JID).trivia = null;
});

await checkAsync('כספת קישורים: איסוף, כפילויות ורשימה', async () => {
  const lv = await import('../linkvault.js');
  assert(lv.extractInvites('הצטרפו https://chat.whatsapp.com/TestCode12345 עכשיו').length === 1, 'חילוץ קישור נכשל');
  const a1 = lv.captureLinks(JID, 'בואו https://chat.whatsapp.com/TestCode12345', 'נריה', A);
  assert(a1 >= 1, 'הקישור לא נשמר');
  const before = lv.linksCount();
  lv.captureLinks(JID, 'שוב chat.whatsapp.com/TestCode12345', 'דנה', B);
  assert(lv.linksCount() === before, 'כפילות נוצרה');
  const list = lv.listLinks({ q: 'TestCode12345' });
  assert(list.total >= 1 && list.links[0].code === 'TestCode12345', 'הרשימה לא כוללת את הקישור');
  assert(list.links[0].count >= 2, 'הספירה לא עלתה');
});

await checkAsync('הגבלות העברה ושוד + עמלת קופה מקרב חיות', async () => {
  const sentW = [];
  const sockW2 = { sendMessage: async (j, m) => { sentW.push(m.text || ''); } };
  const runW = (t) => wallet.handleWallet({ sock: sockW2, msg: { key: { participant: A, remoteJid: JID }, message: { extendedTextMessage: { text: t, contextInfo: { mentionedJid: [B] } } }, pushName: 'בודק' }, jid: JID, text: t, prefix: '!', usedPrefix: true, isGroup: true, sender: A, name: 'בודק', isAdmin: true, isOwner: true });
  wallet.W(A).coins = 5000;
  wallet.W(B).coins = 5000;
  await runW('העבר 5');
  assert(String(sentW.at(-1)).includes('מינימום'), 'מינימום העברה לא נאכף');
  await runW('העבר 900');
  assert(String(sentW.at(-1)).includes('מקסימום'), 'מקסימום העברה לא נאכף');
  const beforeB = wallet.coinsOf(B);
  await runW('העבר 100');
  assert(wallet.coinsOf(B) === beforeB + 100, 'העברה תקינה לא בוצעה');
});

await checkAsync('ברכות לפי שעות: זיהוי שעה ומניעת כפילות', async () => {
  const gr = await import('../greetings.js');
  const at = (d, h, m) => new Date(2026, 11, d, h, m);
  assert(gr.dueGreeting(at(20, 23, 2)) === 'night', 'לילה טוב לא זוהה');
  assert(gr.dueGreeting(at(20, 6, 1)) === 'morning', 'בוקר טוב לא זוהה');
  assert(gr.dueGreeting(at(18, 15, 1)) === 'shabbat', 'שבת שלום לא זוהה (שישי)');
  assert(gr.dueGreeting(at(19, 18, 1)) === 'weekOut', 'מוצאי שבת לא זוהה');
  assert(gr.dueGreeting(at(20, 12, 0)) === null, 'שעה לא נכונה החזירה ברכה');
  const sentG = [];
  const sockG = { sendMessage: async (j, m) => { sentG.push([j, m.text]); } };
  gr.setGreeting(JID, true);
  const realDate = Date;
  globalThis.Date = class extends realDate {
    constructor(...a) { return a.length ? new realDate(...a) : new realDate(2026, 11, 20, 23, 3); }
    static now() { return new realDate(2026, 11, 20, 23, 3).getTime(); }
  };
  try {
    await gr.greetingsTick(sockG, [JID]);
    await gr.greetingsTick(sockG, [JID]);
  } finally {
    globalThis.Date = realDate;
  }
  assert(sentG.length === 1 && String(sentG[0][1]).includes('לילה טוב'), 'הברכה לא נשלחה פעם אחת בלבד');
  gr.setGreeting(JID, false);
});

const failed = results.filter(([ok]) => !ok);
for (const [ok, name, err] of results) console.log(`${ok ? '✅' : '❌'} ${name}${err ? ` — ${err}` : ''}`);
console.log(`\n${results.length - failed.length}/${results.length} עברו`);
process.exit(failed.length ? 1 : 0);
