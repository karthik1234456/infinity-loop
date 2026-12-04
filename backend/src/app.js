import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { config } from "./config/index.js";
import { requireAuth } from "./middleware/auth.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import adminRouter from "./routes/admin.js";
import analysesRouter, { getPendingApprovalsHandler } from "./routes/analyses.js";
import auditLogsRouter from "./routes/auditLogs.js";
import authRouter from "./routes/auth.js";
import datasetsRouter from "./routes/datasets.js";
import insightsRouter from "./routes/insights.js";
import organizationsRouter from "./routes/organizations.js";
import { sendSuccess } from "./utils/response.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDistDir = path.resolve(__dirname, "../../frontend/dist");

export function createApp({ enableLogging = true } = {}) {
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: false,
    })
  );
  app.use(
    cors({
      origin: "*",
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    })
  );
  app.use(express.json({ limit: "1mb" }));

  if (enableLogging && process.env.NODE_ENV !== "test") {
    app.use(morgan("dev"));
  }

  const v1 = express.Router();

  v1.get("/health", (_req, res) =>
    sendSuccess(res, {
      message: "ConsortiumIQ API is healthy.",
      data: {
        status: "ok",
        timestamp: new Date().toISOString(),
        min_group_size: config.minGroupSize,
        min_participating_orgs: config.minParticipatingOrgs,
      },
    })
  );

  v1.use("/auth", authRouter);
  v1.use("/organizations", organizationsRouter);
  v1.use("/datasets", datasetsRouter);
  v1.use("/analyses", analysesRouter);
  v1.get("/approvals", requireAuth, getPendingApprovalsHandler);
  v1.use("/insights", insightsRouter);
  v1.use("/audit-logs", auditLogsRouter);
  v1.use("/admin", adminRouter);

  app.use("/api/v1", v1);
  app.use("/api", notFoundHandler);

  // Serve built Vite SPA in unified mode
  if (fs.existsSync(frontendDistDir)) {
    app.use(express.static(frontendDistDir));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api")) {
        return next();
      }
      return res.sendFile(path.join(frontendDistDir, "index.html"));
    });
  } else {
    app.use(notFoundHandler);
  }

  app.use(errorHandler);

  return app;
}
