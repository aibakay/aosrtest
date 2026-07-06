/**
 * Excel export of a registry, replicating the layout of the original
 * generator's "Реестр ИД.xlsx" template (source/extracted/[Шаблоны]/Реестр
 * ИД.xlsx): Заказчик/Генподрядчик/Подрядчик header, a 6-column document
 * table (№ п/п, Наименование документа, № акта/чертежа, Организация,
 * Количество листов, Страница по списку), and Сдал/Принял sign-off blocks.
 *
 * "Количество листов" has no source of truth in our data model (the
 * original got it from Word's page count via COM automation, which we
 * don't have) — left blank for the user to fill in; "Страница по списку"
 * is a live formula over it, same as the source file, so it still
 * recalculates correctly once filled in. Excel 2016 compatible: no dynamic
 * arrays, ";" argument separator.
 */
import ExcelJS from "exceljs";
import type { Registry } from "../types";
import { actTitle, actNumber } from "./registryFormatting";

const FONT = { name: "Times New Roman", size: 11 };
const HEADER_FIRST_ROW = 9;
const COLNUM_ROW = 10;
const DATA_FIRST_ROW = 11;

export async function createRegistryExcel(registry: Registry): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const ws = workbook.addWorksheet("Реестр ИД");

  ws.columns = [
    { key: "a", width: 7 },
    { key: "b", width: 50.57 },
    { key: "c", width: 21.14 },
    { key: "d", width: 20.14 },
    { key: "e", width: 12 },
    { key: "f", width: 11.43 },
  ];
  const fields = registry.objectFields ?? {};

  ws.getCell("B3").value = `Заказчик: ${fields["реквизиты_заказчика"] ?? ""}`;
  ws.getCell("B4").value = `Генподрядчик: ${fields["реквизиты_генподрядчика"] ?? ""}`;
  ws.getCell("B5").value = `Подрядчик: ${fields["реквизиты_подрядчика"] ?? ""}`;
  ws.getCell("B6").value = `Реестр № исполнительной документации`;
  ws.getCell("B6").font = { ...FONT, bold: true };
  ws.getCell("A7").value = registry.name;
  ws.getCell("A7").font = { ...FONT, bold: true };

  const headers = [
    "№ п/п",
    "Наименование документа",
    "№ чертежа, акта, разрешения, журнала и др.",
    "Организация, составившая документ",
    "Количество листов",
    "Страница по списку",
  ];
  headers.forEach((text, i) => {
    const c = ws.getRow(HEADER_FIRST_ROW).getCell(i + 1);
    c.value = text;
    c.alignment = { wrapText: true, vertical: "middle" };
  });
  [1, 2, 3, 4, 5, 6].forEach((n, i) => {
    ws.getRow(COLNUM_ROW).getCell(i + 1).value = n;
  });

  const contractorOrg = fields["реквизиты_подрядчика"] ?? "";

  registry.items.forEach((act, idx) => {
    const r = ws.getRow(DATA_FIRST_ROW + idx);
    r.getCell(1).value = idx + 1;
    r.getCell(2).value = actTitle(act);
    r.getCell(3).value = actNumber(act);
    r.getCell(4).value = contractorOrg;
    // Column 5 ("Количество листов") intentionally left blank for manual entry.
    // NB: .xlsx stores formulas in the canonical English/comma form always —
    // Excel translates to the UI's locale (ЕСЛИ/СУММ, ";") purely for display,
    // regardless of the workbook's language. Writing localized names here
    // would show as #NAME? when opened.
    const eCol = `E${DATA_FIRST_ROW + idx}`;
    r.getCell(6).value = {
      formula: `IF(${eCol}>1,(SUM($E$${DATA_FIRST_ROW}:${eCol})-${eCol}+1)&"-"&SUM($E$${DATA_FIRST_ROW}:${eCol}),SUM($E$${DATA_FIRST_ROW}:${eCol}))`,
    };
  });

  const lastDataRow = DATA_FIRST_ROW + Math.max(registry.items.length, 1) - 1;

  // Border the document table (header + column-number row + data rows)
  for (let r = HEADER_FIRST_ROW; r <= lastDataRow; r++) {
    for (let c = 1; c <= 6; c++) {
      ws.getRow(r).getCell(c).border = {
        top: { style: "thin" },
        left: { style: "thin" },
        bottom: { style: "thin" },
        right: { style: "thin" },
      };
    }
  }

  let footerRow = lastDataRow + 3;
  ws.getCell(`A${footerRow}`).value = "Сдал:";
  footerRow += 2;
  ["должность", "подпись", "ФИО", "дата"].forEach((text, i) => {
    ws.getRow(footerRow).getCell(2 + i).value = text;
    ws.getRow(footerRow).getCell(2 + i).font = { ...FONT, size: 10 };
  });
  footerRow += 1;
  ws.getCell(`A${footerRow}`).value = "Принял:";
  footerRow += 2;
  ["должность", "подпись", "ФИО", "дата"].forEach((text, i) => {
    ws.getRow(footerRow).getCell(2 + i).value = text;
    ws.getRow(footerRow).getCell(2 + i).font = { ...FONT, size: 10 };
  });

  ws.eachRow((row) => {
    row.eachCell({ includeEmpty: false }, (cell) => {
      if (!cell.font) cell.font = FONT;
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
