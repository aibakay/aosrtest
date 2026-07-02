import { NextFunction, Request, Response } from "express";

const API_KEY = process.env.API_KEY;

if (!API_KEY && process.env.NODE_ENV === "production") {
  // Refuse to boot a production instance with a public, unauthenticated API —
  // that was the state before this middleware existed and it leaked personal
  // data (order-directive signatories) to anyone with the Railway URL.
  console.error(
    "FATAL: API_KEY is not set. Set it in the environment before starting in production."
  );
  process.exit(1);
}

/**
 * Simple shared-secret auth: the frontend sends the key in X-API-Key on every
 * request. Good enough for a single team behind one deployment; swap for
 * proper session/user auth if multi-tenant access is ever needed.
 *
 * When API_KEY is unset (local dev only — production refuses to start above),
 * auth is a no-op so `npm run dev` keeps working without extra setup.
 */
export function requireApiKey(req: Request, res: Response, next: NextFunction): void {
  if (!API_KEY) {
    next();
    return;
  }
  const provided = req.header("x-api-key");
  if (provided !== API_KEY) {
    res.status(401).json({ error: "Не авторизован: неверный или отсутствующий API-ключ" });
    return;
  }
  next();
}
