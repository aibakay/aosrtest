import { describe, it, expect, afterEach } from "vitest";
import { createDirective, updateDirective, deleteDirective } from "./orderDirectiveService";
import type { OrderDirectiveInput } from "../types";

function sample(overrides: Partial<OrderDirectiveInput> = {}): OrderDirectiveInput {
  return {
    type: "order",
    number: "1",
    date: "2026-01-01",
    title: "Test",
    responsiblePersonName: "Иванов",
    responsiblePersonPosition: "Прораб",
    role: "заказчик",
    validFrom: "2026-01-01",
    validTo: null,
    organization: "ООО Тест",
    basisText: "Приказ № 1",
    comment: "исходный комментарий",
    isActive: true,
    ...overrides,
  };
}

describe("updateDirective", () => {
  const createdIds: string[] = [];
  afterEach(() => {
    for (const id of createdIds.splice(0)) deleteDirective(id);
  });

  it("merges a partial patch onto the existing record instead of blanking omitted fields", () => {
    const created = createDirective(sample());
    createdIds.push(created.id);

    // Only patch `number` — everything else should survive untouched.
    const updated = updateDirective(created.id, { ...created, number: "2" });

    expect(updated?.number).toBe("2");
    expect(updated?.comment).toBe("исходный комментарий");
    expect(updated?.organization).toBe("ООО Тест");
    expect(updated?.responsiblePersonName).toBe("Иванов");
  });

  it("does not blank optional fields when the caller omits them from the patch", () => {
    const created = createDirective(sample());
    createdIds.push(created.id);

    // Simulate a minimal client that only sends required + one changed field.
    const updated = updateDirective(created.id, {
      type: created.type,
      number: created.number,
      date: created.date,
      role: created.role,
      validFrom: created.validFrom,
      comment: "новый комментарий",
    });

    expect(updated?.comment).toBe("новый комментарий");
    // Fields not present in the patch must survive from the existing record.
    expect(updated?.organization).toBe("ООО Тест");
    expect(updated?.basisText).toBe("Приказ № 1");
  });

  it("returns undefined for a missing id", () => {
    expect(updateDirective("does-not-exist", { comment: "x" })).toBeUndefined();
  });
});
