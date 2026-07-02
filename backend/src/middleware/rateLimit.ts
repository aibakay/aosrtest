import rateLimit from "express-rate-limit";

/** General API traffic — generous, just guards against runaway loops/bots. */
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Слишком много запросов, попробуйте позже" },
});

/** Document generation is CPU/IO heavier — tighter limit. */
export const generateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Слишком много запросов на генерацию, попробуйте позже" },
});
