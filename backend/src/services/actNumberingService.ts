import type { ActEntry, FieldDef } from "../types";

const ACT_NUMBER_FIELD_CANDIDATES = ["Номер_акта", "номер_акта"];

/** Which bookmark this template's act-number field is (templates use one of two casings), if any. */
export function findActNumberField(fields: FieldDef[]): string | null {
  const names = new Set(fields.map((f) => f.name));
  return ACT_NUMBER_FIELD_CANDIDATES.find((c) => names.has(c)) ?? null;
}

/**
 * Suggests the next act number for `templateCode` within a registry: one past
 * the highest numeric value already used by acts of the same type, or "1" for
 * the first one. Falls back to counting acts of this type when existing
 * values aren't purely numeric (e.g. "12/2026-К") — still gives a sane guess
 * rather than nothing.
 */
export function suggestNextActNumber(items: ActEntry[], templateCode: string, field: string): string {
  const sameType = items.filter((a) => a.templateCode === templateCode);
  if (sameType.length === 0) return "1";

  let maxNumber = 0;
  let anyNumeric = false;
  for (const act of sameType) {
    const raw = act.data[field];
    if (!raw) continue;
    const match = raw.match(/\d+/);
    if (match) {
      anyNumeric = true;
      maxNumber = Math.max(maxNumber, parseInt(match[0], 10));
    }
  }
  return String(anyNumeric ? maxNumber + 1 : sameType.length + 1);
}
