/**
 * Fills Word bookmarks in a docx XML string by replacing the text content
 * inside each bookmarkStart/bookmarkEnd pair.
 *
 * Strategy: for each bookmark, write the value into the FIRST <w:t> run
 * between bookmarkStart and bookmarkEnd and blank every FOLLOWING <w:t> in
 * that same range. Runs keep their formatting (w:rPr) — only text changes.
 *
 * Blanking the trailing runs is not optional: Word routinely splits a
 * placeholder across several runs (spellcheck marks, rsid boundaries, a
 * stray format change while editing), so "Должность_Г" is stored as
 * <w:t>Должность</w:t><w:t>_</w:t><w:t>Г</w:t>. Writing only the first run
 * left the rest of the placeholder in the finished document — the value came
 * out as "Главный инженер_Г" and "1. Паспорт №1риложения" — and the bookmark
 * was still reported as successfully filled, so nobody was warned. 12 of the
 * 15 bundled templates have at least one such split bookmark.
 */
import { escapeXml } from "../utils/xml";

export interface FillResult {
  xml: string;
  /** Bookmark names that existed in the document and were successfully filled. */
  filled: string[];
  /**
   * Bookmark names that DO exist in the document but couldn't be filled
   * (malformed bookmarkStart/End pair, or no <w:t> run inside the range —
   * e.g. a collapsed bookmark). This is the real "silent data loss" case.
   *
   * Deliberately excludes data keys with no matching bookmark at all — that's
   * expected and harmless by design (e.g. additive Приказ_* keys that only
   * apply to templates with a matching bookmark, see orderDirectiveMapping.ts).
   */
  skipped: string[];
}

/** One complete <w:t>…</w:t> run. [\s\S] because template text may span lines. */
function textRunRegex(): RegExp {
  return /<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g;
}

/** Byte ranges of every <w:t>…</w:t> inside `segment`, in document order. */
function findTextRuns(segment: string): Array<{ start: number; end: number }> {
  const re = textRunRegex();
  const runs: Array<{ start: number; end: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(segment)) !== null) {
    runs.push({ start: m.index, end: m.index + m[0].length });
  }
  return runs;
}

/** Renders a value as one or more <w:t> elements, with <w:br/> between lines. */
function renderText(value: string): string {
  return value
    .split("\n")
    .map((line, i, lines) => {
      const attr = line.startsWith(" ") || line.endsWith(" ") ? ' xml:space="preserve"' : "";
      const br = i < lines.length - 1 ? "<w:br/>" : "";
      return `<w:t${attr}>${escapeXml(line)}</w:t>${br}`;
    })
    .join("");
}

export function fillBookmarks(xml: string, data: Record<string, string>): FillResult {
  const filled: string[] = [];
  const skipped: string[] = [];

  for (const [name, rawValue] of Object.entries(data)) {
    if (rawValue === undefined || rawValue === null) continue;
    // Values arrive from JSON request bodies, so they are only string-typed by
    // convention — a number or boolean must not blow up mid-generation.
    // Non-text values are rejected at the route boundary (validationService),
    // this is the last line of defence.
    const value = typeof rawValue === "string" ? rawValue : String(rawValue);

    // Find bookmarkStart with this name (lazy, handles any attribute order)
    const startRe = new RegExp(
      `<w:bookmarkStart[^>]*w:name="${escapeRegex(name)}"[^/]*/>`
    );
    const startMatch = startRe.exec(xml);
    if (!startMatch) continue; // no such bookmark in this template — not an error

    // Extract id from bookmarkStart
    const idMatch = /w:id="(\d+)"/.exec(startMatch[0]);
    if (!idMatch) {
      skipped.push(name);
      continue;
    }
    const id = idMatch[1];

    const endTag = `<w:bookmarkEnd w:id="${id}"/>`;
    const endIdx = xml.indexOf(endTag, startMatch.index);
    if (endIdx === -1) {
      skipped.push(name);
      continue;
    }

    const segment = xml.slice(startMatch.index, endIdx + endTag.length);

    // Locate every text run in the range up front, then rebuild the segment by
    // splicing — never by re-running a regex over content we just injected.
    const runs = findTextRuns(segment);
    if (runs.length === 0) {
      // Bookmark range has no <w:t> run to write into (e.g. collapsed bookmark).
      skipped.push(name);
      continue;
    }

    let newSegment = "";
    let cursor = 0;
    runs.forEach((run, i) => {
      newSegment += segment.slice(cursor, run.start);
      // First run carries the value; the rest held the tail of the split
      // placeholder and must be emptied, not left as-is.
      newSegment += i === 0 ? renderText(value) : "<w:t></w:t>";
      cursor = run.end;
    });
    newSegment += segment.slice(cursor);

    xml = xml.slice(0, startMatch.index) + newSegment + xml.slice(endIdx + endTag.length);
    filled.push(name);
  }

  return { xml, filled, skipped };
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
