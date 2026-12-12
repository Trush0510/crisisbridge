export const caseTypes = ['Family emergency', 'Bereavement', 'Medical', 'Financial', 'Passport', 'Accommodation', 'Travel', 'Other'];
export function installWorkflow(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS submissions(
      owner INTEGER NOT NULL REFERENCES users, token TEXT NOT NULL,
      case_id INTEGER NOT NULL REFERENCES cases, PRIMARY KEY(owner,token));
    CREATE TABLE IF NOT EXISTS intake(case_id INTEGER PRIMARY KEY REFERENCES cases, category TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS approvals(id INTEGER PRIMARY KEY, task_id INTEGER UNIQUE NOT NULL REFERENCES tasks, request TEXT NOT NULL, outcome TEXT NOT NULL DEFAULT 'Pending', note TEXT);
    CREATE TABLE IF NOT EXISTS followups(id INTEGER PRIMARY KEY, case_id INTEGER NOT NULL REFERENCES cases, due TEXT NOT NULL, plan TEXT NOT NULL, completed INTEGER DEFAULT 0);`);
}
