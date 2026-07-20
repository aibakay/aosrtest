/**
 * Single-act import from an uploaded file (PDF or Excel) — parses the file
 * into form-field values for one chosen template, returned to the frontend
 * to prefill the act form (the user reviews before saving/generating).
 *
 * PDF strategy: template-driven anchor alignment. The .docx template is a
 * sequence of static text and bookmark slots; the same static text appears
 * verbatim in a PDF of a filled act. We walk the PDF text matching each
 * static run in template order — whatever sits between two matched runs is
 * the value of the bookmark slot in between. No per-template hardcoding, so
 * it works for all templates, including uploaded versions. Scanned PDFs
 * without a text layer are rejected with a clear error.
 *
 * Excel strategy: reuses the bulk-import header matching (first data row),
 * with a fallback for a vertical two-column layout (field | value).
 */
import PizZip from "pizzip";
import ExcelJS from "exceljs";
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import type { FieldDef, TemplateDef } from "../types";
import { DATE_SPLIT_RULES } from "../config/templates";
import { MONTHS_RU } from "./templateService";
import { parseImportWorkbook } from "./registryExcelImportService";

export interface ParsedFileFields {
  data: Record<string, string>;
  /** Visible form fields that received a value. */
  matchedFields: string[];
  /** Visible form fields the parser could not find a value for. */
  unmatchedFields: string[];
}

// ── Template skeleton (static text + bookmark slots, in document order) ──────

export type SkeletonToken = { static: string } | { field: string };

const INTERNAL_BOOKMARK = /^(_|RANGE!)/;

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");
}

/**
 * Normalizes text for alignment: fill-in underscores removed (blank lines in
 * templates), all whitespace collapsed to single spaces, and the "№" glyph
 * unified to "No" — PDF fonts frequently render "№" as the "No" ligature,
 * which would silently break every anchor containing it ("Акт № ...").
 * Applied identically to template statics and PDF text so indexOf-based
 * matching lines up.
 */
export function normalizeForMatch(s: string): string {
  return s.replace(/_+/g, "").replace(/№/g, "No").replace(/\s+/g, " ");
}

/**
 * Tokenizes word/document.xml into an ordered list of static text runs and
 * bookmark (field) slots. Text inside a bookmark range is placeholder content
 * of that slot, not static text, and is excluded. Paragraph/cell boundaries,
 * tabs and breaks become spaces — pdf text separates them the same way.
 */
export function buildTemplateSkeleton(documentXml: string): SkeletonToken[] {
  const tokenRe =
    /<w:bookmarkStart[^>]*\/>|<w:bookmarkEnd[^>]*\/>|<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<\/w:p>|<w:tab\/>|<w:br\/>/g;

  const tokens: SkeletonToken[] = [];
  let staticBuf = "";
  // Bookmark ids currently open that we treat as field slots.
  const openFields = new Map<string, string>(); // id → name

  const flushStatic = () => {
    if (staticBuf) {
      tokens.push({ static: staticBuf });
      staticBuf = "";
    }
  };

  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(documentXml)) !== null) {
    const tag = m[0];
    if (tag.startsWith("<w:bookmarkStart")) {
      const name = /w:name="([^"]*)"/.exec(tag)?.[1] ?? "";
      const id = /w:id="([^"]*)"/.exec(tag)?.[1] ?? "";
      if (!name || INTERNAL_BOOKMARK.test(name)) continue;
      // Nested bookmark inside an open slot: treat as part of the outer value.
      if (openFields.size > 0) continue;
      flushStatic();
      tokens.push({ field: name });
      openFields.set(id, name);
    } else if (tag.startsWith("<w:bookmarkEnd")) {
      const id = /w:id="([^"]*)"/.exec(tag)?.[1] ?? "";
      openFields.delete(id);
    } else if (tag.startsWith("<w:t")) {
      if (openFields.size > 0) continue; // placeholder text inside a slot
      staticBuf += decodeXmlEntities(m[1] ?? "");
    } else {
      // </w:p>, tab, br — a visual separator in both docx and pdf text
      if (openFields.size === 0) staticBuf += " ";
    }
  }
  flushStatic();

  // Normalize statics; drop ones that vanish entirely (pure whitespace/underscores).
  const result: SkeletonToken[] = [];
  for (const t of tokens) {
    if ("field" in t) {
      result.push(t);
      continue;
    }
    const norm = normalizeForMatch(t.static);
    if (norm.trim() === "") {
      // Separator only — keep a single space so adjacent statics don't fuse.
      const prev = result[result.length - 1];
      if (prev && "static" in prev && !prev.static.endsWith(" ")) prev.static += " ";
      continue;
    }
    const prev = result[result.length - 1];
    if (prev && "static" in prev) prev.static += norm;
    else result.push({ static: norm });
  }
  return result;
}

export function skeletonFromDocx(docxBuffer: Buffer): SkeletonToken[] {
  const zip = new PizZip(docxBuffer);
  const xml = zip.file("word/document.xml")?.asText();
  if (!xml) throw new Error("Неверный формат шаблона: не найден word/document.xml");
  return buildTemplateSkeleton(xml);
}

// ── Alignment: recover slot values from the text of a filled document ────────

/** How far ahead of the cursor a static run may match before we call it lost. */
const SEARCH_WINDOW = 2000;
/** Longest believable field value — guards against a mis-matched far anchor. */
const MAX_VALUE_LEN = 1200;

export function extractFieldsFromText(
  rawText: string,
  skeleton: SkeletonToken[]
): Record<string, string> {
  const text = normalizeForMatch(rawText);
  const values: Record<string, string> = {};

  let cursor = 0;
  let pendingFields: string[] = [];
  let pendingStart = -1;

  const closePending = (end: number) => {
    if (pendingFields.length === 0) return;
    const slice = text.slice(pendingStart, end).trim();
    if (slice && slice.length <= MAX_VALUE_LEN) {
      if (pendingFields.length === 1) {
        values[pendingFields[0]] = cleanValue(slice);
      } else {
        // Adjacent slots separated only by whitespace (e.g. "месяц год"):
        // splittable when the word count matches the slot count exactly —
        // anything else is ambiguous and safer to skip than to guess.
        const words = slice.split(" ").filter(Boolean);
        if (words.length === pendingFields.length) {
          pendingFields.forEach((f, i) => {
            values[f] = cleanValue(words[i]);
          });
        }
      }
    }
    pendingFields = [];
    pendingStart = -1;
  };

  for (const token of skeleton) {
    if ("field" in token) {
      if (pendingFields.length === 0) pendingStart = cursor;
      pendingFields.push(token.field);
      continue;
    }
    const needle = token.static.trim();
    if (!needle) continue;
    const idx = text.indexOf(needle, cursor);
    if (idx === -1 || idx - cursor > SEARCH_WINDOW) {
      // This static run didn't survive into the PDF (or matching drifted):
      // values pending before it can't be delimited reliably — drop them.
      pendingFields = [];
      pendingStart = -1;
      continue;
    }
    closePending(idx);
    cursor = idx + needle.length;
  }
  closePending(Math.min(text.length, cursor + MAX_VALUE_LEN));

  return values;
}

/**
 * Only trims — legitimate values end in periods, quotes, units etc., so any
 * aggressive punctuation stripping corrupts more than it fixes. Slot-specific
 * cleanup (день «28» → 28) happens in recombineDates/toFormFields instead.
 */
function cleanValue(s: string): string {
  return s.trim();
}

// ── Post-processing: dates, field filtering ──────────────────────────────────

function monthNumber(monthWord: string): number {
  const idx = MONTHS_RU.findIndex(
    (mth) => mth && mth.toLowerCase() === monthWord.trim().toLowerCase()
  );
  return idx; // -1 if not found
}

/**
 * Recombines extracted day/month-word/year bookmark triplets back into the
 * ISO value of their virtual *_picker form field (the reverse of splitDate).
 */
export function recombineDates(values: Record<string, string>): Record<string, string> {
  const result = { ...values };
  for (const rule of DATE_SPLIT_RULES) {
    const day = result[rule.day];
    const month = result[rule.month];
    const year = result[rule.year];
    delete result[rule.day];
    delete result[rule.month];
    delete result[rule.year];

    if (!day || !month || !year) continue;
    const d = parseInt(day.replace(/\D/g, ""), 10);
    const y = parseInt(year.replace(/\D/g, ""), 10);
    const mNum = monthNumber(month);
    if (!d || d > 31 || mNum < 1 || !y || y < 1900 || y > 2200) continue;
    result[rule.picker] = `${y}-${String(mNum).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  return result;
}

/** dd.mm.yyyy → ISO, for date-typed fields whose bookmark held a formatted date. */
function toIsoIfRuDate(value: string): string {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(value.trim());
  if (!m) return value;
  return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

/** Splits a one-line numbered attachments list back into newline-separated items. */
function splitNumberedList(value: string): string {
  if (!/\d+[.)]\s/.test(value)) return value;
  const parts = value
    .split(/\s*(?=\d+[.)]\s)/)
    .map((p) => p.replace(/^\d+[.)]\s*/, "").trim())
    .filter(Boolean);
  return parts.length > 1 ? parts.join("\n") : value;
}

/** Longest believable value per field type — anything above is a mis-aligned capture, not data. */
const TYPE_MAX_LEN: Record<string, number> = {
  date: 40,
  number: 40,
  text: 300,
  textarea: 1200,
  attachments: 1200,
};

/**
 * True when the extracted "value" is just the template's own placeholder —
 * unfilled bookmarks in these templates carry their field name (or label) as
 * placeholder text, which must not be imported as data.
 */
function isPlaceholderEcho(value: string, field: FieldDef): boolean {
  const squash = (s: string) => s.replace(/[\s_]+/g, "").toLowerCase();
  const v = squash(value);
  return v === squash(field.name) || v === squash(field.label);
}

/**
 * Keeps only values for visible form fields of the template, applies
 * type-aware cleanup (dates, attachment lists) and plausibility limits.
 */
export function toFormFields(
  extracted: Record<string, string>,
  template: TemplateDef
): ParsedFileFields {
  const withDates = recombineDates(extracted);
  const byName = new Map<string, FieldDef>(template.fields.map((f) => [f.name, f]));

  const data: Record<string, string> = {};
  for (const [name, raw] of Object.entries(withDates)) {
    const field = byName.get(name);
    if (!field) continue;
    let value = raw.trim();
    if (!value) continue;
    if (isPlaceholderEcho(value, field)) continue;
    if (value.length > (TYPE_MAX_LEN[field.type ?? "text"] ?? 300)) continue;
    if (field.type === "date") value = toIsoIfRuDate(value);
    if (field.type === "attachments") value = splitNumberedList(value);
    data[name] = value;
  }

  const matchedFields = Object.keys(data);
  const unmatchedFields = template.fields.map((f) => f.name).filter((n) => !(n in data));
  return { data, matchedFields, unmatchedFields };
}

// ── PDF entry point ───────────────────────────────────────────────────────────

export async function parsePdfToFields(
  pdfBuffer: Buffer,
  template: TemplateDef,
  templateDocx: Buffer
): Promise<ParsedFileFields> {
  let text: string;
  try {
    const parsed = await pdfParse(pdfBuffer);
    text = parsed.text ?? "";
  } catch (err) {
    throw new Error(`Не удалось прочитать PDF: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (text.replace(/\s+/g, "").length < 20) {
    throw new Error(
      "В PDF нет текстового слоя (похоже на скан). Распознавание сканов не поддерживается — используйте PDF, сохранённый из Word или сгенерированный этим приложением."
    );
  }
  const skeleton = skeletonFromDocx(templateDocx);
  const extracted = extractFieldsFromText(text, skeleton);
  return toFormFields(extracted, template);
}

// ── Excel entry point (single act) ───────────────────────────────────────────

/**
 * Vertical fallback layout: column A = field name or label, column B = value.
 * Used when the horizontal header layout of the bulk import doesn't match.
 */
async function parseVerticalWorkbook(
  buffer: Buffer,
  fields: FieldDef[]
): Promise<Record<string, string> | null> {
  const workbook = new ExcelJS.Workbook();
  await (workbook.xlsx.load as (data: unknown) => Promise<unknown>)(buffer);
  const ws = workbook.worksheets[0];
  if (!ws) return null;

  const byNameOrLabel = new Map<string, string>();
  for (const f of fields) {
    byNameOrLabel.set(f.name.toLowerCase(), f.name);
    byNameOrLabel.set(f.label.toLowerCase(), f.name);
  }

  const data: Record<string, string> = {};
  for (let r = 1; r <= ws.rowCount; r++) {
    const key = String(ws.getRow(r).getCell(1).value ?? "").trim();
    if (!key) continue;
    const fieldName = byNameOrLabel.get(key.toLowerCase());
    if (!fieldName) continue;
    const cell = ws.getRow(r).getCell(2).value;
    const value =
      cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell ?? "").trim();
    if (value) data[fieldName] = value;
  }
  return Object.keys(data).length > 0 ? data : null;
}

export async function parseXlsxToFields(
  buffer: Buffer,
  template: TemplateDef
): Promise<ParsedFileFields> {
  let horizontal: Record<string, string> | null = null;
  try {
    const { rows } = await parseImportWorkbook(buffer, template.fields);
    if (rows.length > 0) horizontal = rows[0].data;
  } catch {
    // headers didn't match — the vertical layout below may still apply
  }
  const vertical = await parseVerticalWorkbook(buffer, template.fields).catch(() => null);

  // A vertical sheet can be mistaken for horizontal when its first field name
  // lands in cell A1 (one "header" column matches) — prefer whichever layout
  // actually recognized more fields.
  const hCount = horizontal ? Object.keys(horizontal).length : 0;
  const vCount = vertical ? Object.keys(vertical).length : 0;
  const extracted = vCount > hCount ? vertical : horizontal ?? vertical;

  if (!extracted) {
    throw new Error(
      "Не удалось сопоставить содержимое Excel с полями этого типа акта. Поддерживаются два формата: строка заголовков (названия полей) + строка значений, либо два столбца «поле | значение»."
    );
  }
  return toFormFields(extracted, template);
}
