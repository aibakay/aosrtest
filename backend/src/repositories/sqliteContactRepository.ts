import type Database from "better-sqlite3";
import type { ContactRepository } from "./contactRepository";
import type { Contact } from "../types";
import { getDb } from "../db";

type ContactRow = Contact;

export class SqliteContactRepository implements ContactRepository {
  constructor(private readonly db: Database.Database = getDb()) {}

  getAll(): Contact[] {
    return this.db.prepare("SELECT * FROM contacts ORDER BY name").all() as ContactRow[];
  }

  getById(id: string): Contact | undefined {
    return this.db.prepare("SELECT * FROM contacts WHERE id = ?").get(id) as ContactRow | undefined;
  }

  create(record: Contact): Contact {
    this.db
      .prepare(
        `INSERT INTO contacts (id, kind, name, role, requisites, comment, createdAt)
         VALUES (@id, @kind, @name, @role, @requisites, @comment, @createdAt)`
      )
      .run(record);
    return record;
  }

  update(id: string, patch: Partial<Contact>): Contact | undefined {
    const current = this.getById(id);
    if (!current) return undefined;
    const updated: Contact = { ...current, ...patch, id };
    this.db
      .prepare(
        `UPDATE contacts SET kind = @kind, name = @name, role = @role,
          requisites = @requisites, comment = @comment
         WHERE id = @id`
      )
      .run(updated);
    return updated;
  }

  remove(id: string): boolean {
    const result = this.db.prepare("DELETE FROM contacts WHERE id = ?").run(id);
    return result.changes > 0;
  }
}
