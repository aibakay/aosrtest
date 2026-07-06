/**
 * Bulk-import acts into a registry from an uploaded .xlsx: one worksheet,
 * header row = field names or labels for a single chosen templateCode, every
 * row after that = one act. Column order doesn't matter and unknown columns
 * are ignored — only headers that match a field are read.
 *
 * Pairs with `buildImportTemplate()`, which produces a starter workbook with
 * the correct header row for a given template so users don't have to guess
 * column names by hand.
 */
import ExcelJS from "exceljs";
import type { FieldDef, ValidationError } from "../types";

export interface ImportedRow {
  row: number; // 1-based, matching the spreadsheet's row numbers (header is row 1)
  data: Record<string, string>;
}

export interface ImportParseResult {
  rows: ImportedRow[];
  /** Header cells present in the file that didn't match any field on the template — surfaced as a warning, not an error. */
  unmatchedHeaders: string[];
}

function cellToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    // Bookmarks that expect ISO dates (the *_picker fields) — match what
    // <input type="date"> sends from the frontend.
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === "object" && "text" in value) return String((value as { text: unknown }).text ?? "");
  if (typeof value === "object" && "result" in value) return String((value as { result: unknown }).result ?? "");
  return String(value);
}

/** Maps each header cell to a field name (matches by exact field name or label, case-insensitive). */
function matchHeaders(headerRow: ExcelJS.Row, fields: FieldDef[]): { colToField: Map<number, string>; unmatched: string[] } {
  const byNameOrLabel = new Map<string, string>();
  for (const f of fields) {
    byNameOrLabel.set(f.name.toLowerCase(), f.name);
    byNameOrLabel.set(f.label.toLowerCase(), f.name);
  }

  const colToField = new Map<number, string>();
  const unmatched: string[] = [];
  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const header = cellToString(cell.value).trim();
    if (!header) return;
    const fieldName = byNameOrLabel.get(header.toLowerCase());
    if (fieldName) {
      colToField.set(colNumber, fieldName);
    } else {
      unmatched.push(header);
    }
  });

  return { colToField, unmatched };
}

export async function parseImportWorkbook(buffer: Buffer, fields: FieldDef[]): Promise<ImportParseResult> {
  const workbook = new ExcelJS.Workbook();
  // exceljs's declared Buffer type predates @types/node's generic Buffer<T> —
  // structurally identical at runtime, just a type-level mismatch.
  await (workbook.xlsx.load as (data: unknown) => Promise<unknown>)(buffer);
  const ws = workbook.worksheets[0];
  if (!ws) throw new Error("В файле нет ни одного листа");

  const headerRow = ws.getRow(1);
  const { colToField, unmatched } = matchHeaders(headerRow, fields);
  if (colToField.size === 0) {
    throw new Error(
      "Ни один заголовок столбца не совпал с полями этого типа акта — скачайте шаблон импорта и используйте его заголовки"
    );
  }

  const rows: ImportedRow[] = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    if (row.cellCount === 0) continue;

    const data: Record<string, string> = {};
    let hasAnyValue = false;
    for (const [col, fieldName] of colToField) {
      const value = cellToString(row.getCell(col).value).trim();
      if (value) hasAnyValue = true;
      data[fieldName] = value;
    }
    if (!hasAnyValue) continue; // skip fully blank rows (trailing empty rows are common in exported sheets)

    rows.push({ row: r, data });
  }

  return { rows, unmatchedHeaders: unmatched };
}

/** A starter .xlsx with one header row (field labels) for the given template — download, fill in, re-upload. */
export async function buildImportTemplate(fields: FieldDef[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const ws = workbook.addWorksheet("Импорт");
  ws.addRow(fields.map((f) => f.label));
  ws.getRow(1).font = { bold: true };
  ws.columns = fields.map(() => ({ width: 28 }));
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export interface ImportSummary {
  added: number;
  skipped: Array<{ row: number; errors: ValidationError[] }>;
  unmatchedHeaders: string[];
}
