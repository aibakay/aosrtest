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
 * X-Skipped-Fields header carrying bookmarks that exist in a template but
 * couldn't be filled — either a flat list (single doc) or a per-act map
 * (batch) — read by the frontend to show a "some fields were skipped" warning.
 */
export function setSkippedFieldsHeader(
  res: Response,
  value: string[] | Record<string, string[]>
): void {
  res.setHeader("X-Skipped-Fields", encodeURIComponent(JSON.stringify(value)));
}
