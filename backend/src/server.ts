import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import healthRouter from "./routes/health";
import templatesRouter from "./routes/templates";
import documentsRouter from "./routes/documents";
import orderDirectivesRouter from "./routes/orderDirectives";
import registriesRouter from "./routes/registries";
import { corsOptions } from "./config/cors";
import { apiLimiter, generateLimiter } from "./middleware/rateLimit";
import { notFoundHandler, errorHandler } from "./middleware/errorHandler";
import { requireApiKey } from "./middleware/auth";

const app = express();
const PORT = process.env.PORT ?? 3001;

app.use(helmet());
app.use(cors(corsOptions));
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
app.use(express.json({ limit: "2mb" }));

app.use("/api/health", healthRouter);

// Everything below requires an API key (see middleware/auth.ts).
app.use("/api", requireApiKey, apiLimiter);
app.use("/api/documents/generate", generateLimiter);
app.use("/api/registries/:id/generate", generateLimiter);

app.use("/api/templates", templatesRouter);
app.use("/api/documents", documentsRouter);
app.use("/api/order-directives", orderDirectivesRouter);
app.use("/api/registries", registriesRouter);

app.use("/api", notFoundHandler);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});
