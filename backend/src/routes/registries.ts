import { Router, Request, Response } from "express";
import { randomUUID } from "crypto";
import multer from "multer";
import { registryRepository } from "../repositories/registryRepository";
import type { Registry, ActEntry, RegistryInput, ActEntryInput, ValidationError } from "../types";
import { generateDocument } from "../services/generatorService";
import { createRegistryDocx } from "../services/registryDocxService";
import { createRegistryExcel } from "../services/registryExcelService";
import { parseImportWorkbook } from "../services/registryExcelImportService";
import { validate } from "../services/validationService";
import { isValidTemplateCode, loadTemplates } from "../services/templateService";
import { findActNumberField, suggestNextActNumber } from "../services/actNumberingService";
import {
  packageZip,
  setDownloadHeaders,
  setSkippedFieldsHeader,
  ZIP_CONTENT_TYPE,
  ZipEntry,
} from "../services/documentEngine";

const XLSX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const uploadXlsx = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB — generous for a spreadsheet of acts
});

const router = Router();

// ── Registries CRUD ──────────────────────────────────────────────────────

router.get("/", (_req: Request, res: Response) => {
  const all = registryRepository.getAll().map((r) => ({
    ...r,
    items: r.items, // include items so client can show act count
  }));
  res.json(all);
});

router.get("/:id", (req: Request, res: Response) => {
  const reg = registryRepository.getById(req.params.id);
  if (!reg) return res.status(404).json({ error: "Реестр не найден" });
  res.json(reg);
});

router.post("/", (req: Request, res: Response) => {
  const body = req.body as Partial<RegistryInput>;
  if (!body.name?.trim()) {
    return res.status(400).json({ error: "Поле name обязательно" });
  }
  const record: Registry = {
    id: randomUUID(),
    name: body.name.trim(),
    objectName: body.objectName?.trim() ?? "",
    objectFields: body.objectFields ?? {},
    createdAt: new Date().toISOString(),
    items: [],
  };
  registryRepository.create(record);
  res.status(201).json(record);
});

router.put("/:id", (req: Request, res: Response) => {
  const body = req.body as Partial<RegistryInput>;
  const updated = registryRepository.update(req.params.id, {
    ...(body.name !== undefined && { name: body.name }),
    ...(body.objectName !== undefined && { objectName: body.objectName }),
    ...(body.objectFields !== undefined && { objectFields: body.objectFields }),
  });
  if (!updated) return res.status(404).json({ error: "Реестр не найден" });
  res.json(updated);
});

router.delete("/:id", (req: Request, res: Response) => {
  const ok = registryRepository.remove(req.params.id);
  if (!ok) return res.status(404).json({ error: "Реестр не найден" });
  res.status(204).send();
});

// ── Acts (items) ─────────────────────────────────────────────────────────

router.post("/:id/acts", (req: Request, res: Response) => {
  const reg = registryRepository.getById(req.params.id);
  if (!reg) return res.status(404).json({ error: "Реестр не найден" });

  const body = req.body as Partial<ActEntryInput>;
  if (!body.templateCode?.trim()) {
    return res.status(400).json({ error: "Поле templateCode обязательно" });
  }
  if (!isValidTemplateCode(body.templateCode.trim())) {
    return res.status(400).json({ error: `Неизвестный тип документа: ${body.templateCode}` });
  }

  const data = { ...(reg.objectFields ?? {}), ...(body.data ?? {}) };
  const errors = validate({ templateCode: body.templateCode.trim(), data });
  if (errors.length > 0) {
    return res.status(400).json({ errors });
  }

  const act: ActEntry = {
    id: randomUUID(),
    templateCode: body.templateCode.trim(),
    // Object-level requisites (Объект/Стороны) fill gaps; explicit act data wins.
    data,
    orderDirectives: body.orderDirectives ?? [],
    createdAt: new Date().toISOString(),
  };

  const updated = registryRepository.update(req.params.id, {
    items: [...reg.items, act],
  });
  res.status(201).json(updated);
});

router.put("/:id/acts/:actId", (req: Request, res: Response) => {
  const reg = registryRepository.getById(req.params.id);
  if (!reg) return res.status(404).json({ error: "Реестр не найден" });

  const body = req.body as Partial<ActEntryInput>;
  const idx = reg.items.findIndex((a) => a.id === req.params.actId);
  if (idx === -1) return res.status(404).json({ error: "Акт не найден" });

  if (body.templateCode !== undefined && !isValidTemplateCode(body.templateCode)) {
    return res.status(400).json({ error: `Неизвестный тип документа: ${body.templateCode}` });
  }

  const updatedAct: ActEntry = {
    ...reg.items[idx],
    ...(body.templateCode !== undefined && { templateCode: body.templateCode }),
    ...(body.data !== undefined && { data: { ...(reg.objectFields ?? {}), ...body.data } }),
    ...(body.orderDirectives !== undefined && { orderDirectives: body.orderDirectives }),
  };

  const errors = validate({ templateCode: updatedAct.templateCode, data: updatedAct.data });
  if (errors.length > 0) {
    return res.status(400).json({ errors });
  }

  const newItems = [...reg.items];
  newItems[idx] = updatedAct;

  const updated = registryRepository.update(req.params.id, { items: newItems });
  res.json(updated);
});

// ── Act numbering & duplication ───────────────────────────────────────────

router.get("/:id/next-act-number", (req: Request, res: Response) => {
  const reg = registryRepository.getById(req.params.id);
  if (!reg) return res.status(404).json({ error: "Реестр не найден" });

  const templateCode = String(req.query.templateCode ?? "");
  if (!isValidTemplateCode(templateCode)) {
    return res.status(400).json({ error: `Неизвестный тип документа: ${templateCode}` });
  }

  const template = loadTemplates().find((t) => t.code === templateCode)!;
  const field = findActNumberField(template.fields);
  if (!field) {
    return res.json({ field: null, value: "" });
  }
  res.json({ field, value: suggestNextActNumber(reg.items, templateCode, field) });
});

router.post("/:id/acts/:actId/duplicate", (req: Request, res: Response) => {
  const reg = registryRepository.getById(req.params.id);
  if (!reg) return res.status(404).json({ error: "Реестр не найден" });

  const source = reg.items.find((a) => a.id === req.params.actId);
  if (!source) return res.status(404).json({ error: "Акт не найден" });

  const template = loadTemplates().find((t) => t.code === source.templateCode);
  const field = template ? findActNumberField(template.fields) : null;

  const data = { ...source.data };
  if (field) {
    data[field] = suggestNextActNumber(reg.items, source.templateCode, field);
  }

  const duplicate: ActEntry = {
    id: randomUUID(),
    templateCode: source.templateCode,
    data,
    orderDirectives: source.orderDirectives ? [...source.orderDirectives] : [],
    createdAt: new Date().toISOString(),
  };

  const updated = registryRepository.update(req.params.id, {
    items: [...reg.items, duplicate],
  });
  res.status(201).json({ registry: updated, newActId: duplicate.id });
});

// ── Batch generate: all acts + registry table → ZIP ──────────────────────

router.post("/:id/generate", async (req: Request, res: Response) => {
  const reg = registryRepository.getById(req.params.id);
  if (!reg) return res.status(404).json({ error: "Реестр не найден" });
  if (reg.items.length === 0) {
    return res.status(400).json({ error: "В реестре нет актов для генерации" });
  }

  for (const act of reg.items) {
    const errors = validate({ templateCode: act.templateCode, data: act.data });
    if (errors.length > 0) {
      return res.status(400).json({
        error: `Акт «${act.templateCode}» не заполнен полностью`,
        actId: act.id,
        errors,
      });
    }
  }

  try {
    const entries: ZipEntry[] = [];
    const skippedByAct: Record<string, string[]> = {};

    // Generate each act. Yielding to the event loop between acts (instead of
    // running the whole batch as one synchronous stretch) lets other requests
    // interleave during a large registry's generation instead of queuing
    // behind it.
    for (let i = 0; i < reg.items.length; i++) {
      const act = reg.items[i];
      const {
        buffer,
        fileName,
        registryBuffer: qualityRegistryBuffer,
        registryFileName: qualityRegistryFileName,
        skippedFields,
      } = await generateDocument({
        templateCode: act.templateCode,
        data: act.data,
        orderDirectives: act.orderDirectives ?? [],
      });
      if (skippedFields?.length) skippedByAct[act.id] = skippedFields;
      // Prefix with index so files stay ordered and names are unique
      const prefix = String(i + 1).padStart(3, "0");
      entries.push({ path: `акты/${prefix}_${fileName}`, buffer });
      // >5 attachments → the act references a separate quality-documents registry;
      // it must travel inside the same ZIP or the reference is dangling.
      if (qualityRegistryBuffer && qualityRegistryFileName) {
        entries.push({ path: `акты/${prefix}_${qualityRegistryFileName}`, buffer: qualityRegistryBuffer });
      }
      await new Promise((resolve) => setImmediate(resolve));
    }

    // Generate registry summary docx
    const registryBuffer = createRegistryDocx(reg);
    const safeRegName = reg.name.replace(/[^\wЀ-ӿ\s-]/g, "_").trim() || "реестр";
    entries.push({ path: `${safeRegName}.docx`, buffer: registryBuffer });

    const zipBuffer = packageZip(entries);
    const zipName = `${safeRegName}_${new Date().toISOString().slice(0, 10)}.zip`;

    if (Object.keys(skippedByAct).length > 0) {
      setSkippedFieldsHeader(res, skippedByAct);
    }
    setDownloadHeaders(res, zipName, ZIP_CONTENT_TYPE);
    res.send(zipBuffer);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Ошибка генерации реестра", detail: String(err) });
  }
});

// ── Excel export ("Реестр ИД", same layout as the original generator) ────

router.get("/:id/export-excel", async (req: Request, res: Response) => {
  const reg = registryRepository.getById(req.params.id);
  if (!reg) return res.status(404).json({ error: "Реестр не найден" });

  try {
    const buffer = await createRegistryExcel(reg);
    const safeRegName = reg.name.replace(/[^\wЀ-ӿ\s-]/g, "_").trim() || "реестр";
    setDownloadHeaders(res, `${safeRegName}.xlsx`, XLSX_CONTENT_TYPE);
    res.send(buffer);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Ошибка экспорта реестра в Excel", detail: String(err) });
  }
});

// ── Bulk import: one Excel file → many acts of one templateCode ──────────

router.post("/:id/import-excel", uploadXlsx.single("file"), async (req: Request, res: Response) => {
  const reg = registryRepository.getById(req.params.id);
  if (!reg) return res.status(404).json({ error: "Реестр не найден" });

  const templateCode = String(req.query.templateCode ?? "");
  if (!isValidTemplateCode(templateCode)) {
    return res.status(400).json({ error: `Неизвестный тип документа: ${templateCode}` });
  }
  if (!req.file) {
    return res.status(400).json({ error: "Файл не передан (поле form-data должно называться 'file')" });
  }

  const template = loadTemplates().find((t) => t.code === templateCode)!;

  try {
    const { rows, unmatchedHeaders } = await parseImportWorkbook(req.file.buffer, template.fields);
    if (rows.length === 0) {
      return res.status(400).json({ error: "В файле нет ни одной заполненной строки с данными" });
    }

    const newActs: ActEntry[] = [];
    const skipped: Array<{ row: number; errors: ValidationError[] }> = [];

    for (const { row, data: rowData } of rows) {
      // Object-level requisites (Объект/Стороны) fill gaps; explicit row data wins —
      // same precedence as adding a single act by hand.
      const data = { ...(reg.objectFields ?? {}), ...rowData };
      const errors = validate({ templateCode, data });
      if (errors.length > 0) {
        skipped.push({ row, errors });
        continue;
      }
      newActs.push({
        id: randomUUID(),
        templateCode,
        data,
        orderDirectives: [],
        createdAt: new Date().toISOString(),
      });
    }

    const updated =
      newActs.length > 0
        ? registryRepository.update(req.params.id, { items: [...reg.items, ...newActs] })
        : reg;

    res.json({ added: newActs.length, skipped, unmatchedHeaders, registry: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Ошибка импорта из Excel" });
  }
});

router.delete("/:id/acts/:actId", (req: Request, res: Response) => {
  const reg = registryRepository.getById(req.params.id);
  if (!reg) return res.status(404).json({ error: "Реестр не найден" });

  const newItems = reg.items.filter((a) => a.id !== req.params.actId);
  if (newItems.length === reg.items.length) {
    return res.status(404).json({ error: "Акт не найден" });
  }

  const updated = registryRepository.update(req.params.id, { items: newItems });
  res.json(updated);
});

export default router;
