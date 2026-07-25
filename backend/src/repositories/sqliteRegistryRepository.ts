import type Database from "better-sqlite3";
import type { RegistryRepository, MutateResult } from "./registryRepository";
import type { Registry } from "../types";
import { getDb } from "../db";

interface RegistryRow {
  id: string;
  name: string;
  objectName: string;
  objectFields: string;
  createdAt: string;
  items: string;
}

function rowToRecord(row: RegistryRow): Registry {
  return {
    id: row.id,
    name: row.name,
    objectName: row.objectName,
    objectFields: JSON.parse(row.objectFields),
    createdAt: row.createdAt,
    items: JSON.parse(row.items),
  };
}

function recordToRow(record: Registry): RegistryRow {
  return {
    id: record.id,
    name: record.name,
    objectName: record.objectName,
    objectFields: JSON.stringify(record.objectFields ?? {}),
    createdAt: record.createdAt,
    items: JSON.stringify(record.items ?? []),
  };
}

export class SqliteRegistryRepository implements RegistryRepository {
  constructor(private readonly db: Database.Database = getDb()) {}

  getAll(): Registry[] {
    const rows = this.db.prepare("SELECT * FROM registries").all() as RegistryRow[];
    return rows.map(rowToRecord);
  }

  getById(id: string): Registry | undefined {
    const row = this.db.prepare("SELECT * FROM registries WHERE id = ?").get(id) as RegistryRow | undefined;
    return row ? rowToRecord(row) : undefined;
  }

  create(record: Registry): Registry {
    const row = recordToRow(record);
    this.db
      .prepare(
        `INSERT INTO registries (id, name, objectName, objectFields, createdAt, items)
         VALUES (@id, @name, @objectName, @objectFields, @createdAt, @items)`
      )
      .run(row);
    return record;
  }

  update(id: string, patch: Partial<Registry>): Registry | undefined {
    const current = this.getById(id);
    if (!current) return undefined;
    const updated: Registry = { ...current, ...patch, id };
    const row = recordToRow(updated);
    this.db
      .prepare(
        `UPDATE registries SET
          name = @name, objectName = @objectName, objectFields = @objectFields,
          createdAt = @createdAt, items = @items
         WHERE id = @id`
      )
      .run(row);
    return updated;
  }

  remove(id: string): boolean {
    const result = this.db.prepare("DELETE FROM registries WHERE id = ?").run(id);
    return result.changes > 0;
  }

  mutate(id: string, mutator: (current: Registry) => Partial<Registry> | null): MutateResult {
    // better-sqlite3 transactions are synchronous, so the read and the write
    // cannot be interleaved with another request. `.immediate` takes the write
    // lock up front, which also keeps this correct if a second process (the
    // JSON migration script) ever touches the same file.
    const run = this.db.transaction((): MutateResult => {
      const current = this.getById(id);
      if (!current) return { status: "missing" };

      const patch = mutator(current);
      if (patch === null) return { status: "aborted" };

      const updated: Registry = { ...current, ...patch, id };
      this.db
        .prepare(
          `UPDATE registries SET
            name = @name, objectName = @objectName, objectFields = @objectFields,
            createdAt = @createdAt, items = @items
           WHERE id = @id`
        )
        .run(recordToRow(updated));
      return { status: "ok", registry: updated };
    });

    return run.immediate();
  }
}
