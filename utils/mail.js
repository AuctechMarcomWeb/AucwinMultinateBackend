import nodemailer from "nodemailer";
import config from "../config/index.js";

/* ── Global transport (from .env SMTP) ──────────────────────────── */
let globalTransport = null;
function getGlobalTransport() {
  if (!config.smtp.host) return null;
  if (!globalTransport) {
    globalTransport = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: config.smtp.user
        ? { user: config.smtp.user, pass: config.smtp.pass }
        : undefined,
    });
  }
  return globalTransport;
}

/* ── Per-workspace transport cache ──────────────────────────────── */
const wsTransportCache = new Map();

function getWorkspaceTransport(smtpConfig) {
  if (!smtpConfig || !smtpConfig.host) return null;

  const cacheKey = `${smtpConfig.host}:${smtpConfig.port}:${smtpConfig.user}`;
  if (wsTransportCache.has(cacheKey)) return wsTransportCache.get(cacheKey);

  const transport = nodemailer.createTransport({
    host: smtpConfig.host,
    port: smtpConfig.port || 587,
    secure: smtpConfig.secure || false,
    auth: smtpConfig.user
      ? { user: smtpConfig.user, pass: smtpConfig.pass }
      : undefined,
  });

  wsTransportCache.set(cacheKey, transport);
  return transport;
}

/* ── Send using global SMTP (.env) ──────────────────────────────── */
export async function sendMail({ to, subject, text, html }) {
  const t = getGlobalTransport();
  if (!t) {
    console.log(
      `\n[mail] SMTP not configured — email to ${to}\nSubject: ${subject}\n${text}\n`,
    );
    return { logged: true };
  }
  return t.sendMail({ from: config.smtp.from, to, subject, text, html });
}

/* ── Send using workspace SMTP (falls back to global) ───────────── */
export async function sendWorkspaceMail({
  to,
  subject,
  text,
  html,
  workspaceSmtp,
}) {
  // Try workspace-specific SMTP first
  const wsTransport = getWorkspaceTransport(workspaceSmtp);
  if (wsTransport) {
    const from = workspaceSmtp.from || config.smtp.from;
    return wsTransport.sendMail({ from, to, subject, text, html });
  }

  // Fall back to global SMTP
  return sendMail({ to, subject, text, html });
}
