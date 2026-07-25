import { CorsOptions } from "cors";
import { HttpError } from "../middleware/httpError";

/**
 * Allowed browser origins. Configure via FRONTEND_ORIGINS (comma-separated)
 * in production; falls back to local dev + the known Vercel deployments so
 * the app keeps working out of the box.
 */
const DEFAULT_ORIGINS = [
  "http://localhost:5173",
  "https://frontend-chi-blush-17.vercel.app",
];

const configuredOrigins = (process.env.FRONTEND_ORIGINS ?? "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const allowedOrigins = new Set([...DEFAULT_ORIGINS, ...configuredOrigins]);

export const corsOptions: CorsOptions = {
  origin(origin, callback) {
    // No Origin header = non-browser client (curl, server-to-server, health checks).
    // CORS is a browser-enforced boundary only; real access control is the API-key
    // middleware, so it's safe to let these through.
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true);
      return;
    }
    // A disallowed origin is a client-side mistake, not a server fault: a plain
    // Error would reach errorHandler and be answered "Внутренняя ошибка сервера"
    // with a 500, which reads like the backend is broken.
    callback(new HttpError(403, { error: `Источник не разрешён политикой CORS: ${origin}` }));
  },
  // Response headers the frontend reads via fetch() Headers — not exposed to
  // browser JS by default on cross-origin requests unless listed here.
  exposedHeaders: ["Content-Disposition", "X-Skipped-Fields"],
};
