import { describe, it, expect } from "vitest";
import PizZip from "pizzip";
import { generateDocument } from "./generatorService";

/** Text actually rendered inside a bookmark range of a generated document. */
function bookmarkText(xml: string, name: string): string {
  const nameIdx = xml.indexOf(`w:name="${name}"`);
  if (nameIdx === -1) throw new Error(`bookmark ${name} not found`);
  const startIdx = xml.lastIndexOf("<w:bookmarkStart", nameIdx);
  const id = /w:id="(\d+)"/.exec(xml.slice(startIdx, nameIdx))?.[1];
  const endIdx = xml.indexOf(`<w:bookmarkEnd w:id="${id}"/>`, startIdx);
  const segment = xml.slice(startIdx, endIdx);
  return [...segment.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map((m) => m[1]).join("");
}

describe("generateDocument (integration)", () => {
  it("fills bookmarks including the split act-date fields", async () => {
    const { buffer, fileName, skippedFields } = await generateDocument({
      templateCode: "АОСР",
      data: {
        Наименование_объекта: "Тестовый объект №1",
        реквизиты_заказчика: "ООО Заказчик",
        Номер_акта: "42",
        Дата_акта_picker: "2026-06-28",
        Наименование_работ: "Устройство фундамента",
      },
    });

    expect(fileName).toMatch(/^АОСР_\d+\.docx$/);
    expect(skippedFields).toBeUndefined();

    const zip = new PizZip(buffer);
    const xml = zip.file("word/document.xml")!.asText();
    expect(xml).toContain("Тестовый объект №1");
    expect(xml).toContain("ООО Заказчик");
    expect(xml).toContain(">42<");
    expect(xml).toContain("Устройство фундамента");
    // Дата_акта_picker must be split server-side into день/месяц(word)/год bookmarks.
    expect(xml).toContain(">28<");
    expect(xml).toContain("июня");
    expect(xml).toContain("2026");
  });

  it("does not report additive order-directive keys with no matching bookmark as skipped", async () => {
    // АОСР has no dedicated Приказ_* bookmarks (documented in TEMPLATES.md) —
    // this must stay silent, not show up in skippedFields.
    const { skippedFields } = await generateDocument({
      templateCode: "АОСР",
      data: { Наименование_объекта: "Объект" },
      orderDirectives: [
        {
          role: "заказчик",
          directive: {
            id: "d1",
            type: "order",
            number: "1",
            date: "2026-01-01",
            title: "",
            responsiblePersonName: "Иванов",
            responsiblePersonPosition: "Прораб",
            role: "заказчик",
            validFrom: "2026-01-01",
            validTo: null,
            organization: "",
            basisText: "",
            comment: "",
            isActive: true,
          },
        },
      ],
    });
    expect(skippedFields).toBeUndefined();
  });

  /**
   * Regression: these bookmarks are stored split across several runs in the
   * real АОСР.docx, and only the first run used to be written — the finished
   * document said "Главный инженер_Г" and "1. Паспорт №1риложения".
   * toContain() cannot catch that, so assert the exact rendered text.
   */
  it("leaves no placeholder fragments in bookmarks split across runs", async () => {
    const { buffer, skippedFields } = await generateDocument({
      templateCode: "АОСР",
      data: {
        Наименование_объекта: "Объект",
        Должность_Г: "Главный инженер",
        приложения: "Паспорт №1",
      },
    });
    const xml = new PizZip(buffer).file("word/document.xml")!.asText();
    expect(bookmarkText(xml, "Должность_Г")).toBe("Главный инженер");
    expect(bookmarkText(xml, "приложения")).toBe("1. Паспорт №1");
    expect(skippedFields).toBeUndefined();
  });

  it("throws for an unknown template code instead of reading an arbitrary file", async () => {
    await expect(
      generateDocument({ templateCode: "../output/whatever", data: {} })
    ).rejects.toThrow();
  });

  it("numbers attachments (≤5) instead of building a separate registry", async () => {
    const { buffer, registryBuffer } = await generateDocument({
      templateCode: "АОСР",
      data: {
        Наименование_объекта: "Объект",
        приложения: "Первое приложение\nВторое приложение",
      },
    });
    expect(registryBuffer).toBeUndefined();
    const zip = new PizZip(buffer);
    const xml = zip.file("word/document.xml")!.asText();
    expect(xml).toContain("1. Первое приложение");
    expect(xml).toContain("2. Второе приложение");
  });

  it("builds a separate quality-documents registry when attachments exceed 5", async () => {
    const items = Array.from({ length: 7 }, (_, i) => `Документ №${i + 1}`);
    const { registryBuffer, registryFileName } = await generateDocument({
      templateCode: "АОСР",
      data: {
        Наименование_объекта: "Объект",
        Номер_акта: "10",
        приложения: items.join("\n"),
      },
    });
    expect(registryBuffer).toBeDefined();
    expect(registryFileName).toMatch(/^Реестр_документов_/);

    const zip = new PizZip(registryBuffer!);
    const xml = zip.file("word/document.xml")!.asText();
    for (const item of items) {
      expect(xml).toContain(item);
    }
  });

  it("dates the attached quality registry the way the act itself is dated", async () => {
    // The registry travels with the act, so a raw "2026-06-28" next to the
    // act's own "28 июня 2026" reads as two different dates.
    const { registryBuffer } = await generateDocument({
      templateCode: "АОСР",
      data: {
        Наименование_объекта: "Объект",
        Номер_акта: "77",
        Дата_акта_picker: "2026-06-28",
        приложения: Array.from({ length: 7 }, (_, i) => `Документ №${i + 1}`).join("\n"),
      },
    });
    const xml = new PizZip(registryBuffer!).file("word/document.xml")!.asText();
    expect(xml).toContain("к Акту № 77 от 28 июня 2026");
    expect(xml).not.toContain("2026-06-28");
  });
});
