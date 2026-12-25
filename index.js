import "./config/env.js"; // ← Must be first — loads .env before any other imports
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import compression from "compression";
import morgan from "morgan";
import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

/* ================= DB ================= */
import connectMainDB from "./config/db.js";

/* ================= MIDDLEWARE ================= */
import { workspaceMiddleware } from "./middleware/workspace.middleware.js";
import { requireAuth } from "./middleware/auth.js";
import { errorHandler } from "./middleware/error.js";

/* ================= REALTIME ================= */
import { initRealtime } from "./utils/realtime.js";

/* ================= ROUTES — SUBSCRIPTION / PLANS / TRIAL ================= */
import subscriptionRoutes from "./routes/subscription.routes.js";
import subscriptionPlanRoutes from "./routes/subscriptionPlan.routes.js";
import freeTrialRoutes from "./routes/freeTrialPackage.routes.js";
import { requireMainAuth } from "./middleware/mainAuth.js";

/* ================= ROUTES — PUBLIC (no workspace/auth) ================= */
import webhookRoutes from "./routes/webhook.routes.js";
import fileRoutes from "./routes/file.routes.js";
import authRoutes from "./routes/auth.routes.js";
import platformAuthRoutes from "./routes/platformAuth.routes.js";
import platformRoutes from "./routes/platform.routes.js";
import crmLeadRoutes from "./routes/crmLead.routes.js";
import uploadRoutes from "./routes/upload.routes.js";
import faqRoutes from "./routes/faq.routes.js";
import contactRoutes from "./routes/contact.routes.js";
import supportRoutes from "./routes/support.routes.js";
import contractPublicRoutes from "./routes/contract.public.routes.js";

/* ================= ROUTES — WORKSPACE (require x-workspace-id) ================= */
import contractRoutes from "./routes/contract.routes.js";
import leadRoutes from "./routes/lead.routes.js";
import clientRoutes from "./routes/client.routes.js";
import taskRoutes from "./routes/task.routes.js";
import followupRoutes from "./routes/followup.routes.js";
import recordRoutes from "./routes/record.routes.js";
import workspaceRoutes from "./routes/workspace.routes.js";
import teamRoutes from "./routes/team.routes.js";
import leadStageRoutes from "./routes/leadStage.routes.js";
import masterRoutes from "./routes/master.routes.js";
import chatRoutes from "./routes/chat.routes.js";
import integrationRoutes from "./routes/integration.routes.js";
import tenantSupportRoutes from "./routes/tenantSupport.routes.js";
import dataSourceRoutes from "./routes/dataSource.routes.js";
import aiRoutes from "./routes/ai.routes.js";
import meetRoutes from "./routes/meet.routes.js";

/* ================= APP SETUP ================= */
const app = express();

app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(compression());
app.use(cookieParser());
app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

/* ================= CORS ================= */
const allowedOrigins = (process.env.CLIENT_URL || "")
  .split(",")
  .map((u) => u.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))
        return callback(null, true);
      if (allowedOrigins.includes("*")) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      const baseDomain = process.env.BASE_DOMAIN || "";
      if (baseDomain && origin.endsWith(`.${baseDomain}`))
        return callback(null, true);
      return callback(new Error(`CORS: origin '${origin}' not allowed`));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Workspace-Id",
      "x-workspace-id",
      "X-Software",
      "x-software",
      "X-Api-Key",
      "X-Requested-With",
      "Accept",
    ],
  }),
);
app.options("*", cors());

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    crossOriginOpenerPolicy: false,
    contentSecurityPolicy: false,
  }),
);

/* ================= STATIC PUBLIC ASSETS ================= */
const __filename2 = fileURLToPath(import.meta.url);
const __dirname2 = path.dirname(__filename2);
app.use("/public", express.static(path.join(__dirname2, "public")));

/* ================= HEALTH CHECK ================= */
app.get("/", (_req, res) =>
  res.json({
    name: "AucWin CRM API",
    status: "running",
    health: "/api/health",
  }),
);
app.get("/api/health", (_req, res) =>
  res.json({ ok: true, time: new Date().toISOString() }),
);

/* ================= PUBLIC ROUTES (no tenant context needed) ================= */
app.use("/api/webhooks", webhookRoutes); // Facebook + website-form webhooks
app.use("/api/files", fileRoutes); // Signed document download links
app.use("/api/contract", contractPublicRoutes); // Public signing pages (resolve own workspace)
app.use("/api/upload", uploadRoutes); // Image upload (logo etc.) — NO workspace needed

/* ── Platform Auth (main DB only, NO workspace context) ── */
app.use("/api/platform-auth", platformAuthRoutes);

/* ── Platform / Subscription — main DB only, NO workspace context ── */
app.use("/api/platform", platformRoutes);
app.use("/api/crm-leads", crmLeadRoutes);
app.use("/api/subscription", subscriptionRoutes);
app.use("/api/subscriptionPlan", subscriptionPlanRoutes);
app.use("/api/free-trial-packages", freeTrialRoutes);
app.use("/api/faq", faqRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/support", supportRoutes);

/* ================= WORKSPACE MIDDLEWARE (resolves x-workspace-id → req.db) ================= */
// Note: Some auth routes need to be BEFORE workspace middleware
// because they search across ALL workspaces

/* ── Auth routes that DON'T need workspace context (search all workspaces) ── */
import {
  checkEmail,
  checkEmailAvailability,
  loginAuto,
} from "./controllers/auth.controller.js";
app.post("/api/auth/check-email", checkEmail); // Public: searches all workspaces
app.post("/api/auth/check-email-availability", checkEmailAvailability); // Public: check if email exists
app.post("/api/auth/login-auto", loginAuto); // Public: auto-detects workspace

/* Now apply workspace middleware for routes that need a specific workspace */
app.use(workspaceMiddleware);

/* ================= AUTH ================= */
app.use("/api/auth", authRoutes); // login, register, forgot-password

/* ================= PROTECTED ROUTES (workspace + auth required) ================= */
app.use("/api", requireAuth);

app.use("/api/my-support", tenantSupportRoutes); // ← workspace ke users ki support tickets
app.use("/api/contracts", contractRoutes);
app.use("/api/leads", leadRoutes);
app.use("/api/clients", clientRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/follow-ups", followupRoutes);
app.use("/api", recordRoutes); // activities, documents, payments
app.use("/api", workspaceRoutes); // todos, notes, calendar, dashboard
app.use("/api", teamRoutes); // departments, profiles, reports
app.use("/api", leadStageRoutes);
app.use("/api", masterRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/integrations", integrationRoutes);
app.use("/api/data-sources", dataSourceRoutes); // ← Admin data sources analytics
app.use("/api/ai", aiRoutes); // ← AI-powered features (text professionalization)
app.use("/api/meetings", meetRoutes); // ← Google Meet link generation

/* ================= FALLBACK ================= */
app.use("/api", (_req, res) =>
  res.status(404).json({
    statusCode: 404,
    success: false,
    message: "Not found",
    data: null,
  }),
);

/* ================= GLOBAL ERROR HANDLER ================= */
app.use(errorHandler);

/* ================= SERVER START ================= */
const PORT = Number(process.env.PORT || 5000);

const server = http.createServer(app);

async function start() {
  // Ensure upload dir exists (for legacy disk uploads)
  fs.mkdirSync(process.env.UPLOAD_DIR || "./uploads", { recursive: true });

  // Connect main DB (stores Workspace registry)
  await connectMainDB();

  // Create platform owner if doesn't exist (first-time setup)
  try {
    const { default: createOwner } = await import('./scripts/createOwner.js');
    await createOwner();
  } catch (err) {
    console.warn('⚠️  Owner creation check failed:', err.message);
  }

  // Start socket.io realtime
  initRealtime(server, {
    origin: allowedOrigins.includes("*") ? true : allowedOrigins,
    credentials: true,
  });

  server.listen(PORT, () => {
    console.log(
      `✅ AucWin CRM API running on port ${PORT} (${process.env.NODE_ENV || "development"})`,
    );
    console.log(`   Health: http://localhost:${PORT}/api/health`);
    console.log(`   Multi-tenant: subdomain-based DB isolation active`);
  });

  const shutdown = async () => {
    server.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start().catch((e) => {
  console.error("Failed to start:", e);
  process.exit(1);
});

export default app;
