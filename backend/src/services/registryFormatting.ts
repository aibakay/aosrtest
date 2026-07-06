import type { ActEntry } from "../types";
import { TEMPLATE_TITLES } from "../config/templates";

/** Shared act-field extraction used by both registry export formats (docx summary, Excel "Реестр ИД"). */

export function actTitle(act: ActEntry): string {
  const title = TEMPLATE_TITLES[act.templateCode]?.title ?? act.templateCode;
  const name = act.data["Наименование_работ"] || act.data["Наименование_объекта"] || "";
  return [title, name].filter(Boolean).join(" — ");
}

export function actNumber(act: ActEntry): string {
  return act.data["Номер_акта"] || act.data["номер_акта"] || "";
}

export function actDate(act: ActEntry): string {
  const raw = act.data["Дата_акта_picker"] || act.data["Дата_оконч_picker"] || "";
  if (!raw) return "";
  const d = new Date(raw);
  if (isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}
