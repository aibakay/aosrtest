import type { TemplateDef, SelectedOrderDirective, ParseFileResult } from "../types";
import { apiFetch, parseSkippedFieldsHeader } from "./base";

export async function fetchTemplates(): Promise<TemplateDef[]> {
  const res = await apiFetch("/templates");
  if (!res.ok) throw new Error(`Ошибка загрузки шаблонов: ${res.status}`);
  return res.json();
}

export interface GenerateResult {
  blob: Blob;
  /** Suggested filename extracted from Content-Disposition (if present). */
  fileName: string;
  /** true when the response is a ZIP bundle (act + quality registry). */
  isBundle: boolean;
  /** Bookmarks that exist in the template but could not be filled — see X-Skipped-Fields. */
  skippedFields: string[] | null;
}

export async function generateDocument(
  templateCode: string,
  data: Record<string, string>,
  orderDirectives?: SelectedOrderDirective[],
  format?: "docx" | "pdf"
): Promise<GenerateResult> {
  const query = format === "pdf" ? "?format=pdf" : "";
  const res = await apiFetch(`/documents/generate${query}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ templateCode, data, orderDirectives }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Неизвестная ошибка" }));
    const messages = err.errors
      ? err.errors.map((e: { message: string }) => e.message).join("\n")
      : err.error ?? "Ошибка генерации";
    throw new Error(messages);
  }

  const isBundle = res.headers.get("Content-Type")?.includes("application/zip") ?? false;
  const isPdf = res.headers.get("Content-Type")?.includes("application/pdf") ?? false;

  // Extract filename from Content-Disposition: attachment; filename*=UTF-8''<encoded>
  let fileName = isBundle ? `Пакет_документов.zip` : `${templateCode}.${isPdf ? "pdf" : "docx"}`;
  const cd = res.headers.get("Content-Disposition") ?? "";
  const fnMatch = cd.match(/filename\*=UTF-8''(.+)/i) ?? cd.match(/filename="?([^";]+)"?/i);
  if (fnMatch) {
    try { fileName = decodeURIComponent(fnMatch[1]); } catch { /* keep default */ }
  }

  const skippedFields = parseSkippedFieldsHeader<string[]>(res);

  return { blob: await res.blob(), fileName, isBundle, skippedFields };
}

/** Parses an uploaded .pdf/.xlsx into act form fields for the given template. */
export async function parseFileToFields(templateCode: string, file: File): Promise<ParseFileResult> {
  const form = new FormData();
  form.append("file", file);
  const res = await apiFetch(`/documents/parse-file?templateCode=${encodeURIComponent(templateCode)}`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Неизвестная ошибка" }));
    throw new Error(err.error ?? "Ошибка разбора файла");
  }
  return res.json();
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
