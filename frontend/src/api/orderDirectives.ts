import type {
  OrderDirective,
  OrderDirectiveInput,
  ActiveDirectivesResult,
} from "../types";
import { apiFetch } from "./base";

async function parseError(res: Response): Promise<string> {
  const err = await res.json().catch(() => ({ error: "Неизвестная ошибка" }));
  if (err.errors) return err.errors.map((e: { message: string }) => e.message).join("\n");
  return err.error ?? `Ошибка запроса: ${res.status}`;
}

export async function fetchOrderDirectives(): Promise<OrderDirective[]> {
  const res = await apiFetch("/order-directives");
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function fetchActiveOnDate(
  date: string,
  signal?: AbortSignal
): Promise<ActiveDirectivesResult> {
  const res = await apiFetch(`/order-directives/active?date=${encodeURIComponent(date)}`, { signal });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function createOrderDirective(
  input: OrderDirectiveInput
): Promise<OrderDirective> {
  const res = await apiFetch("/order-directives", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function updateOrderDirective(
  id: string,
  input: OrderDirectiveInput
): Promise<OrderDirective> {
  const res = await apiFetch(`/order-directives/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

/** Soft-delete (deactivate). Pass hard=true to remove permanently. */
export async function deleteOrderDirective(id: string, hard = false): Promise<void> {
  const res = await apiFetch(`/order-directives/${id}${hard ? "?hard=true" : ""}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(await parseError(res));
}
