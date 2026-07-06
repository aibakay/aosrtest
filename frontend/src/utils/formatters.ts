import type { ActEntry, FieldDef } from "../types";

/** Russian plural form for "акт" (1 акт / 2 акта / 5 актов). */
export function actWord(n: number): string {
  if (n % 100 >= 11 && n % 100 <= 19) return "актов";
  const r = n % 10;
  if (r === 1) return "акт";
  if (r >= 2 && r <= 4) return "акта";
  return "актов";
}

export function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" });
  } catch {
    return iso;
  }
}

/** Short "Номер · Наименование" label used in act lists across pages. */
export function actLabel(act: ActEntry): string {
  const candidates = [
    act.data["Номер_акта"],
    act.data["Наименование_объекта"] ?? act.data["Наим_объект"],
    act.data["Наименование_работ"] ?? act.data["Наим_работ"],
  ].filter(Boolean);
  return candidates.slice(0, 2).join(" · ");
}

/** How many of the act's required fields (per its template) are actually filled in. */
export function actCompleteness(act: ActEntry, fields: FieldDef[]): { filled: number; total: number } {
  const required = fields.filter((f) => f.required);
  const filled = required.filter((f) => {
    const v = act.data[f.name];
    return v !== undefined && String(v).trim() !== "";
  }).length;
  return { filled, total: required.length };
}
