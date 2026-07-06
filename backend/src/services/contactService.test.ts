import { describe, it, expect, afterEach } from "vitest";
import { createContact, updateContact, deleteContact, validateInput } from "./contactService";
import type { ContactInput } from "../types";

function sample(overrides: Partial<ContactInput> = {}): ContactInput {
  return {
    kind: "organization",
    name: "ООО Тест",
    role: "заказчик",
    requisites: "ООО «Тест», ИНН 0000000000, г. Москва",
    comment: "",
    ...overrides,
  };
}

describe("validateInput", () => {
  it("requires kind, name and requisites", () => {
    const errors = validateInput({});
    expect(errors.map((e) => e.field).sort()).toEqual(["kind", "name", "requisites"]);
  });

  it("rejects a kind outside organization/person", () => {
    const errors = validateInput({ ...sample(), kind: "other" as ContactInput["kind"] });
    expect(errors.some((e) => e.field === "kind")).toBe(true);
  });

  it("passes for a valid organization", () => {
    expect(validateInput(sample())).toEqual([]);
  });
});

describe("updateContact", () => {
  const createdIds: string[] = [];
  afterEach(() => {
    for (const id of createdIds.splice(0)) deleteContact(id);
  });

  it("merges a partial patch onto the existing record instead of blanking omitted fields", () => {
    const created = createContact(sample());
    createdIds.push(created.id);

    const updated = updateContact(created.id, { name: "ООО Новое" });

    expect(updated?.name).toBe("ООО Новое");
    expect(updated?.requisites).toBe(created.requisites);
    expect(updated?.role).toBe(created.role);
  });

  it("returns undefined for an unknown id", () => {
    expect(updateContact("does-not-exist", { name: "x" })).toBeUndefined();
  });
});
