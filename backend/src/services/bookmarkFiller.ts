/**
 * Fills Word bookmarks in a docx XML string by replacing the text content
 * inside each bookmarkStart/bookmarkEnd pair.
 *
 * Strategy: for each bookmark, find the first <w:t> run between
 * bookmarkStart and bookmarkEnd and replace its text. If the run has
 * formatting (w:rPr), we keep it; only the text changes.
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

export function fillBookmarks(xml: string, data: Record<string, string>): FillResult {
  const filled: string[] = [];
  const skipped: string[] = [];

  for (const [name, value] of Object.entries(data)) {
    if (value === undefined || value === null) continue;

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

    // Replace the first <w:t>…</w:t> found in this segment.
    // For multi-line values (containing \n), inject <w:br/> between lines.
    let replaced = false;
    const newSegment = segment.replace(/<w:t(\s[^>]*)?>.*?<\/w:t>/, (_match, _attrs) => {
      replaced = true;
      const lines = value.split("\n");
      if (lines.length === 1) {
        const safe = escapeXml(value);
        const attr = value.startsWith(" ") || value.endsWith(" ") ? ' xml:space="preserve"' : "";
        return `<w:t${attr}>${safe}</w:t>`;
      }
      // Build <w:t>line</w:t><w:br/><w:t>line</w:t>... inside the existing run
      return lines
        .map((line, i) => {
          const safe = escapeXml(line);
          const attr = line.startsWith(" ") || line.endsWith(" ") ? ' xml:space="preserve"' : "";
          const br = i < lines.length - 1 ? "<w:br/>" : "";
          return `<w:t${attr}>${safe}</w:t>${br}`;
        })
        .join("");
    });

    if (!replaced) {
      // Bookmark range has no <w:t> run to write into (e.g. collapsed bookmark).
      skipped.push(name);
      continue;
    }

    xml = xml.slice(0, startMatch.index) + newSegment + xml.slice(endIdx + endTag.length);
    filled.push(name);
  }

  return { xml, filled, skipped };
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
