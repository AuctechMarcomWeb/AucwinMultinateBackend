/**
 * Authentication middleware.
 * Reads JWT from:
 *   - Cookie:        accessToken
 *   - Header:        Authorization: Bearer <token>
 *
 * Loads the user from req.db (workspace-specific DB) so each company's
 * users are fully isolated — matching SAAS-BACKEND's verifyJWT pattern.
 */
import jwt from 'jsonwebtoken';
import config from '../config/index.js';
import { getUserModel } from '../models/tenant/User.model.js';
import Workspace from '../models/schemas/Workspace.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { apiError } from '../utils/apiError.js';

export const signToken = (user) =>
  jwt.sign(
    { sub: String(user._id), v: user.token_version || 0 },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn },
  );

export const requireAuth = asyncHandler(async (req, res, next) => {
  // ── 1. Extract token ─────────────────────────────────────────
  const token =
    req.cookies?.accessToken ||
    req.header('Authorization')?.replace(/^Bearer\s+/i, '');

  if (!token) return apiError(res, 401, false, 'Unauthorized: No token provided');

  // ── 2. Verify signature ──────────────────────────────────────
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    return apiError(res, 401, false, 'Your session has expired. Please sign in again.');
  }

  // ── 3. Load user from workspace DB ──────────────────────────
  if (!req.db) return apiError(res, 500, false, 'Workspace database not available');

  const User = getUserModel(req.db);
  const user = await User.findById(payload.sub).select('-password_hash -reset_token_hash -reset_expires');

  if (!user) return apiError(res, 401, false, 'Invalid token: user not found');
  if ((user.token_version || 0) !== (payload.v || 0))
    return apiError(res, 401, false, 'Your session has expired. Please sign in again.');
  if (!user.is_active)
    return apiError(res, 403, false, 'Your account has been deactivated. Contact your administrator.');

  // ── 4. Workspace suspension check ───────────────────────────
  if (user.is_owner !== true && user.workspace_id) {
    const ws = await Workspace.findById(user.workspace_id).select('is_active').lean();
    if (ws && ws.is_active === false)
      return apiError(res, 403, false, 'This workspace has been suspended. Please contact support.');
  }

  // ── 5. Admin hierarchy — precompute subordinate_ids ─────────
  if (user.role === 'admin') {
    const supers = await User.find({
      workspace_id: user.workspace_id,
      role: 'super_admin',
    }).select('_id').lean();
    const superIds = supers.map((s) => s._id);
    const agents = await User.find({
      workspace_id: user.workspace_id,
      role: 'employee',
      $or: [{ manager_id: user._id }, { manager_id: { $in: superIds } }],
    }).select('_id').lean();
    user.subordinate_ids = [user._id, ...agents.map((a) => a._id)];
  }

  req.user = user;
  next();
});
