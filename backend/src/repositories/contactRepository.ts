import type { Contact } from "../types";
import { SqliteContactRepository } from "./sqliteContactRepository";

/**
 * Storage abstraction for the contact (организации/лица) directory. Backed
 * by SQLite (see sqliteContactRepository.ts) — same pattern as
 * OrderDirectiveRepository, so swapping storage engines later only means
 * adding a new class implementing this interface.
 */
export interface ContactRepository {
  getAll(): Contact[];
  getById(id: string): Contact | undefined;
  create(record: Contact): Contact;
  update(id: string, patch: Partial<Contact>): Contact | undefined;
  remove(id: string): boolean;
}

export const contactRepository: ContactRepository = new SqliteContactRepository();
