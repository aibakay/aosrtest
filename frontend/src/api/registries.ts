import type { Registry, RegistryInput, ActEntryInput } from "../types";
import {
  apiFetch,
  fileNameFromResponse,
  parseSkippedFieldsHeader,
  type SkippedFieldsReport,
} from "./base";

async function parseError(res: Response): Promise<string> {
  const err = await res.json().catch(() => ({ error: "Неизвестная ошибка" }));
  return err.error ?? `Ошибка: ${res.status}`;
}

export async function fetchRegistries(): Promise<Registry[]> {
  const res = await apiFetch("/registries");
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function fetchRegistry(id: string): Promise<Registry> {
  const res = await apiFetch(`/registries/${id}`);
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function createRegistry(input: RegistryInput): Promise<Registry> {
  const res = await apiFetch("/registries", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function updateRegistry(
  id: string,
  input: Partial<RegistryInput>
): Promise<Registry> {
  const res = await apiFetch(`/registries/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function deleteRegistry(id: string): Promise<void> {
  const res = await apiFetch(`/registries/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(await parseError(res));
}

export async function addAct(
  registryId: string,
  input: ActEntryInput
): Promise<Registry> {
  const res = await apiFetch(`/registries/${registryId}/acts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function updateAct(
  registryId: string,
  actId: string,
  input: Partial<ActEntryInput>
): Promise<Registry> {
  const res = await apiFetch(`/registries/${registryId}/acts/${actId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function deleteAct(
  registryId: string,
  actId: string
): Promise<Registry> {
  const res = await apiFetch(`/registries/${registryId}/acts/${actId}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export interface GenerateRegistryResult {
  blob: Blob;
  /** Archive name chosen by the server (Content-Disposition). */
  fileName: string;
  /** actId → skipped bookmark names, only for acts that had any. */
  skippedByAct: SkippedFieldsReport<Record<string, string[]>> | null;
}

export async function generateRegistry(registryId: string): Promise<GenerateRegistryResult> {
  const res = await apiFetch(`/registries/${registryId}/generate`, { method: "POST" });
  if (!res.ok) throw new Error(await parseError(res));
  const skippedByAct = parseSkippedFieldsHeader<Record<string, string[]>>(res);
  return {
    blob: await res.blob(),
    fileName: fileNameFromResponse(res, "Реестр.zip"),
    skippedByAct,
  };
}

export interface DownloadResult {
  blob: Blob;
  fileName: string;
}

export async function exportRegistryExcel(registryId: string): Promise<DownloadResult> {
  const res = await apiFetch(`/registries/${registryId}/export-excel`);
  if (!res.ok) throw new Error(await parseError(res));
  return { blob: await res.blob(), fileName: fileNameFromResponse(res, "Реестр.xlsx") };
}

export interface NextActNumber {
  field: string | null;
  value: string;
}

export async function fetchNextActNumber(registryId: string, templateCode: string): Promise<NextActNumber> {
  const res = await apiFetch(`/registries/${registryId}/next-act-number?templateCode=${encodeURIComponent(templateCode)}`);
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function duplicateAct(registryId: string, actId: string): Promise<{ registry: Registry; newActId: string }> {
  const res = await apiFetch(`/registries/${registryId}/acts/${actId}/duplicate`, { method: "POST" });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export interface ImportExcelResult {
  added: number;
  skipped: Array<{ row: number; errors: { field: string; message: string }[] }>;
  unmatchedHeaders: string[];
  registry: Registry;
}

export async function importActsFromExcel(
  registryId: string,
  templateCode: string,
  file: File
): Promise<ImportExcelResult> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await apiFetch(
    `/registries/${registryId}/import-excel?templateCode=${encodeURIComponent(templateCode)}`,
    { method: "POST", body: formData }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}
