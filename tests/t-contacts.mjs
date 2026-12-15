import { contactsCount, searchContacts, matchMention, listContacts } from '../contacts.js';

const assert = (c, m) => { if (!c) { console.error('❌', m); process.exit(1); } };
const names = (arr) => arr.map((c) => c.name).join(' | ');

assert(contactsCount() > 100, 'מאגר אנשי הקשר ריק');
assert(searchContacts('בן גוטמן', 3).some((c) => c.name.includes('גוטמן')), 'חיפוש לפי שם מלא נכשל');
assert(searchContacts('0505100777', 2).length > 0, 'חיפוש לפי טלפון נכשל');
assert(searchContacts('+972 50 510 0777', 2).length > 0, 'חיפוש טלפון בפורמט בינלאומי נכשל');
assert(searchContacts('050-510-0777', 2).length > 0, 'חיפוש טלפון עם מקפים נכשל');
assert(searchContacts('גטמן', 3).length > 0, 'חיפוש עם שגיאת כתיב נכשל');
assert(searchContacts('biderman', 3).length > 0, 'חיפוש באנגלית נכשל');
assert(matchMention('מישהו מכיר את אמנון לוי', 2).length > 0, 'זיהוי שם בתוך משפט נכשל');
assert(matchMention('שלום מה קורה', 2).length === 0, 'מילה גנרית החזירה תוצאה');
const page = listContacts(1);
assert(page.text.includes('ספר אנשי הקשר') && page.pages > 1, 'רשימה לא נבנתה');
console.log('✅ אנשי קשר: חיפוש, שגיאות כתיב, טלפון, זיהוי בתוך משפט ורשימה — תקין');
console.log('   דוגמאות:', names(searchContacts('גוטמן', 3)));
