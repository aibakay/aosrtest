import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { createSchema } from "../db/schema";
import { SqliteRegistryRepository } from "./sqliteRegistryRepository";
import type { Registry } from "../types";

function sample(overrides: Partial<Registry> = {}): Registry {
  return {
    id: "r1",
    name: "Реестр корпус А",
    objectName: "Жилой дом",
    objectFields: { Наименование_объекта: "Жилой дом", город: "Москва" },
    createdAt: "2026-06-30T12:27:35.847Z",
    items: [
      {
        id: "act1",
        templateCode: "АОСР",
        data: { Номер_акта: "1", Наименование_работ: "Устройство фундамента" },
        orderDirectives: [
          {
            role: "заказчик",
            directive: {
              id: "d1",
              type: "order",
              number: "1",
              date: "2026-01-01",
              title: "",
              responsiblePersonName: "Иванов",
              responsiblePersonPosition: "Прораб",
              role: "заказчик",
              validFrom: "2026-01-01",
              validTo: null,
              organization: "ООО Тест",
              basisText: "",
              comment: "",
              isActive: true,
            },
          },
        ],
        createdAt: "2026-06-30T12:27:52.408Z",
      },
    ],
    ...overrides,
  };
}

describe("SqliteRegistryRepository", () => {
  let repo: SqliteRegistryRepository;

  beforeEach(() => {
    const db = new Database(":memory:");
    createSchema(db);
    repo = new SqliteRegistryRepository(db);
  });

  it("round-trips objectFields and nested items/orderDirectives byte-for-byte", () => {
    const record = sample();
    repo.create(record);
    expect(repo.getById("r1")).toEqual(record);
  });

  it("defaults objectFields/items to empty when absent", () => {
    const record = sample({ objectFields: undefined, items: [] });
    repo.create(record);
    const fetched = repo.getById("r1");
    expect(fetched?.objectFields).toEqual({});
    expect(fetched?.items).toEqual([]);
  });

  it("getAll returns every inserted registry", () => {
    repo.create(sample({ id: "a" }));
    repo.create(sample({ id: "b" }));
    expect(repo.getAll().map((r) => r.id).sort()).toEqual(["a", "b"]);
  });

  it("update replaces the whole items array (mirrors how routes/registries.ts uses it)", () => {
    repo.create(sample());
    const updated = repo.update("r1", { items: [] });
    expect(updated?.items).toEqual([]);
    expect(repo.getById("r1")?.items).toEqual([]);
    // other fields untouched
    expect(repo.getById("r1")?.name).toBe("Реестр корпус А");
  });

  it("update on a missing id returns undefined", () => {
    expect(repo.update("does-not-exist", { name: "x" })).toBeUndefined();
  });

  it("remove deletes the row and reports success/failure correctly", () => {
    repo.create(sample());
    expect(repo.remove("r1")).toBe(true);
    expect(repo.getById("r1")).toBeUndefined();
    expect(repo.remove("r1")).toBe(false);
  });

  describe("mutate", () => {
    it("gives the mutator the row as stored and commits its patch", () => {
      repo.create(sample());
      const result = repo.mutate("r1", (current) => ({
        items: [...current.items, { ...current.items[0], id: "act2" }],
      }));
      expect(result.status).toBe("ok");
      expect(repo.getById("r1")?.items.map((a) => a.id)).toEqual(["act1", "act2"]);
    });

    it("reports a missing registry without calling the mutator", () => {
      let called = false;
      const result = repo.mutate("nope", () => {
        called = true;
        return {};
      });
      expect(result).toEqual({ status: "missing" });
      expect(called).toBe(false);
    });

    it("writes nothing when the mutator returns null", () => {
      repo.create(sample());
      const result = repo.mutate("r1", () => null);
      expect(result).toEqual({ status: "aborted" });
      expect(repo.getById("r1")?.items).toHaveLength(1);
    });

    it("rolls back when the mutator throws", () => {
      repo.create(sample());
      expect(() =>
        repo.mutate("r1", () => {
          throw new Error("нельзя");
        })
      ).toThrow("нельзя");
      expect(repo.getById("r1")?.items).toHaveLength(1);
    });

    /**
     * The lost-update case this method exists for: two "add an act" requests
     * that each read → append → write. Sequential mutate() calls each see the
     * previous one's commit, so both acts survive.
     */
    it("does not lose an act when two additions are applied back to back", () => {
      repo.create(sample({ items: [] }));
      const add = (id: string) =>
        repo.mutate("r1", (current) => ({
          items: [
            ...current.items,
            { id, templateCode: "АОСР", data: {}, orderDirectives: [], createdAt: "now" },
          ],
        }));
      add("a");
      add("b");
      expect(repo.getById("r1")?.items.map((i) => i.id)).toEqual(["a", "b"]);
    });

    it("keeps the id even if the mutator tries to change it", () => {
      repo.create(sample());
      const result = repo.mutate("r1", () => ({ id: "hijacked", name: "Новое имя" }));
      expect(result.status).toBe("ok");
      expect(repo.getById("r1")?.name).toBe("Новое имя");
      expect(repo.getById("hijacked")).toBeUndefined();
    });
  });
});
