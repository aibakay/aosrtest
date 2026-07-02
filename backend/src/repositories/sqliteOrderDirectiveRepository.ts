import type Database from "better-sqlite3";
import type { OrderDirectiveRepository } from "./orderDirectiveRepository";
import type { OrderDirective } from "../types";
import { getDb } from "../db";

interface OrderDirectiveRow {
  id: string;
  type: string;
  number: string;
  date: string;
  title: string;
  responsiblePersonName: string;
  responsiblePersonPosition: string;
  role: string;
  validFrom: string;
  validTo: string | null;
  organization: string;
  basisText: string;
  comment: string;
  isActive: number;
}

function rowToRecord(row: OrderDirectiveRow): OrderDirective {
  return {
    ...row,
    type: row.type as OrderDirective["type"],
    validTo: row.validTo,
    isActive: row.isActive === 1,
  };
}

function recordToRow(record: OrderDirective): OrderDirectiveRow {
  return { ...record, validTo: record.validTo ?? null, isActive: record.isActive ? 1 : 0 };
}

export class SqliteOrderDirectiveRepository implements OrderDirectiveRepository {
  constructor(private readonly db: Database.Database = getDb()) {}

  getAll(): OrderDirective[] {
    const rows = this.db.prepare("SELECT * FROM order_directives").all() as OrderDirectiveRow[];
    return rows.map(rowToRecord);
  }

  getById(id: string): OrderDirective | undefined {
    const row = this.db.prepare("SELECT * FROM order_directives WHERE id = ?").get(id) as
      | OrderDirectiveRow
      | undefined;
    return row ? rowToRecord(row) : undefined;
  }

  create(record: OrderDirective): OrderDirective {
    const row = recordToRow(record);
    this.db
      .prepare(
        `INSERT INTO order_directives
          (id, type, number, date, title, responsiblePersonName, responsiblePersonPosition,
           role, validFrom, validTo, organization, basisText, comment, isActive)
         VALUES (@id, @type, @number, @date, @title, @responsiblePersonName, @responsiblePersonPosition,
                 @role, @validFrom, @validTo, @organization, @basisText, @comment, @isActive)`
      )
      .run(row);
    return record;
  }

  update(id: string, patch: Partial<OrderDirective>): OrderDirective | undefined {
    const current = this.getById(id);
    if (!current) return undefined;
    const updated: OrderDirective = { ...current, ...patch, id };
    const row = recordToRow(updated);
    this.db
      .prepare(
        `UPDATE order_directives SET
          type = @type, number = @number, date = @date, title = @title,
          responsiblePersonName = @responsiblePersonName, responsiblePersonPosition = @responsiblePersonPosition,
          role = @role, validFrom = @validFrom, validTo = @validTo, organization = @organization,
          basisText = @basisText, comment = @comment, isActive = @isActive
         WHERE id = @id`
      )
      .run(row);
    return updated;
  }

  remove(id: string): boolean {
    const result = this.db.prepare("DELETE FROM order_directives WHERE id = ?").run(id);
    return result.changes > 0;
  }
}
