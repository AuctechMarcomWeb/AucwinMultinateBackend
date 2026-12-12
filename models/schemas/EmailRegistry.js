/**
 * EmailRegistry - Central tracking of all emails across workspaces
 * 
 * Purpose: Prevent duplicate emails across different companies/workspaces
 * Stored in: Central MongoDB (MONGODB_URI), not in workspace-specific DBs
 * 
 * This ensures one email = one company only
 */
import mongoose from 'mongoose';
import { Schema, baseOptions } from './base.js';

const emailRegistrySchema = new Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true
    },
    
    workspace_id: {
      type: Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true
    },
    
    subdomain: {
      type: String,
      required: true,
      lowercase: true,
      trim: true
    },
    
    software: {
      type: String,
      enum: ['crm', 'hr', 'school'],
      required: true
    },
    
    user_id: {
      type: String, // ID from workspace DB (stored as string)
      default: null
    },
    
    full_name: {
      type: String,
      default: null
    },
    
    role: {
      type: String,
      default: null
    },
    
    is_active: {
      type: Boolean,
      default: true,
      index: true
    },
    
    registered_at: {
      type: Date,
      default: Date.now
    }
  },
  baseOptions()
);

// Compound index for faster lookups
emailRegistrySchema.index({ email: 1, is_active: 1 });
emailRegistrySchema.index({ workspace_id: 1, is_active: 1 });

// Static methods

/**
 * Check if email is already registered
 */
emailRegistrySchema.statics.isEmailTaken = async function(email) {
  const existing = await this.findOne({ 
    email: email.toLowerCase().trim(),
    is_active: true 
  });
  return !!existing;
};

/**
 * Get workspace info for an email
 */
emailRegistrySchema.statics.getWorkspaceForEmail = async function(email) {
  return await this.findOne({ 
    email: email.toLowerCase().trim(),
    is_active: true 
  }).populate('workspace_id', 'name subdomain logo software');
};

/**
 * Register a new email
 */
emailRegistrySchema.statics.registerEmail = async function(emailData) {
  const { email, workspace_id, subdomain, software, user_id, full_name, role } = emailData;
  
  // Check if already exists
  const existing = await this.findOne({ email: email.toLowerCase().trim() });
  if (existing) {
    if (existing.is_active) {
      throw new Error(`Email ${email} is already registered to ${existing.subdomain}`);
    } else {
      // Reactivate if previously deactivated
      existing.is_active = true;
      existing.workspace_id = workspace_id;
      existing.subdomain = subdomain;
      existing.software = software;
      existing.user_id = user_id;
      existing.full_name = full_name;
      existing.role = role;
      await existing.save();
      return existing;
    }
  }
  
  // Create new entry
  return await this.create({
    email: email.toLowerCase().trim(),
    workspace_id,
    subdomain,
    software,
    user_id,
    full_name,
    role,
    is_active: true
  });
};

/**
 * Deactivate email (soft delete)
 */
emailRegistrySchema.statics.deactivateEmail = async function(email) {
  return await this.findOneAndUpdate(
    { email: email.toLowerCase().trim() },
    { is_active: false },
    { new: true }
  );
};

/**
 * Update email registration info
 */
emailRegistrySchema.statics.updateEmail = async function(email, updateData) {
  return await this.findOneAndUpdate(
    { email: email.toLowerCase().trim() },
    updateData,
    { new: true }
  );
};

/**
 * Get all emails for a workspace
 */
emailRegistrySchema.statics.getWorkspaceEmails = async function(workspace_id) {
  return await this.find({ 
    workspace_id,
    is_active: true 
  }).select('email full_name role');
};

/**
 * Transfer email to different workspace (admin only)
 */
emailRegistrySchema.statics.transferEmail = async function(email, newWorkspaceId, newSubdomain, newSoftware) {
  return await this.findOneAndUpdate(
    { email: email.toLowerCase().trim() },
    { 
      workspace_id: newWorkspaceId,
      subdomain: newSubdomain,
      software: newSoftware,
      user_id: null, // Clear user_id as it's from different DB
      registered_at: new Date()
    },
    { new: true }
  );
};

export default mongoose.model('EmailRegistry', emailRegistrySchema);
