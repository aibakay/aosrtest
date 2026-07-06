import { randomUUID } from "crypto";
import { Contact, ContactInput, ValidationError } from "../types";
import { contactRepository } from "../repositories/contactRepository";

const repo = contactRepository;

export function listContacts(): Contact[] {
  return repo.getAll();
}

export function getContact(id: string): Contact | undefined {
  return repo.getById(id);
}

export function validateInput(input: Partial<ContactInput>): ValidationError[] {
  const errors: ValidationError[] = [];
  const required: Array<[keyof ContactInput, string]> = [
    ["kind", "Тип (организация/лицо)"],
    ["name", "Название/ФИО"],
    ["requisites", "Реквизиты"],
  ];
  for (const [key, label] of required) {
    const v = input[key];
    if (v === undefined || v === null || String(v).trim() === "") {
      errors.push({ field: String(key), message: `Поле "${label}" обязательно` });
    }
  }
  if (input.kind && input.kind !== "organization" && input.kind !== "person") {
    errors.push({ field: "kind", message: "Тип должен быть organization или person" });
  }
  return errors;
}

function normalize(input: ContactInput): ContactInput {
  return {
    kind: input.kind,
    name: input.name ?? "",
    role: input.role ?? "",
    requisites: input.requisites ?? "",
    comment: input.comment ?? "",
  };
}

export function createContact(input: ContactInput): Contact {
  const record: Contact = { id: randomUUID(), createdAt: new Date().toISOString(), ...normalize(input) };
  return repo.create(record);
}

export function updateContact(id: string, input: Partial<ContactInput>): Contact | undefined {
  const current = repo.getById(id);
  if (!current) return undefined;
  // Merge onto the existing record before normalizing so a partial patch
  // doesn't blank out fields the caller didn't include.
  return repo.update(id, normalize({ ...current, ...input }));
}

export function deleteContact(id: string): boolean {
  return repo.remove(id);
}
