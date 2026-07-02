import type { Registry, RegistryInput, ActEntryInput } from "../types";
import { apiFetch, parseSkippedFieldsHeader } from "./base";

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
  /** actId → skipped bookmark names, only for acts that had any. */
  skippedByAct: Record<string, string[]> | null;
}

export async function generateRegistry(registryId: string): Promise<GenerateRegistryResult> {
  const res = await apiFetch(`/registries/${registryId}/generate`, { method: "POST" });
  if (!res.ok) throw new Error(await parseError(res));
  const skippedByAct = parseSkippedFieldsHeader<Record<string, string[]>>(res);
  return { blob: await res.blob(), skippedByAct };
}
