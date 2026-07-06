import fs from "fs";
import path from "path";
import type Database from "better-sqlite3";
import type { OrderDirective, Registry } from "../types";

/**
 * Pure DDL/import helpers with no side effects on import — safe to pull into
 * tests against an isolated `:memory:` database without touching the real
 * file-backed singleton in ./index.ts.
 */

export function createSchema(database: Database.Database): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS order_directives (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      number TEXT NOT NULL,
      date TEXT NOT NULL,
      title TEXT NOT NULL,
      responsiblePersonName TEXT NOT NULL,
      responsiblePersonPosition TEXT NOT NULL,
      role TEXT NOT NULL,
      validFrom TEXT NOT NULL,
      validTo TEXT,
      organization TEXT NOT NULL,
      basisText TEXT NOT NULL,
      comment TEXT NOT NULL,
      isActive INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS registries (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      objectName TEXT NOT NULL,
      objectFields TEXT NOT NULL DEFAULT '{}',
      createdAt TEXT NOT NULL,
      items TEXT NOT NULL DEFAULT '[]'
    );

    -- Uploaded replacement templates, keyed by templateCode. The bundled
    -- .docx files under backend/templates/ are never modified (original
    -- templates must not be overwritten) — an upload here just becomes a new,
    -- newer row; templateService prefers the latest row for a code over the
    -- bundled file, but the bundled file remains the fallback/history root.
    CREATE TABLE IF NOT EXISTS template_versions (
      id TEXT PRIMARY KEY,
      templateCode TEXT NOT NULL,
      uploadedAt TEXT NOT NULL,
      fileName TEXT NOT NULL,
      bookmarks TEXT NOT NULL,
      docx BLOB NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_template_versions_code
      ON template_versions (templateCode, uploadedAt);

    -- Reusable organization/person requisites (справочник организаций/лиц) —
    -- picked from a dropdown to fill a registry's "реквизиты_*" fields
    -- instead of retyping them for every new registry.
    CREATE TABLE IF NOT EXISTS contacts (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      requisites TEXT NOT NULL,
      comment TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL
    );
  `);
}

/**
 * One-time safety net: if this is a freshly created (empty) database and the
 * legacy JSON files are still present on disk, import them so a first deploy
 * of this change doesn't start with a blank slate. Idempotent — only runs
 * when both tables are empty. Manual recovery (npm run migrate:json-to-sqlite,
 * or re-entering data via the API) is still the primary path for production;
 * this only helps if the old JSON happens to still be on disk at boot.
 */
export function importLegacyJsonIfEmpty(database: Database.Database, dataDir: string): void {
  const odCount = (database.prepare("SELECT COUNT(*) c FROM order_directives").get() as { c: number }).c;
  const regCount = (database.prepare("SELECT COUNT(*) c FROM registries").get() as { c: number }).c;
  if (odCount > 0 || regCount > 0) return;

  const odPath = path.join(dataDir, "order-directives.json");
  const regPath = path.join(dataDir, "registries.json");

  let importedOd = 0;
  let importedReg = 0;

  try {
    if (fs.existsSync(odPath)) {
      const records = JSON.parse(fs.readFileSync(odPath, "utf-8")) as OrderDirective[];
      const insert = database.prepare(`
        INSERT INTO order_directives
          (id, type, number, date, title, responsiblePersonName, responsiblePersonPosition,
           role, validFrom, validTo, organization, basisText, comment, isActive)
        VALUES (@id, @type, @number, @date, @title, @responsiblePersonName, @responsiblePersonPosition,
                @role, @validFrom, @validTo, @organization, @basisText, @comment, @isActive)
      `);
      for (const r of records) {
        insert.run({ ...r, validTo: r.validTo ?? null, isActive: r.isActive ? 1 : 0 });
        importedOd++;
      }
    }
  } catch (err) {
    console.error("[db] Failed to auto-import legacy order-directives.json:", err);
  }

  try {
    if (fs.existsSync(regPath)) {
      const records = JSON.parse(fs.readFileSync(regPath, "utf-8")) as Registry[];
      const insert = database.prepare(`
        INSERT INTO registries (id, name, objectName, objectFields, createdAt, items)
        VALUES (@id, @name, @objectName, @objectFields, @createdAt, @items)
      `);
      for (const r of records) {
        insert.run({
          id: r.id,
          name: r.name,
          objectName: r.objectName ?? "",
          objectFields: JSON.stringify(r.objectFields ?? {}),
          createdAt: r.createdAt,
          items: JSON.stringify(r.items ?? []),
        });
        importedReg++;
      }
    }
  } catch (err) {
    console.error("[db] Failed to auto-import legacy registries.json:", err);
  }

  if (importedOd > 0 || importedReg > 0) {
    console.log(`[db] Imported ${importedOd} legacy order-directives / ${importedReg} legacy registries from JSON`);
  }
}
