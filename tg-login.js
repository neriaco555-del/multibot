// התחברות חד-פעמית לחשבון הטלגרם האישי: node tg-login.js
import 'dotenv/config';
import readline from 'node:readline/promises';
import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';
import { saveUserSession } from './tgbridge.js';

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const client = new TelegramClient(new StringSession(''), Number(process.env.TG_API_ID), process.env.TG_API_HASH, { connectionRetries: 5 });
await client.start({
  phoneNumber: () => rl.question('מספר טלפון (+972...): '),
  phoneCode: () => rl.question('הקוד שהגיע לטלגרם: '),
  password: () => rl.question('סיסמת אימות דו-שלבי (אם אין, Enter): '),
  onError: (e) => console.error(e.message),
});
saveUserSession(client.session.save());
console.log('✅ מחובר ונשמר. הפעל מחדש את הבוט.');
process.exit(0);
