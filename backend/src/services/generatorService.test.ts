import { describe, it, expect } from "vitest";
import PizZip from "pizzip";
import { generateDocument } from "./generatorService";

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
});
