import { CorsOptions } from "cors";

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
    callback(new Error(`CORS: источник не разрешён: ${origin}`));
  },
  // Response headers the frontend reads via fetch() Headers — not exposed to
  // browser JS by default on cross-origin requests unless listed here.
  exposedHeaders: ["Content-Disposition", "X-Skipped-Fields"],
};
