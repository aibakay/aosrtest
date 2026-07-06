import { Router, Request, Response } from "express";
import { GenerateRequest } from "../types";
import { validate } from "../services/validationService";
import { generateDocument } from "../services/generatorService";
import { convertDocxToPdf } from "../services/pdfService";
import {
  packageZip,
  setDownloadHeaders,
  setSkippedFieldsHeader,
  DOCX_CONTENT_TYPE,
  ZIP_CONTENT_TYPE,
} from "../services/documentEngine";

const PDF_CONTENT_TYPE = "application/pdf";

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
      setSkippedFieldsHeader(res, skippedFields);
    }

    // PDF is only offered for the single-document case — when >5 attachments
    // trigger the quality-documents registry bundle, we fall back to the
    // normal .docx+.docx ZIP rather than converting both to PDF.
    const wantsPdf = req.query.format === "pdf" && !registryBuffer;

    if (registryBuffer && registryFileName) {
      // Bundle main document + quality-documents registry into a single ZIP archive
      const zipBuffer = packageZip([
        { path: fileName, buffer },
        { path: registryFileName, buffer: registryBuffer },
      ]);
      const zipName = `Пакет_документов_${Date.now()}.zip`;
      setDownloadHeaders(res, zipName, ZIP_CONTENT_TYPE);
      res.send(zipBuffer);
    } else if (wantsPdf) {
      let pdfBuffer: Buffer;
      try {
        pdfBuffer = await convertDocxToPdf(buffer, fileName);
      } catch (err) {
        // Distinguish this from a generic generation failure — the .docx itself
        // was built fine, only the PDF conversion step failed (most likely the
        // Gotenberg service isn't running), so surface that specific reason.
        res.status(502).json({ error: err instanceof Error ? err.message : "Ошибка PDF-конвертации" });
        return;
      }
      const pdfName = fileName.replace(/\.docx$/i, ".pdf");
      setDownloadHeaders(res, pdfName, PDF_CONTENT_TYPE);
      res.send(pdfBuffer);
    } else {
      setDownloadHeaders(res, fileName, DOCX_CONTENT_TYPE);
      res.send(buffer);
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Ошибка генерации документа", detail: String(err) });
  }
});

export default router;
