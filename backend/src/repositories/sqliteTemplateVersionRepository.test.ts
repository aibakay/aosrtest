import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { createSchema } from "../db/schema";
import { SqliteTemplateVersionRepository } from "./sqliteTemplateVersionRepository";
import type { TemplateVersion } from "./templateVersionRepository";

function sample(overrides: Partial<TemplateVersion> = {}): TemplateVersion {
  return {
    id: "v1",
    templateCode: "АОСР",
    uploadedAt: "2026-07-01T10:00:00.000Z",
    fileName: "АОСР_новый.docx",
    bookmarks: ["Номер_акта", "Наименование_объекта"],
    docx: Buffer.from("fake docx bytes"),
    ...overrides,
  };
}

describe("SqliteTemplateVersionRepository", () => {
  let repo: SqliteTemplateVersionRepository;

  beforeEach(() => {
    const db = new Database(":memory:");
    createSchema(db);
    repo = new SqliteTemplateVersionRepository(db);
  });

  it("round-trips bookmarks and the docx BLOB byte-for-byte", () => {
    const record = sample();
    repo.create(record);
    const fetched = repo.getLatestByCode("АОСР");
    expect(fetched).toEqual(record);
  });

  it("getLatestByCode returns the most recently uploaded version for that code", () => {
    repo.create(sample({ id: "v1", uploadedAt: "2026-07-01T10:00:00.000Z" }));
    repo.create(sample({ id: "v2", uploadedAt: "2026-07-02T10:00:00.000Z" }));
    expect(repo.getLatestByCode("АОСР")?.id).toBe("v2");
  });

  it("listByCode returns all versions for that code, newest first", () => {
    repo.create(sample({ id: "v1", uploadedAt: "2026-07-01T10:00:00.000Z" }));
    repo.create(sample({ id: "v2", uploadedAt: "2026-07-02T10:00:00.000Z" }));
    repo.create(sample({ id: "other", templateCode: "АГИ", uploadedAt: "2026-07-03T10:00:00.000Z" }));
    expect(repo.listByCode("АОСР").map((v) => v.id)).toEqual(["v2", "v1"]);
  });

  it("returns undefined/empty when no version exists for a code", () => {
    expect(repo.getLatestByCode("НЕТ_ТАКОГО")).toBeUndefined();
    expect(repo.listByCode("НЕТ_ТАКОГО")).toEqual([]);
  });

  /**
   * uploadedAt has millisecond resolution, so two uploads in the same tick tie.
   * Insertion order decides — otherwise "latest", which every generation reads,
   * is whichever row SQLite happens to return first.
   */
  it("breaks an identical-timestamp tie by insertion order", () => {
    const sameInstant = "2026-07-01T10:00:00.000Z";
    repo.create(sample({ id: "first", uploadedAt: sameInstant }));
    repo.create(sample({ id: "second", uploadedAt: sameInstant }));
    expect(repo.getLatestByCode("АОСР")?.id).toBe("second");
    expect(repo.listByCode("АОСР").map((v) => v.id)).toEqual(["second", "first"]);
  });
});
