import { describe, it, expect } from "vitest";
import { findActNumberField, suggestNextActNumber } from "./actNumberingService";
import type { ActEntry, FieldDef } from "../types";

function act(templateCode: string, number: string): ActEntry {
  return {
    id: `id-${Math.random()}`,
    templateCode,
    data: { Номер_акта: number },
    createdAt: new Date().toISOString(),
  };
}

describe("findActNumberField", () => {
  it("finds the capitalized variant", () => {
    const fields: FieldDef[] = [{ name: "Номер_акта", label: "Номер акта", type: "text", required: true, group: "Акт" }];
    expect(findActNumberField(fields)).toBe("Номер_акта");
  });

  it("finds the lowercase variant used by some templates", () => {
    const fields: FieldDef[] = [{ name: "номер_акта", label: "Номер акта", type: "text", required: true, group: "Акт" }];
    expect(findActNumberField(fields)).toBe("номер_акта");
  });

  it("returns null when the template has no act-number bookmark", () => {
    const fields: FieldDef[] = [{ name: "Наименование_объекта", label: "Объект", type: "text", required: true, group: "Объект" }];
    expect(findActNumberField(fields)).toBeNull();
  });
});

describe("suggestNextActNumber", () => {
  it("suggests 1 for the first act of a given type", () => {
    expect(suggestNextActNumber([], "АОСР", "Номер_акта")).toBe("1");
  });

  it("suggests one past the highest existing numeric value for that type", () => {
    const items = [act("АОСР", "1"), act("АОСР", "3"), act("АОСР", "2")];
    expect(suggestNextActNumber(items, "АОСР", "Номер_акта")).toBe("4");
  });

  it("only considers acts of the same templateCode", () => {
    const items = [act("АОСР", "5"), act("АООК", "1")];
    expect(suggestNextActNumber(items, "АООК", "Номер_акта")).toBe("2");
  });

  it("extracts the leading number from non-purely-numeric values", () => {
    const items = [act("АОСР", "12/2026-К")];
    expect(suggestNextActNumber(items, "АОСР", "Номер_акта")).toBe("13");
  });

  it("falls back to counting when no existing value is numeric", () => {
    const items = [act("АОСР", "б/н"), act("АОСР", "б/н")];
    expect(suggestNextActNumber(items, "АОСР", "Номер_акта")).toBe("3");
  });
});
