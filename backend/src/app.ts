import express from "express";
import morgan from "morgan";
import cors from "cors";
import { env } from "./config/env";
import { checkDatabaseConnection } from "./auth/auth";
import authRoutes from "./routes/authRoutes";
import { betterAuthHandler } from "./routes/betterAuthRoutes";
import emailRoutes from "./routes/emailRoutes";
import scheduledEmailRoutes from "./routes/scheduledEmailRoutes";
import automationRoutes from "./routes/automationRoutes";
import agentRoutes from "./routes/agentRoutes";
import dailySummaryRoutes from "./routes/dailySummaryRoutes";
import subscriptionRoutes from "./routes/subscriptionRoutes";
import { handlePaddleWebhook } from "./controllers/paddleWebhookController";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(cors({ origin: function (origin, callback) { if (!origin) return callback(null, true); if (env.AUTH_TRUSTED_ORIGINS.includes(origin)) return callback(null, true); return callback(new Error("Not allowed by CORS")); }, credentials: true }));

  // Kubernetes/Docker liveness must not depend on external services.
  app.get("/health/live", (_req, res) => res.status(200).json({ status: "ok" }));
  app.get("/health/ready", async (_req, res) => {
    const database = await checkDatabaseConnection();
    if (!database.ok) {
      return res.status(503).json({ status: "not_ready", checks: { database: "unavailable" } });
    }
    return res.status(200).json({ status: "ready", checks: { database: "ok" } });
  });

  app.all("/api/auth/*splat", betterAuthHandler);
  app.post("/subscriptions/webhook/paddle", express.raw({ type: "application/json" }), handlePaddleWebhook);
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));
  app.use(morgan("dev"));
  app.get("/", (req, res) => res.json({ name: "Magic Mail API", status: "ok" }));
  app.use("/auth", authRoutes);
  app.use("/emails", emailRoutes);
  app.use("/scheduled-emails", scheduledEmailRoutes);
  app.use("/automations", automationRoutes);
  app.use("/agent", agentRoutes);
  app.use("/daily-summary", dailySummaryRoutes);
  app.use("/subscriptions", subscriptionRoutes);
  app.use(function onError(err: any, req: express.Request, res: express.Response, next: express.NextFunction) { if (res.headersSent) return next(err); const status = err.statusCode || err.status || 500; res.status(status).json({ error: process.env.NODE_ENV === "development" ? err.message : "Internal server error", ...(process.env.NODE_ENV === "development" ? { stack: err.stack } : {}) }); });
  return app;
}
