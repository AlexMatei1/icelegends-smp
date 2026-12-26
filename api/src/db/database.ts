import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { env } from "../config/env.js";

const dbFilePath = path.resolve(env.DB_PATH);
fs.mkdirSync(path.dirname(dbFilePath), { recursive: true });

export const db = new DatabaseSync(dbFilePath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
  PRAGMA synchronous = NORMAL;
`);

let txDepth = 0;

/**
 * Executes a synchronous callback inside an atomic SQLite `BEGIN IMMEDIATE` transaction.
 * Supports safe nesting via SAVEPOINTs when composed across helpers.
 */
export function runInTransaction<T>(fn: () => T): T {
  if (txDepth === 0) {
    db.exec("BEGIN IMMEDIATE");
    txDepth = 1;
    try {
      const result = fn();
      db.exec("COMMIT");
      txDepth = 0;
      return result;
    } catch (err) {
      txDepth = 0;
      try {
        db.exec("ROLLBACK");
      } catch {
        // Ignore rollback failure if SQLite already aborted the transaction.
      }
      throw err;
    }
  }

  const sp = `sp_${txDepth++}`;
  db.exec(`SAVEPOINT ${sp}`);
  try {
    const result = fn();
    db.exec(`RELEASE SAVEPOINT ${sp}`);
    txDepth--;
    return result;
  } catch (err) {
    txDepth--;
    try {
      db.exec(`ROLLBACK TO SAVEPOINT ${sp}`);
      db.exec(`RELEASE SAVEPOINT ${sp}`);
    } catch {
      // Ignore savepoint rollback failure.
    }
    throw err;
  }
}

export function closeDatabase(): void {
  db.close();
}
