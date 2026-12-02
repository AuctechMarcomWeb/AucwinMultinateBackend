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

  // ── 2. If workspaceMiddleware already ran, use req.db ─────────
  if (req.db) {
    const User = getUserModel(req.db);
    const user = await User.findById(payload.sub).select('-password_hash -reset_token_hash -reset_expires');
    if (!user)                           return apiError(res, 401, false, 'Invalid token: user not found');
    if ((user.token_version||0) !== (payload.v||0)) return apiError(res, 401, false, 'Session expired.');
    if (!user.is_active)                 return apiError(res, 403, false, 'Account deactivated.');
    req.user = user;
    return next();
  }

  // ── 3. No workspace context — resolve workspace from x-workspace-id ──
  const subdomain = req.headers['x-workspace-id'];
  const software  = ['crm','hr','school'].includes(req.headers['x-software'])
    ? req.headers['x-software'] : 'crm';

  let db;

  if (subdomain && subdomain !== 'localhost' && subdomain !== 'www') {
    const ws = await Workspace.findOne({ subdomain: subdomain.toLowerCase().trim(), software }).lean();
    if (!ws) {
      // Workspace nahi mila — try without software filter (any software)
      const wsAny = await Workspace.findOne({ subdomain: subdomain.toLowerCase().trim() }).lean();
      if (!wsAny) return apiError(res, 404, false, `Workspace '${subdomain}' not found`);
      if (!wsAny.is_active) return apiError(res, 403, false, 'Workspace suspended');
      db = await getTenantDB(wsAny.dbUri);
      registerWorkspaceModels(db, wsAny.software || 'crm');
      req.workspace = wsAny;
      req.db        = db;
    } else {
      if (!ws.is_active) return apiError(res, 403, false, 'Workspace suspended');
      db = await getTenantDB(ws.dbUri);
      registerWorkspaceModels(db, ws.software || 'crm');
      req.workspace = ws;
      req.db        = db;
    }
  } else {
    // No header — try to find workspace from token's sub (user _id in some workspace)
    // This handles cases where frontend doesn't send x-workspace-id header
    return apiError(res, 400, false, 'x-workspace-id header required for this endpoint');
  }

  const User = getUserModel(db);
  const user = await User.findById(payload.sub).select('-password_hash -reset_token_hash -reset_expires');
  if (!user)                                    return apiError(res, 401, false, 'Invalid token: user not found');
  if ((user.token_version||0) !== (payload.v||0)) return apiError(res, 401, false, 'Session expired.');
  if (!user.is_active)                          return apiError(res, 403, false, 'Account deactivated.');

  req.user = user;
  next();
});
