/**
 * AucWin CRM backend — entry point.
 *   npm run dev   (auto-restart on changes)
 *   npm start
 */
const http = require("http");
const fs   = require("fs");
const express      = require("express");
const cors         = require("cors");
const helmet       = require("helmet");
const compression  = require("compression");
const morgan       = require("morgan");
const mongoose     = require("mongoose");

const config           = require("./config");
const { requireAuth }  = require("./middleware/auth");
const { errorHandler } = require("./middleware/error");
const { initRealtime } = require("./utils/realtime");
const { ensureAllWorkspaceChannels } = require("./utils/channels");
const { ensureOwner }  = require("./utils/ensureOwner");
const {
  ensureWorkspacesMigrated,
  fixLegacyIndexes,
  ensureHierarchySeeded,
} = require("./utils/bootstrap");
const { ensureStagesSeeded }  = require("./utils/stages");
const { ensureMastersSeeded } = require("./utils/masters");
const { startReminderJob }    = require("./jobs/reminders");

// ---- CORS ----
const corsOptions = {
  origin: true,
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Api-Key", "X-Requested-With", "Accept"],
  maxAge: 86400,
};

// ---- Express app ----
const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");

app.use(cors(corsOptions));
app.options("*", cors(corsOptions));
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  crossOriginOpenerPolicy: false,
  contentSecurityPolicy: false,
}));
app.use(compression());
app.use(morgan(config.env === "production" ? "combined" : "dev"));

app.get("/", (_req, res) => res.json({ name: "AucWin CRM API", status: "running", health: "/api/health" }));
app.get("/api/health", (_req, res) => res.json({ ok: true, time: new Date().toISOString() }));

// Public routes (no auth required)
app.use("/api/webhooks", require("./routes/webhook.routes"));

app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true }));

// Public: signed document download links
app.use("/api/files", require("./routes/file.routes"));

// Auth routes
app.use("/api/auth", require("./routes/auth.routes"));

// All routes below require a signed-in, active user
app.use("/api", requireAuth);
app.use("/api",            require("./routes/leadStage.routes"));
app.use("/api",            require("./routes/master.routes"));
app.use("/api",            require("./routes/team.routes"));
app.use("/api/leads",      require("./routes/lead.routes"));
app.use("/api/clients",    require("./routes/client.routes"));
app.use("/api/follow-ups", require("./routes/followup.routes"));
app.use("/api/tasks",      require("./routes/task.routes"));
app.use("/api",            require("./routes/record.routes"));
app.use("/api",            require("./routes/workspace.routes"));
app.use("/api/chat",       require("./routes/chat.routes"));
app.use("/api/integrations", require("./routes/integration.routes"));
app.use("/api/platform",   require("./routes/platform.routes"));

// data-sources route (keep old file until it's updated separately)
app.use("/api", require("./routes/data-sources"));

app.use("/api", (_req, res) => res.status(404).json({ error: "Not found", code: "not_found" }));
app.use(errorHandler);

// ---- Start ----
async function start() {
  fs.mkdirSync(config.uploadDir, { recursive: true });
  await mongoose.connect(config.mongoUri);
  console.log(`MongoDB connected: ${config.mongoUri.replace(/\/\/[^@]*@/, "//***@")}`);
  await fixLegacyIndexes();
  await ensureWorkspacesMigrated();
  await ensureOwner();
  await ensureStagesSeeded();
  await ensureMastersSeeded();
  await ensureHierarchySeeded();
  await ensureAllWorkspaceChannels();

  const server = http.createServer(app);
  initRealtime(server, corsOptions);
  startReminderJob();

  server.listen(config.port, () => {
    console.log(`AucWin CRM API listening on port ${config.port} (${config.env}, TZ ${config.timezone})`);
    console.log(`Documents stored in: ${require("./utils/files").storageName()}`);
    console.log(`Health check: http://localhost:${config.port}/api/health`);
  });

  const shutdown = async () => { server.close(); await mongoose.disconnect(); process.exit(0); };
  process.on("SIGINT",  shutdown);
  process.on("SIGTERM", shutdown);
}

if (require.main === module) {
  start().catch((e) => { console.error("Failed to start:", e); process.exit(1); });
}

module.exports = app;
