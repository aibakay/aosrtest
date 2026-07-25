import { describe, it, expect } from "vitest";
import { actTitle, actNumber, actDate } from "./registryFormatting";
import type { ActEntry } from "../types";

function act(data: Record<string, string>, templateCode = "АОСР"): ActEntry {
  return { id: "a1", templateCode, data, orderDirectives: [], createdAt: "2026-06-30T00:00:00Z" };
}

describe("actTitle", () => {
  it("combines the template title with the work/object name", () => {
    expect(actTitle(act({ Наименование_работ: "Устройство фундамента" }))).toContain(
      "Устройство фундамента"
    );
  });

  it("falls back to the template code for an unknown template", () => {
    expect(actTitle(act({}, "НЕТ_ТАКОГО"))).toBe("НЕТ_ТАКОГО");
  });
});

describe("actNumber", () => {
  it("accepts either casing used by the templates", () => {
    expect(actNumber(act({ Номер_акта: "7" }))).toBe("7");
    expect(actNumber(act({ номер_акта: "8" }))).toBe("8");
  });

  it("returns an empty string when the act has no number", () => {
    expect(actNumber(act({}))).toBe("");
  });
});

describe("actDate", () => {
  /**
   * Regression: a date-only ISO string parses as UTC midnight, so formatting
   * it in a negative-offset server timezone used to print the previous day —
   * the registry table disagreed with the date printed inside the act itself.
   */
  it("keeps the calendar date regardless of the server timezone", () => {
    const original = process.env.TZ;
    try {
      process.env.TZ = "America/Los_Angeles"; // UTC-7/-8
      expect(actDate(act({ Дата_акта_picker: "2026-06-28" }))).toBe("28.06.2026");
      process.env.TZ = "Asia/Vladivostok"; // UTC+10
      expect(actDate(act({ Дата_акта_picker: "2026-06-28" }))).toBe("28.06.2026");
    } finally {
      process.env.TZ = original;
    }
  });

  it("falls back to the work-end date when there is no act date", () => {
    expect(actDate(act({ Дата_оконч_picker: "2026-01-09" }))).toBe("09.01.2026");
  });

  it("returns unparseable input unchanged instead of NaN", () => {
    expect(actDate(act({ Дата_акта_picker: "не дата" }))).toBe("не дата");
  });

  it("returns an empty string when no date field is present", () => {
    expect(actDate(act({}))).toBe("");
  });
});
