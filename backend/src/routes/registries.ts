import { Router, Request, Response } from "express";
import { randomUUID } from "crypto";
import PizZip from "pizzip";
import { registryRepository } from "../repositories/registryRepository";
import type { Registry, ActEntry, RegistryInput, ActEntryInput } from "../types";
import { generateDocument } from "../services/generatorService";
import { createRegistryDocx } from "../services/registryDocxService";
import { validate } from "../services/validationService";
import { isValidTemplateCode } from "../services/templateService";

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
    const zip = new PizZip();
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
      zip.file(`акты/${prefix}_${fileName}`, buffer);
      // >5 attachments → the act references a separate quality-documents registry;
      // it must travel inside the same ZIP or the reference is dangling.
      if (qualityRegistryBuffer && qualityRegistryFileName) {
        zip.file(`акты/${prefix}_${qualityRegistryFileName}`, qualityRegistryBuffer);
      }
      await new Promise((resolve) => setImmediate(resolve));
    }

    // Generate registry summary docx
    const registryBuffer = createRegistryDocx(reg);
    const safeRegName = reg.name.replace(/[^\wЀ-ӿ\s-]/g, "_").trim() || "реестр";
    zip.file(`${safeRegName}.docx`, registryBuffer);

    const zipBuffer = zip.generate({ type: "nodebuffer", compression: "DEFLATE" });
    const zipName = `${safeRegName}_${new Date().toISOString().slice(0, 10)}.zip`;

    if (Object.keys(skippedByAct).length > 0) {
      res.setHeader("X-Skipped-Fields", encodeURIComponent(JSON.stringify(skippedByAct)));
    }
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(zipName)}`);
    res.send(zipBuffer);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Ошибка генерации реестра", detail: String(err) });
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
