import { Router, Request, Response } from "express";
import { serverError } from "../middleware/errorHandler";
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
    serverError(res, err, "Ошибка загрузки справочника");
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
    serverError(res, err, "Ошибка создания записи");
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
    serverError(res, err, "Ошибка обновления записи");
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
    serverError(res, err, "Ошибка удаления записи");
  }
});

export default router;
