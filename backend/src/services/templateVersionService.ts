import { randomUUID } from "crypto";
import PizZip from "pizzip";
import { templateVersionRepository, TemplateVersion } from "../repositories/templateVersionRepository";
import { extractBookmarks, getTemplateBuffer, isValidTemplateCode, invalidateTemplateCache } from "./templateService";
import type { BookmarkDiff, TemplateVersionSummary, TemplateVersionUploadResult } from "../types";

export function assertValidDocx(buffer: Buffer): void {
  let zip: PizZip;
  try {
    zip = new PizZip(buffer);
  } catch {
    throw new Error("Файл повреждён или не является .docx");
  }
  if (!zip.file("word/document.xml")) {
    throw new Error("Файл не похож на документ Word (.docx): не найден word/document.xml");
  }
}

export function diffBookmarks(previous: string[], next: string[]): BookmarkDiff {
  const prevSet = new Set(previous);
  const nextSet = new Set(next);
  return {
    added: next.filter((b) => !prevSet.has(b)),
    removed: previous.filter((b) => !nextSet.has(b)),
  };
}

function toSummary(v: TemplateVersion): TemplateVersionSummary {
  return {
    id: v.id,
    templateCode: v.templateCode,
    uploadedAt: v.uploadedAt,
    fileName: v.fileName,
    bookmarkCount: v.bookmarks.length,
  };
}

export function listVersions(templateCode: string): TemplateVersionSummary[] {
  return templateVersionRepository.listByCode(templateCode).map(toSummary);
}

/**
 * Stores a newly uploaded .docx as the next version for templateCode and
 * returns a diff of its bookmarks against whatever was previously active
 * (the last uploaded version, or the bundled original if this is the first
 * upload). The bundled file under backend/templates/ is never touched.
 */
export function uploadVersion(
  templateCode: string,
  fileName: string,
  buffer: Buffer
): TemplateVersionUploadResult {
  if (!isValidTemplateCode(templateCode)) {
    throw new Error(`Неизвестный тип документа: ${templateCode}`);
  }
  assertValidDocx(buffer);

  const bookmarks = extractBookmarks(buffer);
  if (bookmarks.length === 0) {
    throw new Error(
      "В загруженном файле не найдено ни одной закладки (Bookmark) — проверьте, что это правильный шаблон"
    );
  }

  const previousBookmarks = extractBookmarks(getTemplateBuffer(templateCode));
  const diff = diffBookmarks(previousBookmarks, bookmarks);

  const version: TemplateVersion = {
    id: randomUUID(),
    templateCode,
    uploadedAt: new Date().toISOString(),
    fileName,
    bookmarks,
    docx: buffer,
  };
  templateVersionRepository.create(version);
  invalidateTemplateCache();

  return { version: toSummary(version), diff };
}
