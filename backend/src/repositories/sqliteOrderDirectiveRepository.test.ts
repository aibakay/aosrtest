import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { createSchema } from "../db/schema";
import { SqliteOrderDirectiveRepository } from "./sqliteOrderDirectiveRepository";
import type { OrderDirective } from "../types";

function sample(overrides: Partial<OrderDirective> = {}): OrderDirective {
  return {
    id: "d1",
    type: "order",
    number: "42",
    date: "2026-01-01",
    title: "Test order",
    responsiblePersonName: "Иванов И.И.",
    responsiblePersonPosition: "Прораб",
    role: "заказчик",
    validFrom: "2026-01-01",
    validTo: null,
    organization: "ООО Тест",
    basisText: "Приказ № 42",
    comment: "",
    isActive: true,
    ...overrides,
  };
}

describe("SqliteOrderDirectiveRepository", () => {
  let repo: SqliteOrderDirectiveRepository;

  beforeEach(() => {
    const db = new Database(":memory:");
    createSchema(db);
    repo = new SqliteOrderDirectiveRepository(db);
  });

  it("round-trips a record including validTo: null and isActive: false", () => {
    const record = sample({ validTo: null, isActive: false });
    repo.create(record);
    const fetched = repo.getById("d1");
    expect(fetched).toEqual(record);
    expect(typeof fetched!.isActive).toBe("boolean");
  });

  it("round-trips a non-null validTo", () => {
    repo.create(sample({ validTo: "2026-12-31" }));
    expect(repo.getById("d1")!.validTo).toBe("2026-12-31");
  });

  it("getAll returns every inserted record", () => {
    repo.create(sample({ id: "a" }));
    repo.create(sample({ id: "b" }));
    expect(repo.getAll().map((r) => r.id).sort()).toEqual(["a", "b"]);
  });

  it("update merges a partial patch and persists it", () => {
    repo.create(sample());
    const updated = repo.update("d1", { organization: "Новая организация" });
    expect(updated?.organization).toBe("Новая организация");
    expect(repo.getById("d1")?.organization).toBe("Новая организация");
    // untouched fields survive
    expect(repo.getById("d1")?.number).toBe("42");
  });

  it("update on a missing id returns undefined", () => {
    expect(repo.update("does-not-exist", { comment: "x" })).toBeUndefined();
  });

  it("remove deletes the row and reports success/failure correctly", () => {
    repo.create(sample());
    expect(repo.remove("d1")).toBe(true);
    expect(repo.getById("d1")).toBeUndefined();
    expect(repo.remove("d1")).toBe(false);
  });
});
