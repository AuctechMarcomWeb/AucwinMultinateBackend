/**
 * mainAuth.js
 * JWT auth middleware for platform-level routes (platform, subscription, upload).
 *
 * These routes use the main DB only — NO workspace-specific DB needed.
 * We find the workspace by subdomain (from x-workspace-id header) and
 * look up the user in THAT workspace's DB.
 *
 * If no x-workspace-id is sent we still try: we look at the JWT payload
 * and find the workspace directly by workspace_id stored in the token.
 */
import jwt              from 'jsonwebtoken';
import config           from '../config/index.js';
import Workspace        from '../models/schemas/Workspace.js';
import PlatformUser     from '../models/schemas/PlatformUser.js';
import { getUserModel } from '../models/tenant/User.model.js';
import { signToken }    from './auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { apiError }     from '../utils/apiError.js';
import { getTenantDB }  from '../utils/dbManager.js';
import { registerWorkspaceModels } from '../utils/registerWorkspaceModels.js';

export const requireMainAuth = asyncHandler(async (req, res, next) => {
  // ── 1. Token ─────────────────────────────────────────────────
  const token =
    req.cookies?.accessToken ||
    req.header('Authorization')?.replace(/^Bearer\s+/i, '');

  if (!token) return apiError(res, 401, false, 'Unauthorized: No token provided');

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    return apiError(res, 401, false, 'Session expired. Please sign in again.');
  }

  // ── 2. Check PlatformUser in main DB first (for CRM Management System) ───
  try {
    const platformUser = await PlatformUser.findById(payload.sub).select('-password_hash');
    if (platformUser && platformUser.is_active) {
      if ((platformUser.token_version || 0) === (payload.v || 0)) {
        req.user = platformUser;
        req.isPlatformUser = true;
        return next();
      }
    }
  } catch (err) {
    // Continue to workspace user check if platform user not found
    console.log('Platform user check failed:', err.message);
  }

  // ── 2. Check PlatformUser in main DB first (for CRM Management System) ───
  try {
    const platformUser = await PlatformUser.findById(payload.sub).select('-password_hash');
    if (platformUser && platformUser.is_active) {
      if ((platformUser.token_version || 0) === (payload.v || 0)) {
        req.user = platformUser;
        req.isPlatformUser = true;
        return next();
      }
    }
  } catch (err) {
    // Continue to workspace user check if platform user not found
    console.log('Platform user check failed:', err.message);
  }

  // ── 3. If workspaceMiddleware already ran, use req.db ─────────
  if (req.db) {
    const User = getUserModel(req.db);
    const user = await User.findById(payload.sub).select('-password_hash -reset_token_hash -reset_expires');
    if (!user)                           return apiError(res, 401, false, 'Invalid token: user not found');
    if ((user.token_version||0) !== (payload.v||0)) return apiError(res, 401, false, 'Session expired.');
    if (!user.is_active)                 return apiError(res, 403, false, 'Account deactivated.');
    req.user = user;
    return next();
  }

  // ── 4. No workspace context — try all active workspaces to find user ──
  // This handles platform-level routes (crm-leads, platform, etc.) where
  // x-workspace-id may point to a workspace not in multi-tenant DB
  const subdomain = req.headers['x-workspace-id'];
  const software  = ['crm','hr','school'].includes(req.headers['x-software'])
    ? req.headers['x-software'] : 'crm';

  let db;

  if (subdomain && subdomain !== 'localhost' && subdomain !== 'www') {
    // Try exact subdomain + software match first
    let ws = await Workspace.findOne({ subdomain: subdomain.toLowerCase().trim(), software }).lean();
    // Fallback: any software with same subdomain
    if (!ws) ws = await Workspace.findOne({ subdomain: subdomain.toLowerCase().trim() }).lean();

    if (ws && ws.is_active && ws.dbUri) {
      db = await getTenantDB(ws.dbUri);
      registerWorkspaceModels(db, ws.software || 'crm');
      req.workspace = ws;
      req.db = db;

      const User = getUserModel(db);
      const user = await User.findById(payload.sub).select('-password_hash -reset_token_hash -reset_expires');
      if (user && user.is_active) {
        req.user = user;
        return next();
      }
    }
  }

  // ── 5. Fallback: search ALL active workspaces for this user ──
  // Handles cases where frontend sends wrong/no x-workspace-id
  const workspaces = await Workspace.find({ is_active: true, dbUri: { $exists: true, $ne: null } }).lean();
  for (const ws of workspaces) {
    try {
      const wsDb = await getTenantDB(ws.dbUri);
      registerWorkspaceModels(wsDb, ws.software || 'crm');
      const User = getUserModel(wsDb);
      const user = await User.findById(payload.sub).select('-password_hash -reset_token_hash -reset_expires');
      if (!user || !user.is_active) continue;
      if ((user.token_version||0) !== (payload.v||0)) continue;
      req.user = user;
      req.db   = wsDb;
      req.workspace = ws;
      return next();
    } catch { /* skip unavailable workspace */ }
  }

  return apiError(res, 401, false, 'Invalid token: user not found in any workspace');
});
