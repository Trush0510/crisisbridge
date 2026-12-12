import { randomBytes } from 'node:crypto';
import { database, departments, hash, transaction } from './db.js';
const db = database();
const accounts = [
  ['aarav', 'Aarav Shah', 'student', null],
  ['coordinator', 'Alex Morgan', 'coordinator', null],
  ['approver', 'Funding and exceptions officer', 'approver', null],
  ...departments.map((dept, i) => [['academic','international','finance','wellbeing','housing'][i], dept + ' reviewer', 'reviewer', dept])
];
const issued = transaction(db, () => {
  const rows = [];
  for (const [key,name,role,dept] of accounts) {
    const email = key + '@campus.local';
    if (db.prepare('SELECT id FROM users WHERE email=?').get(email)) continue;
    const password = randomBytes(15).toString('base64url');
    db.prepare('INSERT INTO users(email,name,role,dept,hash) VALUES(?,?,?,?,?)').run(email,name,role,dept,hash(password));
    rows.push({role,email,password});
  }
  return rows;
});
if (issued.length) { console.log('Save these local account credentials in your password manager.'); console.table(issued); }
else console.log('Local accounts already exist.');
db.close();
