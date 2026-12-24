import bcrypt from 'bcryptjs';
import PlatformUser from '../models/schemas/PlatformUser.js';
import { signToken } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { apiResponse } from '../utils/apiResponse.js';
import { apiError } from '../utils/apiError.js';
import { json } from '../utils/http.js';

const loginHits = new Map();
function tooManyAttempts(key, max = 10, windowMs = 15 * 60_000) {
  const now = Date.now();
  const arr = (loginHits.get(key) || []).filter((t) => now - t < windowMs);
  arr.push(now);
  loginHits.set(key, arr);
  return arr.length > max;
}

// POST /api/platform-auth/login  { email, password }
export const platformLogin = asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  if (!email || !password) {
    return apiError(res, 400, false, 'Email and password are required.');
  }

  if (tooManyAttempts(`${req.ip}:${email}`)) {
    return apiError(res, 429, false, 'Too many attempts. Wait a few minutes and try again.');
  }

  const platformUser = await PlatformUser.findOne({ email });

  if (!platformUser || !(await bcrypt.compare(password, platformUser.password_hash))) {
    return apiError(res, 401, false, 'Invalid login credentials');
  }

  if (!platformUser.is_active) {
    return apiError(res, 403, false, 'Your account has been deactivated. Contact your administrator.');
  }

  const profile = await PlatformUser.findById(platformUser._id);
  
  res.json(
    new apiResponse(
      200,
      { token: signToken(platformUser), user: json(profile) },
      'Login successful'
    )
  );
});

// GET /api/platform-auth/me
export const getPlatformMe = asyncHandler(async (req, res) => {
  const user = await PlatformUser.findById(req.user._id);
  res.json(new apiResponse(200, json(user)));
});

// POST /api/platform-auth/password  { current_password, password }
export const changePlatformPassword = asyncHandler(async (req, res) => {
  const pw = String(req.body.password || '');

  if (pw.length < 8) {
    return apiError(res, 400, false, 'Password must be at least 8 characters');
  }
  if (pw.length > 128) {
    return apiError(res, 400, false, 'Password is too long');
  }

  if (req.body.current_password !== undefined) {
    const current = String(req.body.current_password || '');
    if (!(await bcrypt.compare(current, req.user.password_hash))) {
      return apiError(res, 400, false, 'Your current password is not correct.');
    }
    if (current === pw) {
      return apiError(res, 400, false, 'The new password must be different from the current one.');
    }
  }

  const platformUser = await PlatformUser.findById(req.user._id);
  platformUser.password_hash = await bcrypt.hash(pw, 10);
  platformUser.token_version = (platformUser.token_version || 0) + 1;
  await platformUser.save();

  res.json(new apiResponse(200, { token: signToken(platformUser) }));
});

// POST /api/platform-auth/seed-admin  { email, password, full_name, secret }
// Creates or updates platform admin (protected by JWT_SECRET)
export const seedPlatformAdmin = asyncHandler(async (req, res) => {
  const { email, password, full_name, secret } = req.body;

  // Security: Require JWT_SECRET to prevent unauthorized access
  if (secret !== process.env.JWT_SECRET) {
    return apiError(res, 403, false, 'Invalid secret key');
  }

  if (!email || !password) {
    return apiError(res, 400, false, 'Email and password are required');
  }

  if (password.length < 8) {
    return apiError(res, 400, false, 'Password must be at least 8 characters');
  }

  const normalizedEmail = email.trim().toLowerCase();
  const hashedPassword = await bcrypt.hash(password, 10);

  let adminUser = await PlatformUser.findOne({ email: normalizedEmail });

  if (adminUser) {
    // Update existing admin
    adminUser.password_hash = hashedPassword;
    adminUser.role = 'platform_owner';
    adminUser.is_active = true;
    adminUser.is_owner = true;
    adminUser.full_name = full_name || adminUser.full_name;
    adminUser.token_version = (adminUser.token_version || 0) + 1;
    await adminUser.save();

    return res.json(
      new apiResponse(200, {
        message: 'Platform admin updated',
        email: normalizedEmail,
        full_name: adminUser.full_name
      }, 'Admin credentials updated successfully')
    );
  } else {
    // Create new admin
    adminUser = await PlatformUser.create({
      email: normalizedEmail,
      password_hash: hashedPassword,
      full_name: full_name || 'Platform Owner',
      role: 'platform_owner',
      is_active: true,
      is_owner: true,
    });

    return res.json(
      new apiResponse(201, {
        message: 'Platform admin created',
        email: normalizedEmail,
        full_name: adminUser.full_name
      }, 'Admin user created successfully')
    );
  }
});
