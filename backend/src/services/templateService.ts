import fs from "fs";
import path from "path";
import PizZip from "pizzip";
import { TemplateDef, FieldDef, FieldType } from "../types";
import { FIELD_META, TEMPLATE_TITLES, DATE_SPLIT_RULES } from "../config/templates";
import { templateVersionRepository } from "../repositories/templateVersionRepository";

const TEMPLATES_DIR = path.join(__dirname, "../../templates");

// Russian month genitive forms
export const MONTHS_RU = [
  "", "января","февраля","марта","апреля","мая","июня",
  "июля","августа","сентября","октября","ноября","декабря",
];

export function splitDate(isoDate: string, day: string, month: string, year: string): Record<string, string> {
  const d = new Date(isoDate);
  if (isNaN(d.getTime())) return { [day]: "", [month]: "", [year]: "" };
  // Date-only ISO strings ("YYYY-MM-DD") parse as UTC midnight per spec — read
  // them back with UTC getters too, so the calendar date doesn't shift by a
  // day on a server running in a negative-UTC-offset timezone.
  return {
    [day]:   String(d.getUTCDate()).padStart(2, "0"),
    [month]: MONTHS_RU[d.getUTCMonth() + 1],
    [year]:  String(d.getUTCFullYear()),
  };
}

// Extract all non-internal bookmark names from a docx buffer
export function extractBookmarks(docxBuffer: Buffer): string[] {
  const zip = new PizZip(docxBuffer);
  const xml = zip.file("word/document.xml")?.asText() ?? "";
  const re = /w:bookmarkStart[^>]*w:name="([^"]+)"/g;
  const names: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    const name = m[1];
    if (!name.startsWith("_") && !name.startsWith("RANGE!")) {
      names.push(name);
    }
  }
  return [...new Set(names)];
}

// Determine whether a set of bookmarks needs date picker fields
function needsDatePicker(bookmarks: Set<string>, day: string): boolean {
  return bookmarks.has(day);
}

function buildFields(bookmarks: string[]): FieldDef[] {
  const bmSet = new Set(bookmarks);
  const fields: FieldDef[] = [];
  const seen = new Set<string>();

  // Inject date pickers before the day/month/year bookmark triplets
  for (const rule of DATE_SPLIT_RULES) {
    if (needsDatePicker(bmSet, rule.day)) {
      const meta = FIELD_META[rule.picker] ?? {
        label: rule.picker, type: "date" as FieldType, required: false, group: "Акт",
      };
      if (!seen.has(rule.picker)) {
        seen.add(rule.picker);
        fields.push({
          name: rule.picker,
          label: meta.label,
          type: "date",
          required: meta.required ?? false,
          group: meta.group ?? "Акт",
        });
      }
    }
  }

  // All remaining bookmarks (skip hidden day/month/year bookmarks — they come from pickers)
  const hiddenBookmarks = new Set(
    DATE_SPLIT_RULES.flatMap(r => [r.day, r.month, r.year])
  );

  for (const bm of bookmarks) {
    if (hiddenBookmarks.has(bm)) continue;
    if (seen.has(bm)) continue;
    seen.add(bm);

    const meta = FIELD_META[bm];
    fields.push({
      name: bm,
      label: meta?.label ?? bm,
      type: (meta?.type as FieldType) ?? "text",
      required: meta?.required ?? false,
      group: meta?.group ?? "Прочее",
    });
  }

  // Filter out _hidden group fields (internal only)
  return fields.filter(f => f.group !== "_hidden");
}

let _cache: TemplateDef[] | null = null;

/** Called after a new template version is uploaded so the next request rebuilds fields from it. */
export function invalidateTemplateCache(): void {
  _cache = null;
}

export function loadTemplates(): TemplateDef[] {
  if (_cache) return _cache;

  const files = fs.readdirSync(TEMPLATES_DIR).filter(f => f.endsWith(".docx"));
  const templates: TemplateDef[] = files.map(file => {
    const code = path.basename(file, ".docx");
    // An uploaded replacement version, if any, defines the current bookmark
    // set (and therefore the form fields) for this code — the bundled file
    // stays on disk untouched as the original/fallback.
    const latestVersion = templateVersionRepository.getLatestByCode(code);
    const bookmarks = latestVersion
      ? latestVersion.bookmarks
      : extractBookmarks(fs.readFileSync(path.join(TEMPLATES_DIR, file)));
    const fields = buildFields(bookmarks);
    const meta = TEMPLATE_TITLES[code] ?? { title: code, description: "" };
    return { code, title: meta.title, description: meta.description, fields };
  });

  // Sort by the display order already encoded in TEMPLATE_TITLES' key order
  // (single source of truth — avoids maintaining a second duplicate list),
  // then alphabetically for any template not listed there.
  const ORDER = Object.keys(TEMPLATE_TITLES);
  templates.sort((a, b) => {
    const ia = ORDER.indexOf(a.code);
    const ib = ORDER.indexOf(b.code);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.code.localeCompare(b.code, "ru");
  });

  _cache = templates;
  return templates;
}

export function isValidTemplateCode(code: string): boolean {
  return loadTemplates().some((t) => t.code === code);
}

export function getTemplatePath(code: string): string {
  if (!isValidTemplateCode(code)) throw new Error(`Шаблон не найден: ${code}`);
  const p = path.join(TEMPLATES_DIR, `${code}.docx`);
  if (!fs.existsSync(p)) throw new Error(`Шаблон не найден: ${code}`);
  return p;
}

/** The .docx bytes to actually generate from: the latest uploaded version if one exists, else the bundled original. */
export function getTemplateBuffer(code: string): Buffer {
  const latestVersion = templateVersionRepository.getLatestByCode(code);
  if (latestVersion) return latestVersion.docx;
  return fs.readFileSync(getTemplatePath(code));
}
