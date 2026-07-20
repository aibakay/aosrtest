import { describe, it, expect } from "vitest";
import PizZip from "pizzip";
import ExcelJS from "exceljs";
import {
  buildTemplateSkeleton,
  extractFieldsFromText,
  recombineDates,
  toFormFields,
  skeletonFromDocx,
  parseXlsxToFields,
} from "./fileImportService";
import { generateDocument } from "./generatorService";
import { loadTemplates, getTemplateBuffer } from "./templateService";
import type { TemplateDef } from "../types";

// ── helpers ──────────────────────────────────────────────────────────────────

/** Simulates a PDF text layer from a docx: all visible text, paragraphs as line breaks. */
function docxToText(docxBuffer: Buffer): string {
  const xml = new PizZip(docxBuffer).file("word/document.xml")!.asText();
  const re = /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<\/w:p>|<w:tab\/>|<w:br\/>/g;
  let out = "";
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    out += m[1] !== undefined ? m[1] : "\n";
  }
  return out
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

const syntheticXml = `<w:document><w:body>
<w:p><w:r><w:t xml:space="preserve">Объект: </w:t></w:r><w:bookmarkStart w:id="1" w:name="Наименование_объекта"/><w:r><w:t>____</w:t></w:r><w:bookmarkEnd w:id="1"/><w:r><w:t xml:space="preserve"> в городе </w:t></w:r><w:bookmarkStart w:id="2" w:name="город"/><w:r><w:t>__</w:t></w:r><w:bookmarkEnd w:id="2"/></w:p>
<w:p><w:r><w:t xml:space="preserve">Акт № </w:t></w:r><w:bookmarkStart w:id="3" w:name="Номер_акта"/><w:r><w:t>_</w:t></w:r><w:bookmarkEnd w:id="3"/><w:r><w:t xml:space="preserve"> составлен «</w:t></w:r><w:bookmarkStart w:id="4" w:name="день_а"/><w:r><w:t>__</w:t></w:r><w:bookmarkEnd w:id="4"/><w:r><w:t xml:space="preserve">» </w:t></w:r><w:bookmarkStart w:id="5" w:name="месяц_а"/><w:r><w:t>_____</w:t></w:r><w:bookmarkEnd w:id="5"/><w:r><w:t xml:space="preserve"> </w:t></w:r><w:bookmarkStart w:id="6" w:name="год_а"/><w:r><w:t>____</w:t></w:r><w:bookmarkEnd w:id="6"/><w:r><w:t xml:space="preserve"> г.</w:t></w:r></w:p>
</w:body></w:document>`;

// ── skeleton ─────────────────────────────────────────────────────────────────

describe("buildTemplateSkeleton", () => {
  it("splits document.xml into static runs and bookmark slots in order", () => {
    const skeleton = buildTemplateSkeleton(syntheticXml);
    const fields = skeleton.filter((t) => "field" in t).map((t) => ("field" in t ? t.field : ""));
    expect(fields).toEqual(["Наименование_объекта", "город", "Номер_акта", "день_а", "месяц_а", "год_а"]);

    const statics = skeleton.filter((t) => "static" in t).map((t) => ("static" in t ? t.static : ""));
    expect(statics[0]).toContain("Объект:");
    // Placeholder underscores inside bookmark ranges must not leak into statics.
    expect(statics.join("")).not.toContain("_");
  });

  it("ignores internal bookmarks (_GoBack, RANGE!)", () => {
    const xml = `<w:p><w:bookmarkStart w:id="9" w:name="_GoBack"/><w:bookmarkEnd w:id="9"/><w:r><w:t>текст</w:t></w:r></w:p>`;
    const skeleton = buildTemplateSkeleton(xml);
    expect(skeleton.some((t) => "field" in t)).toBe(false);
  });
});

// ── alignment ────────────────────────────────────────────────────────────────

describe("extractFieldsFromText", () => {
  const skeleton = buildTemplateSkeleton(syntheticXml);

  it("recovers slot values from filled-document text", () => {
    const text =
      "Объект: Жилой дом по ул. Ленина, 5 в городе Москва\nАкт № 42-К составлен «28» июня 2026 г.";
    const values = extractFieldsFromText(text, skeleton);
    expect(values["Наименование_объекта"]).toBe("Жилой дом по ул. Ленина, 5");
    expect(values["город"]).toBe("Москва");
    expect(values["Номер_акта"]).toBe("42-К");
    expect(values["день_а"]).toBe("28");
    expect(values["месяц_а"]).toBe("июня");
    expect(values["год_а"]).toBe("2026");
  });

  it("skips fields whose surrounding static text is missing instead of guessing", () => {
    const text = "Совершенно другой документ без знакомых фраз.";
    const values = extractFieldsFromText(text, skeleton);
    expect(Object.keys(values)).toHaveLength(0);
  });
});

// ── dates ────────────────────────────────────────────────────────────────────

describe("recombineDates", () => {
  it("rebuilds the ISO picker value from день/месяц-словом/год", () => {
    const result = recombineDates({ день_а: "«28»", месяц_а: "июня", год_а: "2026 г." });
    expect(result["Дата_акта_picker"]).toBe("2026-06-28");
    expect(result["день_а"]).toBeUndefined();
  });

  it("drops incomplete or implausible triplets silently", () => {
    expect(recombineDates({ день_а: "28", месяц_а: "июня" })["Дата_акта_picker"]).toBeUndefined();
    expect(
      recombineDates({ день_о: "99", месяц_о: "июня", год_о: "2026" })["Дата_оконч_picker"]
    ).toBeUndefined();
  });
});

// ── real-template round trip (generate → text → extract) ────────────────────

describe("PDF import round trip on the real АОСР template", () => {
  it("recovers the values that were filled into the generated document", async () => {
    const data = {
      Наименование_объекта: "Жилой комплекс «Северный», корпус 3",
      реквизиты_заказчика: "ООО «Заказчик», ИНН 7700000000",
      Номер_акта: "42",
      Дата_акта_picker: "2026-06-28",
      Наименование_работ: "Устройство монолитного фундамента",
    };
    const { buffer } = await generateDocument({ templateCode: "АОСР", data });

    const text = docxToText(buffer);
    const skeleton = skeletonFromDocx(getTemplateBuffer("АОСР"));
    const template = loadTemplates().find((t) => t.code === "АОСР")!;
    const { data: recovered } = toFormFields(extractFieldsFromText(text, skeleton), template);

    expect(recovered["Наименование_объекта"]).toContain("Северный");
    expect(recovered["Номер_акта"]).toBe("42");
    expect(recovered["Дата_акта_picker"]).toBe("2026-06-28");
    expect(recovered["Наименование_работ"]).toContain("монолитного фундамента");
  });
});

// ── plausibility guards ──────────────────────────────────────────────────────

describe("toFormFields guards", () => {
  it("drops placeholder echoes (unfilled bookmarks carrying their own name/label)", () => {
    const template = loadTemplates().find((t) => t.code === "АОСР")!;
    const { data } = toFormFields(
      { Должность_ТНЗ: "ДолжностьТНЗ", приложения: "Приложения", ФИО_Г: "Иванов И.И." },
      template
    );
    expect(data["Должность_ТНЗ"]).toBeUndefined();
    expect(data["приложения"]).toBeUndefined();
    expect(data["ФИО_Г"]).toBe("Иванов И.И.");
  });

  it("drops values implausibly long for the field type", () => {
    const template = loadTemplates().find((t) => t.code === "АОСР")!;
    const { data } = toFormFields({ Номер_акта: "х".repeat(400) }, template);
    expect(data["Номер_акта"]).toBeUndefined();
  });
});

describe("normalizeForMatch", () => {
  it("unifies № with the PDF 'No' ligature so anchors keep matching", () => {
    const skeleton = buildTemplateSkeleton(
      `<w:p><w:r><w:t xml:space="preserve">Акт № </w:t></w:r><w:bookmarkStart w:id="1" w:name="Номер_акта"/><w:r><w:t>_</w:t></w:r><w:bookmarkEnd w:id="1"/><w:r><w:t xml:space="preserve"> от</w:t></w:r></w:p>`
    );
    const values = extractFieldsFromText("Акт No 42-К от", skeleton);
    expect(values["Номер_акта"]).toBe("42-К");
  });
});

// ── Excel single-act parsing ─────────────────────────────────────────────────

function aospTemplate(): TemplateDef {
  return loadTemplates().find((t) => t.code === "АОСР")!;
}

async function workbookBuffer(rows: Array<Array<string | Date>>): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Лист1");
  for (const row of rows) ws.addRow(row);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe("parseXlsxToFields", () => {
  it("reads the horizontal layout (header row + one value row)", async () => {
    const buffer = await workbookBuffer([
      ["Номер акта", "Наименование объекта", "Дата акта"],
      ["7", "Котельная", new Date(Date.UTC(2026, 5, 28))],
    ]);
    const { data } = await parseXlsxToFields(buffer, aospTemplate());
    expect(data["Номер_акта"]).toBe("7");
    expect(data["Наименование_объекта"]).toBe("Котельная");
    expect(data["Дата_акта_picker"]).toBe("2026-06-28");
  });

  it("reads the vertical layout (field | value), even when A1 looks like a header", async () => {
    const buffer = await workbookBuffer([
      ["Номер акта", "7"],
      ["Наименование объекта", "Котельная"],
      ["Наименование работ", "Монтаж"],
    ]);
    const { data } = await parseXlsxToFields(buffer, aospTemplate());
    expect(data["Номер_акта"]).toBe("7");
    expect(data["Наименование_объекта"]).toBe("Котельная");
    expect(data["Наименование_работ"]).toBe("Монтаж");
  });

  it("rejects a workbook with nothing recognizable", async () => {
    const buffer = await workbookBuffer([
      ["Совсем", "не те"],
      ["заголовки", "и данные"],
    ]);
    await expect(parseXlsxToFields(buffer, aospTemplate())).rejects.toThrow(/сопоставить/);
  });
});
