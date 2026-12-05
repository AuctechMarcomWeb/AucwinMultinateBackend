/**
 * PlatformUser - Main DB model for platform/super admins
 * These users manage all workspaces and don't belong to any single workspace
 */
import mongoose from 'mongoose';
import { Schema, baseOptions } from './base.js';

const platformUserSchema = new Schema(
  {
    email:            { type: String, required: true, unique: true, lowercase: true, trim: true },
    password_hash:    { type: String, required: true },
    full_name:        { type: String, default: '', trim: true },
    phone:            { type: String, default: null, trim: true },
    role:             { type: String, enum: ['platform_admin', 'platform_owner'], default: 'platform_admin' },
    is_active:        { type: Boolean, default: true },
    is_owner:         { type: Boolean, default: false },
    avatar_url:       { type: String, default: null, trim: true },
    token_version:    { type: Number, default: 0 },
    reset_token_hash: { type: String, default: null },
    reset_expires:    { type: Date, default: null },
  },
  baseOptions(),
);

platformUserSchema.index({ email: 1 });
platformUserSchema.index({ role: 1 });

export default mongoose.model('PlatformUser', platformUserSchema);
