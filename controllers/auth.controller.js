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
import { getTenantDB }  from '../utils/dbManager.js';
import { registerWorkspaceModels } from '../utils/registerWorkspaceModels.js';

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
  
  console.log('🔐 Login attempt:', { 
    email, 
    hasPassword: !!password,
    workspaceHeader: req.headers['x-workspace-id'],
    hasDb: !!req.db,
    workspace: req.workspace?.subdomain 
  });
  
  if (!email || !password) return apiError(res, 400, false, 'Email and password are required.');
  if (tooManyAttempts(`${req.ip}:${email}`)) return apiError(res, 429, false, 'Too many attempts. Wait a few minutes and try again.');

  // Check if this is a platform admin login (no workspace context OR x-workspace-id: 'platform')
  const workspaceId = req.headers['x-workspace-id'];
  if (!req.db || workspaceId === 'platform') {
    console.log('🔍 Checking platform user...');
    // Try platform user login
    const platformUser = await PlatformUser.findOne({ email });
    if (platformUser && (await bcrypt.compare(password, platformUser.password_hash))) {
      if (!platformUser.is_active) {
        return apiError(res, 403, false, 'Your account has been deactivated. Contact your administrator.');
      }
      const profile = await PlatformUser.findById(platformUser._id);
      console.log('✅ Platform user login successful');
      return res.json(new apiResponse(200, { token: signToken(platformUser), user: json(profile) }, 'Login successful'));
    }
    
    // If no workspace and platform user not found
    if (!req.db) {
      console.log('❌ No workspace context and not a platform user');
      return apiError(res, 401, false, 'Invalid login credentials');
    }
  }

  // Regular workspace user login
  console.log('🔍 Checking workspace user...');
  const User = getUserModel(req.db);
  const user = await User.findOne({ email });
  
  if (!user) {
    console.log('❌ User not found in workspace:', req.workspace?.subdomain);
    return apiError(res, 401, false, 'Invalid login credentials');
  }
  
  const passwordMatch = await bcrypt.compare(password, user.password_hash);
  console.log('🔑 Password match:', passwordMatch);
  
  if (!passwordMatch) {
    console.log('❌ Password incorrect for:', email);
    return apiError(res, 401, false, 'Invalid login credentials');
  }
  
  if (!user.is_active) {
    console.log('❌ User is inactive:', email);
    return apiError(res, 403, false, 'Your account has been deactivated. Contact your administrator.');
  }
  
  if (user.workspace_id) {
    const ws = await Workspace.findById(user.workspace_id).select('is_active').lean();
    if (ws && ws.is_active === false) return apiError(res, 403, false, "This workspace's access has been suspended.");
  }
  
  const profile = await User.findById(user._id).populate({ path: 'department', select: 'name' });
  console.log('✅ Workspace user login successful:', email);
  res.json(new apiResponse(200, { token: signToken(user), user: json(profile) }, 'Login successful'));
});

// POST /api/auth/check-email-availability  { email }  — Check if email is available (for registration)
export const checkEmailAvailability = asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  
  if (!email) {
    return apiError(res, 400, false, 'Email is required.');
  }
  
  // Basic email validation
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return apiError(res, 400, false, 'Invalid email format.');
  }

  // Rate limiting protection (20 checks per minute per IP)
  if (tooManyAttempts(`email-check:${req.ip}`, 20, 60_000)) {
    return apiError(res, 429, false, 'Too many requests. Please wait a minute.');
  }

  const existsIn = []; // Array of workspaces where email already exists
  const startTime = Date.now();
  
  // Step 1: Check platform users
  try {
    const platformUser = await PlatformUser.findOne({ email }).select('email').lean();
    if (platformUser) {
      existsIn.push({
        workspace: 'Platform Admin',
        subdomain: 'platform'
      });
    }
  } catch (err) {
    console.error('Platform user check failed:', err);
  }
  
  // Step 2: Search across all active workspaces
  const workspaces = await Workspace.find({ is_active: true })
    .select('_id subdomain name software dbUri')
    .lean();
  
  // Check workspaces with timeout protection
  for (const workspace of workspaces) {
    try {
      if (!workspace.dbUri) continue;
      
      const db = await getTenantDB(workspace.dbUri);
      if (!db) continue;
      
      registerWorkspaceModels(db, workspace.software || 'crm');
      const User = getUserModel(db);
      
      // Add timeout to prevent hanging on slow databases
      const user = await Promise.race([
        User.findOne({ email }).select('email').lean(),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Timeout')), 3000)
        )
      ]).catch(err => {
        console.error(`Workspace ${workspace.subdomain} check failed:`, err.message);
        return null;
      });
      
      if (user) {
        existsIn.push({
          workspace: workspace.name,
          subdomain: workspace.subdomain
        });
      }
    } catch (err) {
      console.error(`Error checking workspace ${workspace.subdomain}:`, err);
    }
  }

  const duration = Date.now() - startTime;
  
  // Log slow checks for monitoring
  if (duration > 1000) {
    console.warn(`⚠️ Slow email check: ${email} took ${duration}ms`);
  } else {
    console.log(`✅ Email check completed in ${duration}ms`);
  }

  // Return result
  if (existsIn.length === 0) {
    return res.json(new apiResponse(200, {
      available: true,
      message: 'Email is available'
    }));
  } else {
    return res.json(new apiResponse(200, {
      available: false,
      existsIn: existsIn,
      message: `Email already registered in ${existsIn.length} workspace${existsIn.length > 1 ? 's' : ''}`
    }));
  }
});

// POST /api/auth/check-email  { email }  — Find which workspace this email belongs to
export const checkEmail = asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  
  if (!email) {
    return apiError(res, 400, false, 'Email is required.');
  }
  
  // Basic email validation
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return apiError(res, 400, false, 'Invalid email format.');
  }

  // Step 1: Check if this is a platform admin
  const platformUser = await PlatformUser.findOne({ email }).select('email full_name').lean();
  if (platformUser) {
    return res.json(new apiResponse(200, {
      found: true,
      multipleWorkspaces: false,
      workspace: {
        subdomain: 'platform',
        name: 'Platform Admin',
        logo: null,
        software: 'Admin Panel'
      },
      user: {
        email: platformUser.email,
        name: platformUser.full_name
      }
    }));
  }

  // Step 2: Search across all active workspaces
  const workspaces = await Workspace.find({ is_active: true })
    .select('_id subdomain name logo software dbUri')
    .lean();
  
  const foundWorkspaces = []; // Store all workspaces where user exists
  
  for (const workspace of workspaces) {
    try {
      // Connect to this workspace's database
      if (!workspace.dbUri) {
        console.warn(`Workspace ${workspace.subdomain} has no dbUri, skipping`);
        continue;
      }
      
      const db = await getTenantDB(workspace.dbUri);
      if (!db) {
        console.warn(`Failed to connect to workspace ${workspace.subdomain}`);
        continue;
      }
      
      registerWorkspaceModels(db, workspace.software || 'crm');
      const User = getUserModel(db);
      
      const user = await User.findOne({ email })
        .select('email full_name is_active role')
        .lean();
      
      if (user) {
        // Found the user in this workspace!
        if (user.is_active) {
          foundWorkspaces.push({
            workspace: {
              subdomain: workspace.subdomain,
              name: workspace.name,
              logo: workspace.logo,
              software: workspace.software
            },
            user: {
              email: user.email,
              name: user.full_name,
              role: user.role
            }
          });
        }
      }
    } catch (err) {
      console.error(`Error checking workspace ${workspace.subdomain}:`, err);
    }
  }

  // Check results
  if (foundWorkspaces.length === 0) {
    return res.json(new apiResponse(200, {
      found: false,
      message: 'No account found with this email'
    }));
  }
  
  if (foundWorkspaces.length === 1) {
    // Single workspace - return directly
    return res.json(new apiResponse(200, {
      found: true,
      multipleWorkspaces: false,
      ...foundWorkspaces[0]
    }));
  }
  
  // Multiple workspaces - return all options
  return res.json(new apiResponse(200, {
    found: true,
    multipleWorkspaces: true,
    workspaces: foundWorkspaces
  }));
});

// POST /api/auth/login-auto  { email, password }  — Auto-detect workspace from email
export const loginAuto = asyncHandler(async (req, res) => {
  const email    = String(req.body.email    || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  
  if (!email || !password) {
    return apiError(res, 400, false, 'Email and password are required.');
  }
  
  if (tooManyAttempts(`${req.ip}:${email}`)) {
    return apiError(res, 429, false, 'Too many attempts. Wait a few minutes and try again.');
  }

  // Step 1: Check if this is a platform admin
  const platformUser = await PlatformUser.findOne({ email });
  if (platformUser && (await bcrypt.compare(password, platformUser.password_hash))) {
    if (!platformUser.is_active) {
      return apiError(res, 403, false, 'Your account has been deactivated.');
    }
    const profile = await PlatformUser.findById(platformUser._id);
    return res.json(new apiResponse(200, { 
      token: signToken(platformUser), 
      user: json(profile),
      workspace: { subdomain: 'platform', name: 'Platform Admin' }
    }, 'Login successful'));
  }

  // Step 2: Search across all workspaces for this email
  const workspaces = await Workspace.find({ is_active: true }).select('_id subdomain name logo software dbUri').lean();
  
  for (const workspace of workspaces) {
    try {
      // Connect to this workspace's database
      if (!workspace.dbUri) {
        console.warn(`Workspace ${workspace.subdomain} has no dbUri, skipping`);
        continue;
      }
      
      const db = await getTenantDB(workspace.dbUri);
      if (!db) {
        console.warn(`Failed to connect to workspace ${workspace.subdomain}`);
        continue;
      }
      
      registerWorkspaceModels(db, workspace.software || 'crm');
      const User = getUserModel(db);
      
      // Check if user exists in this workspace
      const user = await User.findOne({ email });
      
      if (user) {
        // Found the user! Now verify password
        if (await bcrypt.compare(password, user.password_hash)) {
          // Check if user is active
          if (!user.is_active) {
            return apiError(res, 403, false, 'Your account has been deactivated. Contact your administrator.');
          }
          
          // Get full profile with department
          const profile = await User.findById(user._id).populate({ path: 'department', select: 'name' });
          
          // Return success with workspace info
          return res.json(new apiResponse(200, { 
            token: signToken(user), 
            user: json(profile),
            workspace: {
              subdomain: workspace.subdomain,
              name: workspace.name,
              logo: workspace.logo,
              software: workspace.software
            }
          }, 'Login successful'));
        } else {
          // Email found but password wrong
          return apiError(res, 401, false, 'Invalid password');
        }
      }
    } catch (err) {
      console.error(`Error checking workspace ${workspace.subdomain}:`, err);
      // Continue to next workspace
    }
  }

  // Email not found in any workspace
  return apiError(res, 401, false, 'No account found with this email');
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
