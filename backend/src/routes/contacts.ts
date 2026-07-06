import { Router, Request, Response } from "express";
import {
  listContacts,
  createContact,
  updateContact,
  deleteContact,
  validateInput,
} from "../services/contactService";

const router = Router();

router.get("/", (_req: Request, res: Response) => {
  try {
    res.json(listContacts());
  } catch (err) {
    res.status(500).json({ error: "Ошибка загрузки справочника", detail: String(err) });
  }
});

router.post("/", (req: Request, res: Response) => {
  const errors = validateInput(req.body ?? {});
  if (errors.length > 0) {
    res.status(400).json({ errors });
    return;
  }
  try {
    res.status(201).json(createContact(req.body));
  } catch (err) {
    res.status(500).json({ error: "Ошибка создания записи", detail: String(err) });
  }
});

router.put("/:id", (req: Request, res: Response) => {
  const errors = validateInput(req.body ?? {});
  if (errors.length > 0) {
    res.status(400).json({ errors });
    return;
  }
  try {
    const updated = updateContact(req.params.id, req.body);
    if (!updated) {
      res.status(404).json({ error: "Запись не найдена" });
      return;
    }
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: "Ошибка обновления записи", detail: String(err) });
  }
});

router.delete("/:id", (req: Request, res: Response) => {
  try {
    const ok = deleteContact(req.params.id);
    if (!ok) {
      res.status(404).json({ error: "Запись не найдена" });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: "Ошибка удаления записи", detail: String(err) });
  }
});

export default router;
