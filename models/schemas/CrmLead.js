/**
 * CrmLead — Platform-level model (Main DB).
 * Stores leads/registrations of businesses that want to use the CRM software.
 * These are NOT tenant users — they are potential CRM customers.
 */
import mongoose from 'mongoose';
import { Schema, baseOptions } from './base.js';

const crmLeadSchema = new Schema(
  {
    /* ── Contact Info ─────────────────────────────── */
    full_name:    { type: String, required: true, trim: true },
    email:        { type: String, required: true, lowercase: true, trim: true },
    phone:        { type: String, default: null, trim: true },
    company_name: { type: String, default: null, trim: true },
    designation:  { type: String, default: null, trim: true },

    /* ── Lead Details ─────────────────────────────── */
    source: {
      type: String,
      enum: ['website', 'referral', 'social_media', 'facebook', 'phone', 'walk_in', 'advertisement', 'other'],
      default: 'website',
    },
    message:      { type: String, default: null, trim: true },   // inquiry message
    team_size:    { type: Number, default: null },                 // how many people in company
    software_interest: {
      type: [String],
      enum: ['crm', 'hr', 'school'],
      default: ['crm'],
    },

    /* ── Status & Follow-up ───────────────────────── */
    status: {
      type: String,
      enum: ['new', 'contacted', 'demo_scheduled', 'demo_done', 'converted', 'lost', 'junk'],
      default: 'new',
      index: true,
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium',
    },
    notes:        { type: String, default: null, trim: true },     // internal notes by owner
    next_followup: { type: Date, default: null },

    /* ── Conversion ───────────────────────────────── */
    is_converted:   { type: Boolean, default: false },
    workspace_id:   { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null }, // set when converted
    converted_at:   { type: Date, default: null },

    /* ── Free Trial ───────────────────────────────── */
    trial_requested: { type: Boolean, default: false },
    trial_expires:   { type: Date, default: null },
  },
  baseOptions(),
);

crmLeadSchema.index({ email: 1 });
crmLeadSchema.index({ status: 1, created_at: -1 });
crmLeadSchema.index({ is_converted: 1 });

export default mongoose.model('CrmLead', crmLeadSchema);
