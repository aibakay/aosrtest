import { NextFunction, Request, Response } from "express";
import { isHttpError } from "./httpError";

/**
 * Logs an unexpected failure and answers with the human-readable message only.
 *
 * Route handlers used to append `detail: String(err)` to 500 responses, which
 * shipped absolute filesystem paths and internal exception text to the client
 * — the very thing errorHandler below deliberately avoids. The detail belongs
 * in the server log, not in the response body.
 */
export function serverError(res: Response, err: unknown, message: string): void {
  console.error(`${message}:`, err);
  if (res.headersSent) return;
  res.status(500).json({ error: message });
}

/** 404 for any /api/* route that didn't match a router. */
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({ error: `Не найдено: ${req.method} ${req.originalUrl}` });
}

/**
 * Centralized fallback error handler. Route handlers still catch their own
 * expected errors (validation, missing template, etc.) and respond directly;
 * this only catches anything that slips through (e.g. thrown in middleware,
 * unexpected exceptions) so the process never leaks a stack trace or crashes
 * without a JSON response.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (res.headersSent) return;

  // A deliberate, already-formulated client error (see httpError.ts) — not a
  // fault, so it is not logged as one and its body reaches the client intact.
  if (isHttpError(err)) {
    res.status(err.status).json(err.body);
    return;
  }

  console.error("Unhandled error:", err);
  res.status(500).json({ error: "Внутренняя ошибка сервера" });
}
