import type { TemplateVersionSummary, TemplateVersionUploadResult } from "../types";
import { apiFetch } from "./base";

async function parseError(res: Response): Promise<string> {
  const err = await res.json().catch(() => ({ error: "Неизвестная ошибка" }));
  return err.error ?? `Ошибка: ${res.status}`;
}

export async function fetchTemplateVersions(code: string): Promise<TemplateVersionSummary[]> {
  const res = await apiFetch(`/templates/${encodeURIComponent(code)}/versions`);
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function fetchImportTemplate(code: string): Promise<Blob> {
  const res = await apiFetch(`/templates/${encodeURIComponent(code)}/import-template`);
  if (!res.ok) throw new Error(await parseError(res));
  return res.blob();
}

export async function uploadTemplateVersion(
  code: string,
  file: File
): Promise<TemplateVersionUploadResult> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await apiFetch(`/templates/${encodeURIComponent(code)}/versions`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}
