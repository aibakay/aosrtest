import type Database from "better-sqlite3";
import type { RegistryRepository } from "./registryRepository";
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
}
