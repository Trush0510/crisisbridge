import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';

export const departments = ['Academic services', 'International support', 'Student finance', 'Wellbeing', 'Accommodation'];
export function database(path = process.env.CRISISBRIDGE_DB || 'data/crisisbridge.sqlite') {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL, dept TEXT, hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS cases(id INTEGER PRIMARY KEY, owner INTEGER NOT NULL REFERENCES users, title TEXT NOT NULL, details TEXT NOT NULL, priority TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'Open', created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY, case_id INTEGER NOT NULL REFERENCES cases, dept TEXT NOT NULL, request TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'Pending', reason TEXT, UNIQUE(case_id,dept));
    CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, case_id INTEGER NOT NULL REFERENCES cases, actor INTEGER NOT NULL REFERENCES users, message TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`);
  return db;
}
export function hash(password, salt = randomBytes(16).toString('hex')) {
  return salt + '.' + scryptSync(password, salt, 64).toString('hex');
}
export function verify(password, stored) {
  return timingSafeEqual(Buffer.from(hash(password, stored.split('.')[0])), Buffer.from(stored));
}
export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = fn(); db.exec('COMMIT'); return result; }
  catch (err) { db.exec('ROLLBACK'); throw err; }
}
