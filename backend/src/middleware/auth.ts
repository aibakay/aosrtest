import { NextFunction, Request, Response } from "express";
import { createHash, timingSafeEqual } from "crypto";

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
 * Constant-time comparison of two secrets.
 *
 * Compares SHA-256 digests rather than the raw strings: digests are always
 * 32 bytes, so timingSafeEqual never throws on a length mismatch and the
 * key's length doesn't leak through an early return.
 */
function secretsMatch(provided: string, expected: string): boolean {
  const a = createHash("sha256").update(provided, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}

/**
 * Simple shared-secret auth: the frontend sends the key in X-API-Key on every
 * request.
 *
 * Scope, so nobody mistakes this for more than it is: the key ships inside the
 * frontend bundle (VITE_API_KEY is inlined at build time), so it is not secret
 * from anyone who can load the app. It keeps out unauthenticated scanners and
 * anyone who merely knows the backend URL — it is not user authentication.
 * Swap for real session/user auth before this holds data for more than one team.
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
  if (!provided || !secretsMatch(provided, API_KEY)) {
    res.status(401).json({ error: "Не авторизован: неверный или отсутствующий API-ключ" });
    return;
  }
  next();
}
