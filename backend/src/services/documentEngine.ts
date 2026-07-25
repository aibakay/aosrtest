/**
 * Shared response-packaging layer for document generation, used by both the
 * single-document route (documents.ts) and the batch registry route
 * (registries.ts) so the ZIP-assembly and download-header logic exists once.
 * Any future bulk/async generation (mass upload, queue) builds on this too.
 */
import type { Response } from "express";
import PizZip from "pizzip";

export interface ZipEntry {
  path: string;
  buffer: Buffer;
}

export const DOCX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const ZIP_CONTENT_TYPE = "application/zip";

/** Packs entries into a single .zip buffer (main doc + quality registry, or a whole batch of acts). */
export function packageZip(entries: ZipEntry[]): Buffer {
  const zip = new PizZip();
  for (const entry of entries) {
    zip.file(entry.path, entry.buffer);
  }
  return zip.generate({ type: "nodebuffer", compression: "DEFLATE" });
}

/** Content-Type/Content-Disposition for a downloadable file, RFC 5987-encoded so Cyrillic filenames survive. */
export function setDownloadHeaders(res: Response, fileName: string, contentType: string): void {
  res.setHeader("Content-Type", contentType);
  res.setHeader(
    "Content-Disposition",
    `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`
  );
}

/**
 * Cap for the encoded X-Skipped-Fields value. Proxies commonly refuse a
 * response whose headers exceed 8 KB in total (nginx, Node's own
 * --max-http-header-size default is 16 KB) — a large registry where many acts
 * skipped fields could reach that and turn a perfectly good ZIP into a failed
 * request. Staying well under keeps the warning best-effort but harmless.
 */
const SKIPPED_HEADER_LIMIT = 4096;

/**
 * X-Skipped-Fields header carrying bookmarks that exist in a template but
 * couldn't be filled — either a flat list (single doc) or a per-act map
 * (batch) — read by the frontend to show a "some fields were skipped" warning.
 *
 * The document itself is the deliverable, so if the warning doesn't fit it is
 * truncated to a `{ truncated, count }` marker rather than dropped entirely:
 * the frontend still tells the user to check the documents by hand.
 */
export function setSkippedFieldsHeader(
  res: Response,
  value: string[] | Record<string, string[]>
): void {
  const encoded = encodeURIComponent(JSON.stringify(value));
  if (encoded.length <= SKIPPED_HEADER_LIMIT) {
    res.setHeader("X-Skipped-Fields", encoded);
    return;
  }

  const count = Array.isArray(value) ? value.length : Object.keys(value).length;
  res.setHeader(
    "X-Skipped-Fields",
    encodeURIComponent(JSON.stringify({ truncated: true, count }))
  );
}
