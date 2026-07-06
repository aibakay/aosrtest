import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import { parseImportWorkbook, buildImportTemplate } from "./registryExcelImportService";
import type { FieldDef } from "../types";

const fields: FieldDef[] = [
  { name: "Наименование_объекта", label: "Наименование объекта", type: "text", required: true, group: "Объект" },
  { name: "Номер_акта", label: "Номер акта", type: "text", required: true, group: "Акт" },
  { name: "Название_работ", label: "Название работ", type: "text", required: false, group: "Содержание" },
];

async function buildWorkbook(headers: string[], rows: (string | number | null)[][]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const ws = workbook.addWorksheet("Импорт");
  ws.addRow(headers);
  for (const row of rows) ws.addRow(row);
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

describe("parseImportWorkbook", () => {
  it("matches columns by field label and reads each row's data", async () => {
    const buffer = await buildWorkbook(
      ["Наименование объекта", "Номер акта", "Название работ"],
      [
        ["Жилой дом", "1", "Устройство фундамента"],
        ["Жилой дом", "2", "Устройство стен"],
      ]
    );

    const { rows, unmatchedHeaders } = await parseImportWorkbook(buffer, fields);

    expect(unmatchedHeaders).toEqual([]);
    expect(rows).toHaveLength(2);
    expect(rows[0].data).toEqual({
      Наименование_объекта: "Жилой дом",
      Номер_акта: "1",
      Название_работ: "Устройство фундамента",
    });
    expect(rows[1].row).toBe(3); // header is row 1, so first data row is 2, second is 3
  });

  it("also matches columns by raw field name, not just label", async () => {
    const buffer = await buildWorkbook(["Номер_акта"], [["5"]]);
    const { rows } = await parseImportWorkbook(buffer, fields);
    expect(rows[0].data.Номер_акта).toBe("5");
  });

  it("reports headers that don't match any field, without failing the import", async () => {
    const buffer = await buildWorkbook(
      ["Номер акта", "Совершенно неизвестная колонка"],
      [["1", "что угодно"]]
    );
    const { unmatchedHeaders } = await parseImportWorkbook(buffer, fields);
    expect(unmatchedHeaders).toEqual(["Совершенно неизвестная колонка"]);
  });

  it("skips fully blank trailing rows", async () => {
    const buffer = await buildWorkbook(
      ["Номер акта"],
      [["1"], [null], ["  "]]
    );
    const { rows } = await parseImportWorkbook(buffer, fields);
    expect(rows).toHaveLength(1);
  });

  it("throws when no header matches anything on the template", async () => {
    const buffer = await buildWorkbook(["Совсем не то"], [["x"]]);
    await expect(parseImportWorkbook(buffer, fields)).rejects.toThrow();
  });
});

describe("buildImportTemplate", () => {
  it("produces a workbook whose header row is the field labels", async () => {
    const buffer = await buildImportTemplate(fields);
    const workbook = new ExcelJS.Workbook();
    await (workbook.xlsx.load as (data: unknown) => Promise<unknown>)(buffer);
    const headerRow = workbook.worksheets[0].getRow(1);
    const values = fields.map((_, i) => headerRow.getCell(i + 1).value);
    expect(values).toEqual(fields.map((f) => f.label));
  });
});
