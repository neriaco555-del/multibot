import fs from 'node:fs';
import { addTarget, removeTarget, targetList, setPublishEnabled, publishOwnerContent, isPublishTarget } from '../publish.js';

const fail = (m) => { console.error('❌', m); process.exit(1); };
const CFG = new URL('../tag-broadcast.json', import.meta.url);
fs.writeFileSync(CFG, JSON.stringify({ publishEnabled: true, targets: [], gapSec: 1 }));

const G1 = '120363000000000001@g.us';
const G2 = '120363000000000002@g.us';
if (!addTarget(G1).ok) fail('הוספת יעד נכשלה');
if (!addTarget(G2).ok) fail('הוספת יעד שני נכשלה');
if (addTarget(G1).ok) fail('יעד כפול התקבל');
if (targetList().length !== 2) fail('רשימת היעדים שגויה');

const sent = [];
const sock = { sendMessage: async (jid, content) => { sent.push({ jid, content }); return { key: { id: `m${sent.length}` } }; } };

const r1 = await publishOwnerContent(sock, { text: 'שלום לכולם' }, 'owner');
if (!r1.ok || r1.sent !== 2) fail(`פרסום טקסט נכשל: ${JSON.stringify(r1)}`);
if (!sent.every((s) => s.content.text === 'שלום לכולם')) fail('הטקסט לא נשלח נכון');

const before = sent.length;
const r2 = await publishOwnerContent(sock, { media: { kind: 'image', buffer: Buffer.from('x'.repeat(2000)), mimetype: 'image/jpeg', caption: 'תמונה' } }, 'owner');
if (!r2.ok || sent.length !== before + 2) fail('פרסום מדיה נכשל');
if (!sent.at(-1).content.image) fail('המדיה לא נשלחה כתמונה');

setPublishEnabled(false);
const r3 = await publishOwnerContent(sock, { text: 'לא אמור לצאת' }, 'owner');
if (r3.ok) fail('פרסום אמור להיות מושבת');
setPublishEnabled(true);

if (!removeTarget(G1).ok) fail('הסרת יעד נכשלה');
if (targetList().length !== 1) fail('אורך הרשימה אחרי הסרה שגוי');

if (!isPublishTarget(G2)) fail('זיהוי קבוצת יעד נכשל');
if (isPublishTarget('120363000000000099@g.us')) fail('קבוצה לא-יעד זוהתה כיעד');
const anyTagged = sent.some((m) => (m.content.mentions && m.content.mentions.length) || m.content.contextInfo);
if (anyTagged) fail('פרסום יצא עם תיוגים');
console.log('✅ פרסום: יעדים (הוספה/הסרה/כפילות), טקסט, מדיה, השבתה ובלי תיוגים — תקין');
