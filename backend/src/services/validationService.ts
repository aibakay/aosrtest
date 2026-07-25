import { GenerateRequest, ValidationError } from "../types";
import { loadTemplates } from "./templateService";

export interface SanitizedFields {
  data: Record<string, string>;
  errors: ValidationError[];
}

/**
 * Turns a raw JSON field map into the Record<string, string> the rest of the
 * pipeline assumes. The `Record<string, string>` type is a promise the client
 * makes, not one it keeps: a number or a nested object used to travel all the
 * way down to fillBookmarks and crash it ("value.split is not a function"),
 * which surfaced as a 500 on generation. Worse, an object could be *stored*
 * in a registry's objectFields and then break every act in that registry.
 *
 * Numbers and booleans are accepted and coerced (a client sending `42` for an
 * act number means "42"); anything with no sensible text form is rejected here
 * so the caller answers 400 with a field-level message instead of 500.
 */
export function sanitizeFieldValues(raw: unknown, fieldPrefix = ""): SanitizedFields {
  const data: Record<string, string> = {};
  const errors: ValidationError[] = [];

  if (raw === undefined || raw === null) return { data, errors };

  if (typeof raw !== "object" || Array.isArray(raw)) {
    errors.push({
      field: fieldPrefix || "data",
      message: "Данные формы должны быть объектом «поле: значение»",
    });
    return { data, errors };
  }

  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (value === undefined || value === null) continue;
    if (typeof value === "string") {
      data[key] = value;
    } else if (typeof value === "number" || typeof value === "boolean") {
      data[key] = String(value);
    } else {
      errors.push({
        field: fieldPrefix ? `${fieldPrefix}.${key}` : key,
        message: `Поле "${key}" должно быть текстом`,
      });
    }
  }

  return { data, errors };
}

export function validate(req: GenerateRequest): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!req.templateCode) {
    errors.push({ field: "templateCode", message: "Не указан тип документа" });
    return errors;
  }

  const templates = loadTemplates();
  const template = templates.find(t => t.code === req.templateCode);
  if (!template) {
    errors.push({ field: "templateCode", message: `Неизвестный тип документа: ${req.templateCode}` });
    return errors;
  }

  for (const field of template.fields) {
    if (field.required) {
      const val = req.data?.[field.name];
      if (!val || String(val).trim() === "") {
        errors.push({ field: field.name, message: `Поле "${field.label}" обязательно для заполнения` });
      }
    }
  }

  return errors;
}
