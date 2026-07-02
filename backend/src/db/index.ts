import fs from "fs";
import path from "path";
import Database from "better-sqlite3";
import { createSchema, importLegacyJsonIfEmpty } from "./schema";

export { createSchema, importLegacyJsonIfEmpty } from "./schema";

const DEFAULT_DB_PATH = path.join(__dirname, "../../data/app.db");
export const DB_PATH = process.env.SQLITE_PATH ?? DEFAULT_DB_PATH;

let _db: Database.Database | null = null;

/**
 * Lazily opens (once) the shared, file-backed SQLite singleton used in
 * production/dev. Deliberately NOT opened at module-import time: repository
 * tests import the repository *classes* directly and always pass their own
 * `:memory:` instance, so this must only run when something actually asks
 * for the default DB — otherwise every test file that merely imports a
 * repository class would open (and pragma-lock) the same real app.db file.
 */
export function getDb(): Database.Database {
  if (_db) return _db;

  if (!process.env.SQLITE_PATH && process.env.NODE_ENV === "production") {
    // Without SQLITE_PATH pointing at a mounted Railway Volume, the DB file
    // silently lands on the container's ephemeral disk — the exact data-loss
    // risk this migration exists to fix.
    console.warn(
      "WARNING: SQLITE_PATH is not set. The database will be written to " +
        `${DEFAULT_DB_PATH}, which is NOT persistent storage in production. ` +
        "Attach a Railway Volume and set SQLITE_PATH to a path inside it."
    );
  }

  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  createSchema(db);
  importLegacyJsonIfEmpty(db, path.join(__dirname, "../../data"));

  _db = db;
  return db;
}
