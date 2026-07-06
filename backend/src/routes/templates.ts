import { Router } from "express";
import multer from "multer";
import { loadTemplates, isValidTemplateCode } from "../services/templateService";
import { listVersions, uploadVersion } from "../services/templateVersionService";
import { buildImportTemplate } from "../services/registryExcelImportService";
import { setDownloadHeaders } from "../services/documentEngine";

const XLSX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB — generous for a .docx template
});

router.get("/", (_req, res) => {
  try {
    const templates = loadTemplates();
    res.json(templates);
  } catch (err) {
    res.status(500).json({ error: "Ошибка загрузки шаблонов", detail: String(err) });
  }
});

router.get("/:code/versions", (req, res) => {
  if (!isValidTemplateCode(req.params.code)) {
    return res.status(404).json({ error: `Неизвестный тип документа: ${req.params.code}` });
  }
  res.json(listVersions(req.params.code));
});

router.get("/:code/import-template", async (req, res) => {
  const template = loadTemplates().find((t) => t.code === req.params.code);
  if (!template) {
    return res.status(404).json({ error: `Неизвестный тип документа: ${req.params.code}` });
  }
  try {
    const buffer = await buildImportTemplate(template.fields);
    setDownloadHeaders(res, `Импорт_${template.code}.xlsx`, XLSX_CONTENT_TYPE);
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: "Ошибка формирования шаблона импорта", detail: String(err) });
  }
});

router.post("/:code/versions", upload.single("file"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "Файл не передан (поле form-data должно называться 'file')" });
  }
  try {
    // Browsers send multipart filenames as raw UTF-8 bytes, but busboy decodes
    // header text as latin1 by convention — re-decode to recover names with
    // Cyrillic characters (e.g. "АОСР.docx"), which is every template here.
    const fileName = Buffer.from(req.file.originalname, "latin1").toString("utf8");
    const result = uploadVersion(req.params.code, fileName, req.file.buffer);
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Ошибка загрузки шаблона" });
  }
});

export default router;
