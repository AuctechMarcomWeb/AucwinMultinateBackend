/**
 * Workspace — Main DB model (one record per company + software).
 * Stored in the central MongoDB (MONGODB_URI), not in a workspace-specific DB.
 *
 * One company (subdomain) can run MULTIPLE softwares — CRM, HR, School —
 * each gets its own Workspace record AND its own dedicated MongoDB database:
 *
 *   acme + crm    →  acme_crm
 *   acme + hr     →  acme_hr
 *   acme + school →  acme_school
 */
import mongoose from "mongoose";
import { Schema, baseOptions } from "./base.js";

const workspaceSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    subdomain: { type: String, required: true, lowercase: true, trim: true },
    dbUri: { type: String, required: true },
    is_active: { type: Boolean, default: true },
    logo: { type: String, default: null }, // uploaded image URL

    /* Which product this workspace runs */
    software: {
      type: String,
      enum: ["crm", "hr", "school"],
      default: "crm",
      index: true,
    },

    /* Admin credentials - stored for display purposes only */
    admin_email: { type: String, default: null },
    admin_password: { type: String, default: null }, // Plain text - for display only

    /* Additional company/admin details */
    email: { type: String, default: null, trim: true },
    full_name: { type: String, default: null, trim: true },
    phone: { type: String, default: null, trim: true },
    address: { type: String, default: null, trim: true },
    website: { type: String, default: null, trim: true },

    /* Per-workspace SMTP (optional — falls back to global .env SMTP) */
    smtp: {
      host: { type: String, default: "", trim: true },
      port: { type: Number, default: 587 },
      secure: { type: Boolean, default: false },
      user: { type: String, default: "", trim: true },
      pass: { type: String, default: "", trim: true },
      from: { type: String, default: "", trim: true },
    },

    /* Per-workspace Google Calendar / Meet settings (optional) */
    google_calendar: {
      client_id: { type: String, default: "", trim: true },
      client_secret: { type: String, default: "", trim: true },
      refresh_token: { type: String, default: "", trim: true },
      enabled: { type: Boolean, default: false },
    },
  },
  baseOptions(),
);

/* Real unique pair: same subdomain allowed once PER software */
workspaceSchema.index({ subdomain: 1, software: 1 }, { unique: true });

export default mongoose.model("Workspace", workspaceSchema);
