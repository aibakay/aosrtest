import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import Database from "better-sqlite3";
import { createSchema, importLegacyJsonIfEmpty } from "./schema";

describe("importLegacyJsonIfEmpty", () => {
  let dataDir: string;

  beforeEach(() => {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "sqlite-legacy-import-"));
  });

  afterEach(() => {
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  it("imports order-directives.json and registries.json into an empty database", () => {
    fs.writeFileSync(
      path.join(dataDir, "order-directives.json"),
      JSON.stringify([
        {
          id: "d1",
          type: "order",
          number: "1",
          date: "2026-01-01",
          title: "",
          responsiblePersonName: "",
          responsiblePersonPosition: "",
          role: "заказчик",
          validFrom: "2026-01-01",
          validTo: null,
          organization: "",
          basisText: "",
          comment: "",
          isActive: true,
        },
      ])
    );
    fs.writeFileSync(
      path.join(dataDir, "registries.json"),
      JSON.stringify([{ id: "r1", name: "Реестр", objectName: "", createdAt: "2026-01-01T00:00:00Z", items: [] }])
    );

    const db = new Database(":memory:");
    createSchema(db);
    importLegacyJsonIfEmpty(db, dataDir);

    expect((db.prepare("SELECT COUNT(*) c FROM order_directives").get() as { c: number }).c).toBe(1);
    expect((db.prepare("SELECT COUNT(*) c FROM registries").get() as { c: number }).c).toBe(1);
  });

  it("does not duplicate or overwrite data when tables are already non-empty", () => {
    const db = new Database(":memory:");
    createSchema(db);
    db.prepare(
      `INSERT INTO order_directives
        (id, type, number, date, title, responsiblePersonName, responsiblePersonPosition,
         role, validFrom, validTo, organization, basisText, comment, isActive)
       VALUES ('existing', 'order', '1', '2026-01-01', '', '', '', 'заказчик', '2026-01-01', NULL, '', '', '', 1)`
    ).run();

    fs.writeFileSync(
      path.join(dataDir, "order-directives.json"),
      JSON.stringify([{ id: "should-not-import", type: "order", number: "9", date: "2026-01-01", title: "", responsiblePersonName: "", responsiblePersonPosition: "", role: "заказчик", validFrom: "2026-01-01", validTo: null, organization: "", basisText: "", comment: "", isActive: true }])
    );

    importLegacyJsonIfEmpty(db, dataDir);

    const rows = db.prepare("SELECT id FROM order_directives").all() as { id: string }[];
    expect(rows).toEqual([{ id: "existing" }]);
  });

  it("is a silent no-op when no legacy JSON files exist", () => {
    const db = new Database(":memory:");
    createSchema(db);
    expect(() => importLegacyJsonIfEmpty(db, dataDir)).not.toThrow();
    expect((db.prepare("SELECT COUNT(*) c FROM order_directives").get() as { c: number }).c).toBe(0);
  });
});
