import type { Contact, ContactInput } from "../types";
import { apiFetch } from "./base";

async function parseError(res: Response): Promise<string> {
  const err = await res.json().catch(() => ({ error: "Неизвестная ошибка" }));
  if (err.errors) return err.errors.map((e: { message: string }) => e.message).join("\n");
  return err.error ?? `Ошибка запроса: ${res.status}`;
}

export async function fetchContacts(): Promise<Contact[]> {
  const res = await apiFetch("/contacts");
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function createContact(input: ContactInput): Promise<Contact> {
  const res = await apiFetch("/contacts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function updateContact(id: string, input: ContactInput): Promise<Contact> {
  const res = await apiFetch(`/contacts/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function deleteContact(id: string): Promise<void> {
  const res = await apiFetch(`/contacts/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(await parseError(res));
}
