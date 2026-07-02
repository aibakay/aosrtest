import { NextFunction, Request, Response } from "express";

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
  console.error("Unhandled error:", err);
  if (res.headersSent) return;
  res.status(500).json({ error: "Внутренняя ошибка сервера" });
}
