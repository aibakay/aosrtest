import { Router, Request, Response } from "express";
import PizZip from "pizzip";
import { GenerateRequest } from "../types";
import { validate } from "../services/validationService";
import { generateDocument } from "../services/generatorService";

const router = Router();

router.post("/generate", async (req: Request, res: Response) => {
  try {
    const body = req.body as GenerateRequest;
    const errors = validate(body);
    if (errors.length > 0) {
      res.status(400).json({ errors });
      return;
    }

    const { buffer, fileName, registryBuffer, registryFileName, skippedFields } = await generateDocument(body);

    if (skippedFields?.length) {
      res.setHeader("X-Skipped-Fields", encodeURIComponent(JSON.stringify(skippedFields)));
    }

    if (registryBuffer && registryFileName) {
      // Bundle main document + registry into a single ZIP archive
      const outerZip = new PizZip();
      outerZip.file(fileName, buffer);
      outerZip.file(registryFileName, registryBuffer);
      const zipBuffer = outerZip.generate({ type: "nodebuffer", compression: "DEFLATE" });

      const zipName = `Пакет_документов_${Date.now()}.zip`;
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(zipName)}`);
      res.send(zipBuffer);
    } else {
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      );
      res.setHeader(
        "Content-Disposition",
        `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`
      );
      res.send(buffer);
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Ошибка генерации документа", detail: String(err) });
  }
});

export default router;
