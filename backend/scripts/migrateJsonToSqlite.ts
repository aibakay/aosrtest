/**
 * One-shot, idempotent migration of the legacy JSON data files into SQLite.
 *
 * Usage:
 *   npm run migrate:json-to-sqlite [-- --data-dir <path>]
 *
 * By default reads backend/data/order-directives.json and
 * backend/data/registries.json. Pass --data-dir to point at a different
 * folder (e.g. a manually restored production backup placed elsewhere).
 * Safe to run multiple times — uses INSERT OR REPLACE.
 */
import fs from "fs";
import path from "path";
import { getDb, createSchema } from "../src/db";
import type { OrderDirective, Registry } from "../src/types";

const db = getDb();

function parseDataDir(): string {
  const flagIdx = process.argv.indexOf("--data-dir");
  if (flagIdx !== -1 && process.argv[flagIdx + 1]) {
    return path.resolve(process.argv[flagIdx + 1]);
  }
  return path.join(__dirname, "../data");
}

function migrateOrderDirectives(dataDir: string): number {
  const filePath = path.join(dataDir, "order-directives.json");
  if (!fs.existsSync(filePath)) return 0;

  const records = JSON.parse(fs.readFileSync(filePath, "utf-8")) as OrderDirective[];
  const insert = db.prepare(`
    INSERT OR REPLACE INTO order_directives
      (id, type, number, date, title, responsiblePersonName, responsiblePersonPosition,
       role, validFrom, validTo, organization, basisText, comment, isActive)
    VALUES (@id, @type, @number, @date, @title, @responsiblePersonName, @responsiblePersonPosition,
            @role, @validFrom, @validTo, @organization, @basisText, @comment, @isActive)
  `);
  const importMany = db.transaction((items: OrderDirective[]) => {
    for (const r of items) {
      insert.run({ ...r, validTo: r.validTo ?? null, isActive: r.isActive ? 1 : 0 });
    }
  });
  importMany(records);
  return records.length;
}

function migrateRegistries(dataDir: string): number {
  const filePath = path.join(dataDir, "registries.json");
  if (!fs.existsSync(filePath)) return 0;

  const records = JSON.parse(fs.readFileSync(filePath, "utf-8")) as Registry[];
  const insert = db.prepare(`
    INSERT OR REPLACE INTO registries (id, name, objectName, objectFields, createdAt, items)
    VALUES (@id, @name, @objectName, @objectFields, @createdAt, @items)
  `);
  const importMany = db.transaction((items: Registry[]) => {
    for (const r of items) {
      insert.run({
        id: r.id,
        name: r.name,
        objectName: r.objectName ?? "",
        objectFields: JSON.stringify(r.objectFields ?? {}),
        createdAt: r.createdAt,
        items: JSON.stringify(r.items ?? []),
      });
    }
  });
  importMany(records);
  return records.length;
}

function main(): void {
  const dataDir = parseDataDir();
  createSchema(db);

  const odFile = path.join(dataDir, "order-directives.json");
  const regFile = path.join(dataDir, "registries.json");

  if (!fs.existsSync(odFile) && !fs.existsSync(regFile)) {
    console.log(`Нет JSON-файлов для переноса в ${dataDir} — нечего мигрировать.`);
    process.exitCode = 1;
    return;
  }

  const odCount = migrateOrderDirectives(dataDir);
  const regCount = migrateRegistries(dataDir);

  console.log(`Готово: перенесено ${odCount} приказов/распоряжений, ${regCount} реестров (из ${dataDir}).`);
}

main();
