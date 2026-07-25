import PizZip from "pizzip";
import { GenerateRequest } from "../types";
import { getTemplateBuffer, splitDate } from "./templateService";
import { fillBookmarks } from "./bookmarkFiller";
import { DATE_SPLIT_RULES } from "../config/templates";
import { buildOrderDirectiveData } from "../config/orderDirectiveMapping";
import {
  parseAttachments,
  attachmentBookmarkKey,
  generateQualityRegistry,
} from "./qualityRegistryService";

const REGISTRY_THRESHOLD = 5;

export interface GenerateResult {
  buffer: Buffer;
  fileName: string;
  registryBuffer?: Buffer;
  registryFileName?: string;
  /** Bookmarks that exist in the template but couldn't be written (see bookmarkFiller.ts). */
  skippedFields?: string[];
}

export async function generateDocument(req: GenerateRequest): Promise<GenerateResult> {
  const content = getTemplateBuffer(req.templateCode);
  const zip = new PizZip(content);

  const data = {
    ...buildOrderDirectiveData(req.orderDirectives),
    ...expandDates(req.data),
  };

  // ── Quality-registry logic ────────────────────────────────────────────────
  const attachments = parseAttachments(data);
  let registryBuffer: Buffer | undefined;
  let registryFileName: string | undefined;

  if (attachments.length > REGISTRY_THRESHOLD) {
    const bookmarkKey = attachmentBookmarkKey(data);
    if (bookmarkKey) {
      data[bookmarkKey] = "Согласно реестру документов, подтверждающих качество (прилагается)";
    }

    const actNumber = data["Номер_акта"] ?? data["номер_акта"] ?? "";
    // Prefer the expanded день/месяц/год triplet (already filled by
    // expandDates) — it is the Russian form the act itself prints, e.g.
    // "28 июня 2026". Reading the picker first printed the raw ISO string, so
    // the attached registry said "2026-06-28" while the act said "28 июня 2026".
    const splitDate = [data["день_а"], data["месяц_а"], data["год_а"]].filter(Boolean).join(" ");
    const actDate = splitDate || data["Дата_акта_picker"] || data["Дата_акта"] || "";
    const objectName = data["Наименование_объекта"] ?? "";

    registryBuffer = generateQualityRegistry({
      actNumber,
      actDate,
      objectName,
      items: attachments,
    });

    const safeName = req.templateCode.replace(/[^\wЀ-ӿ-]/g, "_");
    registryFileName = `Реестр_документов_${safeName}_${Date.now()}.docx`;
  } else if (attachments.length > 0) {
    // Auto-number attachment lines (1. … 2. …) for ≤5 items
    const bookmarkKey = attachmentBookmarkKey(data);
    if (bookmarkKey) {
      data[bookmarkKey] = attachments.map((item, i) => `${i + 1}. ${item}`).join("\n");
    }
  }
  // ─────────────────────────────────────────────────────────────────────────

  const docFile = zip.file("word/document.xml");
  if (!docFile) throw new Error("Неверный формат шаблона: не найден word/document.xml");

  const fillResult = fillBookmarks(docFile.asText(), data);
  zip.file("word/document.xml", fillResult.xml);
  if (fillResult.skipped.length > 0) {
    console.warn(
      `[generatorService] ${req.templateCode}: не удалось заполнить закладки: ${fillResult.skipped.join(", ")}`
    );
  }

  const safeName = req.templateCode.replace(/[^\wЀ-ӿ-]/g, "_");
  const fileName = `${safeName}_${Date.now()}.docx`;
  const buffer = zip.generate({ type: "nodebuffer", compression: "DEFLATE" });

  return {
    buffer,
    fileName,
    registryBuffer,
    registryFileName,
    skippedFields: fillResult.skipped.length > 0 ? fillResult.skipped : undefined,
  };
}

function expandDates(data: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = { ...data };
  for (const rule of DATE_SPLIT_RULES) {
    const pickerValue = data[rule.picker];
    if (pickerValue) {
      const parts = splitDate(pickerValue, rule.day, rule.month, rule.year);
      Object.assign(result, parts);
    }
  }
  return result;
}
