/**
 * Email Registry Utilities
 * 
 * Helper functions for email validation and registration across workspaces
 */

import EmailRegistry from '../models/schemas/EmailRegistry.js';
import Workspace from '../models/schemas/Workspace.js';

/**
 * Check if email is available (not registered to any workspace)
 * @param {string} email - Email to check
 * @returns {Promise<{available: boolean, workspace?: object}>}
 */
export async function checkEmailAvailability(email) {
  const normalizedEmail = email.toLowerCase().trim();
  
  const existing = await EmailRegistry.findOne({ 
    email: normalizedEmail,
    is_active: true 
  }).populate('workspace_id', 'name subdomain logo software');
  
  if (existing) {
    return {
      available: false,
      workspace: {
        name: existing.workspace_id?.name || 'Unknown',
        subdomain: existing.subdomain,
        software: existing.software,
        registered_at: existing.registered_at
      }
    };
  }
  
  return { available: true };
}

/**
 * Register a new email to a workspace
 * @param {object} data - Registration data
 * @returns {Promise<object>} Created registry entry
 * @throws {Error} If email is already taken
 */
export async function registerEmail(data) {
  const { email, workspace_id, subdomain, software, user_id, full_name, role } = data;
  
  const normalizedEmail = email.toLowerCase().trim();
  
  // Check if already taken
  const check = await checkEmailAvailability(normalizedEmail);
  if (!check.available) {
    throw new Error(
      `Email ${normalizedEmail} is already registered to ${check.workspace.name} (${check.workspace.subdomain}). ` +
      `Each email can only be used by one company.`
    );
  }
  
  // Create new entry
  return await EmailRegistry.create({
    email: normalizedEmail,
    workspace_id,
    subdomain,
    software: software || 'crm',
    user_id: user_id ? String(user_id) : null,
    full_name,
    role,
    is_active: true,
    registered_at: new Date()
  });
}

/**
 * Update email registration (e.g., when user role changes)
 * @param {string} email - Email to update
 * @param {object} updateData - Data to update
 * @returns {Promise<object>} Updated registry entry
 */
export async function updateEmailRegistry(email, updateData) {
  const normalizedEmail = email.toLowerCase().trim();
  
  return await EmailRegistry.findOneAndUpdate(
    { email: normalizedEmail },
    updateData,
    { new: true }
  );
}

/**
 * Deactivate email (when user is deactivated or deleted)
 * @param {string} email - Email to deactivate
 * @returns {Promise<object>} Updated registry entry
 */
export async function deactivateEmail(email) {
  const normalizedEmail = email.toLowerCase().trim();
  
  return await EmailRegistry.findOneAndUpdate(
    { email: normalizedEmail },
    { is_active: false },
    { new: true }
  );
}

/**
 * Reactivate email (when user is reactivated)
 * @param {string} email - Email to reactivate
 * @param {object} workspaceData - Workspace information
 * @returns {Promise<object>} Updated registry entry
 */
export async function reactivateEmail(email, workspaceData) {
  const normalizedEmail = email.toLowerCase().trim();
  
  const { workspace_id, subdomain, software, user_id, full_name, role } = workspaceData;
  
  return await EmailRegistry.findOneAndUpdate(
    { email: normalizedEmail },
    {
      is_active: true,
      workspace_id,
      subdomain,
      software,
      user_id: user_id ? String(user_id) : null,
      full_name,
      role,
      registered_at: new Date()
    },
    { new: true, upsert: true }
  );
}

/**
 * Change email (transfer from old to new)
 * @param {string} oldEmail - Current email
 * @param {string} newEmail - New email
 * @param {object} workspaceData - Workspace information
 * @returns {Promise<{old: object, new: object}>}
 * @throws {Error} If new email is already taken
 */
export async function changeEmail(oldEmail, newEmail, workspaceData) {
  const normalizedOldEmail = oldEmail.toLowerCase().trim();
  const normalizedNewEmail = newEmail.toLowerCase().trim();
  
  // Check if new email is available
  const check = await checkEmailAvailability(normalizedNewEmail);
  if (!check.available) {
    throw new Error(
      `Email ${normalizedNewEmail} is already registered to ${check.workspace.name}. ` +
      `Please choose a different email.`
    );
  }
  
  // Deactivate old email
  const oldEntry = await deactivateEmail(normalizedOldEmail);
  
  // Register new email
  const newEntry = await registerEmail({
    email: normalizedNewEmail,
    ...workspaceData
  });
  
  return { old: oldEntry, new: newEntry };
}

/**
 * Transfer email ownership to different workspace (admin only)
 * @param {string} email - Email to transfer
 * @param {string} newWorkspaceId - Target workspace ID
 * @returns {Promise<object>} Updated registry entry
 */
export async function transferEmailOwnership(email, newWorkspaceId) {
  const normalizedEmail = email.toLowerCase().trim();
  
  const workspace = await Workspace.findById(newWorkspaceId).select('subdomain software');
  if (!workspace) {
    throw new Error('Target workspace not found');
  }
  
  return await EmailRegistry.findOneAndUpdate(
    { email: normalizedEmail },
    {
      workspace_id: newWorkspaceId,
      subdomain: workspace.subdomain,
      software: workspace.software || 'crm',
      user_id: null, // Clear user_id as it's from different DB
      registered_at: new Date()
    },
    { new: true }
  );
}

/**
 * Get all emails for a workspace
 * @param {string} workspaceId - Workspace ID
 * @returns {Promise<Array>} List of emails
 */
export async function getWorkspaceEmails(workspaceId) {
  return await EmailRegistry.find({
    workspace_id: workspaceId,
    is_active: true
  }).select('email full_name role registered_at');
}

/**
 * Get workspace info for an email
 * @param {string} email - Email to lookup
 * @returns {Promise<object|null>} Workspace info or null
 */
export async function getWorkspaceForEmail(email) {
  const normalizedEmail = email.toLowerCase().trim();
  
  const entry = await EmailRegistry.findOne({
    email: normalizedEmail,
    is_active: true
  }).populate('workspace_id', 'name subdomain logo software');
  
  if (!entry) return null;
  
  return {
    email: entry.email,
    workspace: {
      id: entry.workspace_id._id,
      name: entry.workspace_id.name,
      subdomain: entry.subdomain,
      software: entry.software,
      logo: entry.workspace_id.logo
    },
    user: {
      full_name: entry.full_name,
      role: entry.role
    },
    registered_at: entry.registered_at
  };
}

/**
 * Validate email format
 * @param {string} email - Email to validate
 * @returns {boolean} True if valid
 */
export function isValidEmail(email) {
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return EMAIL_RE.test(email);
}

/**
 * Get formatted error message for duplicate email
 * @param {string} email - Email that's taken
 * @returns {Promise<string>} Error message
 */
export async function getDuplicateEmailError(email) {
  const check = await checkEmailAvailability(email);
  if (check.available) {
    return null;
  }
  
  return `This email is already registered to ${check.workspace.name}. Each email can only be used by one company. Please use a different email address.`;
}
