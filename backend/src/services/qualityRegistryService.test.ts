import { describe, it, expect } from "vitest";
import { parseAttachments, attachmentBookmarkKey, generateQualityRegistry } from "./qualityRegistryService";
import PizZip from "pizzip";

describe("parseAttachments", () => {
  it("splits newline-separated items and strips leading numbers", () => {
    const items = parseAttachments({ приложения: "1. Первый\n2) Второй\nТретий" });
    expect(items).toEqual(["Первый", "Второй", "Третий"]);
  });

  it("filters blank lines", () => {
    const items = parseAttachments({ Приложения: "Первый\n\n\nВторой" });
    expect(items).toEqual(["Первый", "Второй"]);
  });

  it("returns an empty array when no attachment field is present", () => {
    expect(parseAttachments({ другое_поле: "x" })).toEqual([]);
  });

  it("checks bookmark keys in priority order", () => {
    expect(attachmentBookmarkKey({ Приложения_АООК: "x" })).toBe("Приложения_АООК");
    expect(attachmentBookmarkKey({ приложения: "x", Приложения: "y" })).toBe("приложения");
    expect(attachmentBookmarkKey({})).toBeNull();
  });
});

describe("generateQualityRegistry", () => {
  it("produces a valid docx with the item count reflected in the table", () => {
    const buffer = generateQualityRegistry({
      actNumber: "42",
      actDate: "28 июня 2026",
      objectName: "Тестовый объект",
      items: ["Сертификат №1", "Паспорт №2"],
    });
    const zip = new PizZip(buffer);
    const xml = zip.file("word/document.xml")!.asText();
    expect(xml).toContain("Сертификат №1");
    expect(xml).toContain("Паспорт №2");
    expect(xml).toContain("Тестовый объект");
    expect(xml).toContain("к Акту № 42");
  });
});
