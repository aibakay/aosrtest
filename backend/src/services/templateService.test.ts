import { describe, it, expect } from "vitest";
import { splitDate, loadTemplates, getTemplatePath, isValidTemplateCode } from "./templateService";

describe("splitDate", () => {
  it("splits an ISO date into day / genitive month / year", () => {
    expect(splitDate("2026-06-28", "d", "m", "y")).toEqual({
      d: "28",
      m: "июня",
      y: "2026",
    });
  });

  it("pads single-digit days", () => {
    expect(splitDate("2026-01-05", "d", "m", "y")).toEqual({
      d: "05",
      m: "января",
      y: "2026",
    });
  });

  it("returns empty strings for an invalid date", () => {
    expect(splitDate("not-a-date", "d", "m", "y")).toEqual({ d: "", m: "", y: "" });
  });
});

describe("loadTemplates", () => {
  it("discovers all .docx templates and extracts bookmark-based fields", () => {
    const templates = loadTemplates();
    expect(templates.length).toBeGreaterThan(0);
    const aosr = templates.find((t) => t.code === "АОСР");
    expect(aosr).toBeDefined();
    expect(aosr!.fields.some((f) => f.name === "Наименование_объекта")).toBe(true);
  });
});

describe("isValidTemplateCode / getTemplatePath", () => {
  it("accepts a known template code", () => {
    expect(isValidTemplateCode("АОСР")).toBe(true);
    expect(() => getTemplatePath("АОСР")).not.toThrow();
  });

  it("rejects path traversal attempts", () => {
    expect(isValidTemplateCode("../../../etc/passwd")).toBe(false);
    expect(() => getTemplatePath("../output/whatever")).toThrow();
  });

  it("rejects unknown codes", () => {
    expect(isValidTemplateCode("НЕ_СУЩЕСТВУЕТ")).toBe(false);
    expect(() => getTemplatePath("НЕ_СУЩЕСТВУЕТ")).toThrow();
  });
});
