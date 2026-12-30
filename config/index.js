import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "..", ".env") });

// Business timezone: used for "today", dashboard day/month buckets and reminder texts.
if (process.env.TIMEZONE) process.env.TZ = process.env.TIMEZONE;

const config = {
  port: Number(process.env.PORT || 5000),
  env: process.env.NODE_ENV || "development",
  mongoUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/harbour_crm",
  jwtSecret: process.env.JWT_SECRET || "",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "30d",
  publicApiUrl: (process.env.PUBLIC_API_URL || "").replace(/\/$/, ""),
  webAppUrl: (process.env.WEB_APP_URL || "http://localhost:5173").replace(
    /\/$/,
    "",
  ),
  uploadDir: path.resolve(
    path.join(__dirname, ".."),
    process.env.UPLOAD_DIR || "./uploads",
  ),
  maxUploadBytes: Number(process.env.MAX_UPLOAD_MB || 25) * 1024 * 1024,
  reminderWindow: Number(process.env.REMINDER_WINDOW_MINUTES || 15),
  timezone:
    process.env.TIMEZONE ||
    Intl.DateTimeFormat().resolvedOptions().timeZone ||
    "UTC",
  metaAppSecret: process.env.META_APP_SECRET || "",
  // File storage: Cloudinary when these are set, otherwise inside MongoDB (GridFS).
  cloudinary: (() => {
    let cloud = process.env.CLOUDINARY_CLOUD_NAME || "";
    let key = process.env.CLOUDINARY_API_KEY || "";
    let secret = process.env.CLOUDINARY_API_SECRET || "";
    // also accepts the single CLOUDINARY_URL=cloudinary://<key>:<secret>@<cloud> from the Cloudinary dashboard
    const m = /^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/.exec(
      (process.env.CLOUDINARY_URL || "").trim(),
    );
    if (m) [, key, secret, cloud] = m;
    return {
      enabled: !!(cloud && key && secret),
      cloud: cloud.trim(),
      key: key.trim(),
      secret: secret.trim(),
      folder: (process.env.CLOUDINARY_FOLDER || "aucwin-crm").replace(
        /^\/+|\/+$/g,
        "",
      ),
      apiBase: (
        process.env.CLOUDINARY_API_BASE || "https://api.cloudinary.com/v1_1"
      ).replace(/\/$/, ""),
    };
  })(),
  smtp: {
    host: process.env.SMTP_HOST || "",
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || "false") === "true",
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    from: process.env.MAIL_FROM || "AucWin CRM <no-reply@example.com>",
  },
  owner: {
    email: String(process.env.OWNER_EMAIL || "")
      .trim()
      .toLowerCase(),
    password: String(process.env.OWNER_PASSWORD || ""),
    name: process.env.OWNER_NAME || "Owner",
  },
  geminiApiKey: process.env.GEMINI_API_KEY || process.env.AI_API_KEY || "",
  groqApiKey: process.env.GROQ_API_KEY || "",
  huggingfaceApiKey: process.env.HUGGINGFACE_API_KEY || "",
  aiProvider: process.env.AI_PROVIDER || "huggingface",
  aiModel: process.env.AI_MODEL || "mistralai/Mistral-7B-Instruct-v0.2",
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
  googleRefreshToken: process.env.GOOGLE_REFRESH_TOKEN || "",
  // CoreCase Integration (original - Move to CoreCase button when contract signed)
  corecase: {
    apiUrl: (process.env.CORECASE_API_URL || "").replace(/\/$/, ""),
    integrationSecret: process.env.CORECASE_INTEGRATION_SECRET || "",
  },
  // CoreCase Book Integration (NEW - automatic invoice sending when contract sent)
  corecaseBook: {
    apiUrl: (process.env.CORECASEBOOK_API_URL || "").replace(/\/$/, ""),
    apiKey: process.env.CORECASEBOOK_API_KEY || "",
    enabled: !!(
      process.env.CORECASEBOOK_API_URL && process.env.CORECASEBOOK_API_KEY
    ),
  },
};

if (!config.jwtSecret || config.jwtSecret.startsWith("CHANGE_ME")) {
  if (config.env === "production") {
    console.error("FATAL: set JWT_SECRET in .env to a long random string.");
    process.exit(1);
  }
  config.jwtSecret = "dev-only-insecure-secret";
  console.warn(
    "WARNING: JWT_SECRET not set — using an insecure development secret.",
  );
}

export default config;
