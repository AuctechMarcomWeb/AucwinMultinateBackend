import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import config from '../config/index.js';
import { getUserModel } from '../models/tenant/User.model.js';
import Workspace        from '../models/schemas/Workspace.js';
import PlatformUser     from '../models/schemas/PlatformUser.js';
import { signToken }    from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { apiResponse }  from '../utils/apiResponse.js';
import { apiError }     from '../utils/apiError.js';
import { idParam, json } from '../utils/http.js';
import { sendMail }     from '../utils/mail.js';

const loginHits = new Map();
function tooManyAttempts(key, max = 10, windowMs = 15 * 60_000) {
  const now = Date.now();
  const arr = (loginHits.get(key) || []).filter((t) => now - t < windowMs);
  arr.push(now);
  loginHits.set(key, arr);
  return arr.length > max;
}

// GET /api/auth/me
export const getMe = asyncHandler(async (req, res) => {
  // If this is a platform user (from mainAuth middleware)
  if (req.isPlatformUser) {
    const user = await PlatformUser.findById(req.user._id);
    return res.json(new apiResponse(200, json(user)));
  }
  
  // Regular workspace user
  const User = getUserModel(req.db);
  const user = await User.findById(req.user._id).populate({ path: 'department', select: 'name' });
  
  // Add workspace info (logo, name, subdomain)
  let workspaceInfo = null;
  if (req.workspace) {
    const workspace = await Workspace.findById(req.workspace._id)
      .select('name logo subdomain software')
      .lean();
    if (workspace) {
      workspaceInfo = {
        name: workspace.name,
        logo: workspace.logo,
        subdomain: workspace.subdomain,
        software: workspace.software
      };
    }
  }
  
  const userData = json(user);
  if (workspaceInfo) {
    userData.workspace = workspaceInfo;
  }
  
  res.json(new apiResponse(200, userData));
});

// POST /api/auth/login  { email, password }
export const login = asyncHandler(async (req, res) => {
  const email    = String(req.body.email    || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!email || !password) return apiError(res, 400, false, 'Email and password are required.');
  if (tooManyAttempts(`${req.ip}:${email}`)) return apiError(res, 429, false, 'Too many attempts. Wait a few minutes and try again.');

  // Check if this is a platform admin login (no workspace context OR x-workspace-id: 'platform')
  const workspaceId = req.headers['x-workspace-id'];
  if (!req.db || workspaceId === 'platform') {
    // Try platform user login
    const platformUser = await PlatformUser.findOne({ email });
    if (platformUser && (await bcrypt.compare(password, platformUser.password_hash))) {
      if (!platformUser.is_active) {
        return apiError(res, 403, false, 'Your account has been deactivated. Contact your administrator.');
      }
      const profile = await PlatformUser.findById(platformUser._id);
      return res.json(new apiResponse(200, { token: signToken(platformUser), user: json(profile) }, 'Login successful'));
    }
    
    // If no workspace and platform user not found
    if (!req.db) {
      return apiError(res, 401, false, 'Invalid login credentials');
    }
  }

  // Regular workspace user login
  const User = getUserModel(req.db);
  const user = await User.findOne({ email });
  if (!user || !(await bcrypt.compare(password, user.password_hash))) return apiError(res, 401, false, 'Invalid login credentials');
  if (!user.is_active) return apiError(res, 403, false, 'Your account has been deactivated. Contact your administrator.');
  if (user.workspace_id) {
    const ws = await Workspace.findById(user.workspace_id).select('is_active').lean();
    if (ws && ws.is_active === false) return apiError(res, 403, false, "This workspace's access has been suspended.");
  }
  const profile = await User.findById(user._id).populate({ path: 'department', select: 'name' });
  res.json(new apiResponse(200, { token: signToken(user), user: json(profile) }, 'Login successful'));
});

// POST /api/auth/impersonate  { user_id }  — super_admin only
export const impersonate = asyncHandler(async (req, res) => {
  const User = getUserModel(req.db);
  const me = req.user;
  if (me.role !== 'super_admin' && me.is_owner !== true) return apiError(res, 403, false, 'Only a super admin can use Login as.');
  const target = await User.findById(idParam(req.body.user_id));
  if (!target || String(target.workspace_id) !== String(me.workspace_id)) return apiError(res, 400, false, 'User not found.');
  if (String(target._id) === String(me._id)) return apiError(res, 400, false, 'You are already signed in as yourself.');
  if (!target.is_active) return apiError(res, 400, false, 'That account is deactivated — reactivate it first.');
  const profile = await User.findById(target._id).populate({ path: 'department', select: 'name' });
  res.json(new apiResponse(200, { token: signToken(target), user: json(profile) }));
});

// POST /api/auth/password  { current_password, password }
export const changePassword = asyncHandler(async (req, res) => {
  const pw = String(req.body.password || '');
  if (pw.length < 8)   return apiError(res, 400, false, 'Password must be at least 8 characters');
  if (pw.length > 128) return apiError(res, 400, false, 'Password is too long');
  if (req.body.current_password !== undefined) {
    const current = String(req.body.current_password || '');
    if (!(await bcrypt.compare(current, req.user.password_hash))) return apiError(res, 400, false, 'Your current password is not correct.');
    if (current === pw) return apiError(res, 400, false, 'The new password must be different from the current one.');
  }
  const User = getUserModel(req.db);
  req.user.password_hash  = await bcrypt.hash(pw, 10);
  req.user.token_version  = (req.user.token_version || 0) + 1;
  await req.user.save();
  res.json(new apiResponse(200, { token: signToken(req.user) }));
});

// POST /api/auth/forgot  { email }
export const forgotPassword = asyncHandler(async (req, res) => {
  if (!req.db) return apiError(res, 400, false, 'Workspace not found. Send x-workspace-id header.');
  const User  = getUserModel(req.db);
  const email = String(req.body.email || '').trim().toLowerCase();
  if (tooManyAttempts(`forgot:${req.ip}`, 5, 15 * 60_000)) return apiError(res, 429, false, 'Too many requests. Try again later.');
  const user = email ? await User.findOne({ email, is_active: true }) : null;
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    user.reset_token_hash = crypto.createHash('sha256').update(token).digest('hex');
    user.reset_expires    = new Date(Date.now() + 60 * 60_000);
    await user.save();
    const link = `${config.webAppUrl}/reset-password?token=${token}`;
    await sendMail({ to: user.email, subject: 'Reset your AucWin CRM password', text: `Hi ${user.full_name || ''},\n\nUse this link (valid 1 hour):\n${link}`, html: `<p>Hi ${user.full_name || ''},</p><p><a href="${link}">${link}</a></p>` }).catch((e) => console.error('[mail]', e.message));
  }
  res.json(new apiResponse(200, null, 'If this email exists, a reset link was sent.'));
});

// POST /api/auth/reset  { token, password }
export const resetPassword = asyncHandler(async (req, res) => {
  if (!req.db) return apiError(res, 400, false, 'Workspace not found. Send x-workspace-id header.');
  const User = getUserModel(req.db);
  const token = String(req.body.token    || '');
  const pw    = String(req.body.password || '');
  if (pw.length < 8) return apiError(res, 400, false, 'Password must be at least 8 characters');
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  const user = await User.findOne({ reset_token_hash: hash, reset_expires: { $gt: new Date() } });
  if (!user) return apiError(res, 400, false, 'This reset link is invalid or has expired. Ask for a new one.');
  user.password_hash    = await bcrypt.hash(pw, 10);
  user.reset_token_hash = null;
  user.reset_expires    = null;
  user.token_version    = (user.token_version || 0) + 1;
  await user.save();
  res.json(new apiResponse(200, null, 'Password reset successfully'));
});

// POST /api/auth/push-token  { token }
export const addPushToken = asyncHandler(async (req, res) => {
  const t = String(req.body.token || '');
  if (!t) return apiError(res, 400, false, 'token required');
  const User = getUserModel(req.db);
  await User.updateOne({ _id: req.user._id }, { $addToSet: { push_tokens: t } });
  res.json(new apiResponse(200, null, 'Push token added'));
});

// DELETE /api/auth/push-token  { token }
export const removePushToken = asyncHandler(async (req, res) => {
  const t = String(req.body?.token || req.query.token || '');
  const User = getUserModel(req.db);
  await User.updateOne({ _id: req.user._id }, { $pull: { push_tokens: t } });
  res.json(new apiResponse(200, null, 'Push token removed'));
});
