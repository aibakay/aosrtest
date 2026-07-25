import { describe, it, expect } from "vitest";
import { sanitizeFieldValues, validate } from "./validationService";

describe("sanitizeFieldValues", () => {
  it("passes strings through untouched, including significant whitespace", () => {
    const { data, errors } = sanitizeFieldValues({ Номер_акта: "42", Поле: " с пробелом " });
    expect(data).toEqual({ Номер_акта: "42", Поле: " с пробелом " });
    expect(errors).toEqual([]);
  });

  it("coerces numbers and booleans a JSON client may send", () => {
    const { data, errors } = sanitizeFieldValues({ Номер_акта: 42, Флаг: true });
    expect(data).toEqual({ Номер_акта: "42", Флаг: "true" });
    expect(errors).toEqual([]);
  });

  it("drops null/undefined instead of writing them into the document", () => {
    const { data, errors } = sanitizeFieldValues({ a: null, b: undefined, c: "ок" });
    expect(data).toEqual({ c: "ок" });
    expect(errors).toEqual([]);
  });

  it("rejects a nested object with a field-level message rather than crashing later", () => {
    const { data, errors } = sanitizeFieldValues({ Поле: { вложено: 1 } });
    expect(data).toEqual({});
    expect(errors).toEqual([{ field: "Поле", message: 'Поле "Поле" должно быть текстом' }]);
  });

  it("rejects arrays as values", () => {
    const { errors } = sanitizeFieldValues({ Поле: ["a", "b"] });
    expect(errors).toHaveLength(1);
  });

  it("prefixes field paths so the client can point at the right form section", () => {
    const { errors } = sanitizeFieldValues({ Поле: {} }, "objectFields");
    expect(errors[0].field).toBe("objectFields.Поле");
  });

  it("rejects a non-object payload", () => {
    expect(sanitizeFieldValues("строка").errors).toHaveLength(1);
    expect(sanitizeFieldValues([1, 2]).errors).toHaveLength(1);
  });

  it("treats a missing payload as empty, leaving required-field checks to validate()", () => {
    expect(sanitizeFieldValues(undefined)).toEqual({ data: {}, errors: [] });
    expect(sanitizeFieldValues(null)).toEqual({ data: {}, errors: [] });
  });
});

describe("validate", () => {
  it("rejects an unknown template code", () => {
    const errors = validate({ templateCode: "нет-такого", data: {} });
    expect(errors).toHaveLength(1);
    expect(errors[0].field).toBe("templateCode");
  });

  it("reports every empty required field of a real template", () => {
    const errors = validate({ templateCode: "АОСР", data: {} });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.every((e) => e.message.includes("обязательно"))).toBe(true);
  });

  it("treats a whitespace-only value as missing", () => {
    const withBlank = validate({ templateCode: "АОСР", data: { Наименование_объекта: "   " } });
    expect(withBlank.some((e) => e.field === "Наименование_объекта")).toBe(true);
  });
});
