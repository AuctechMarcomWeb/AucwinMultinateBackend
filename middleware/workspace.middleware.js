/**
 * workspace.middleware.js
 *
 * Replicates SAAS-BACKEND's tenantMiddleware + dbMiddleware in one step.
 *
 * Lookup order for the workspace:
 *   1. x-workspace-id header  (subdomain slug, e.g. "acme-crm")
 *   2. Host header subdomain  (e.g. acme-crm.aucwin.com → "acme-crm")
 *
 * Sets:
 *   req.workspace  — Workspace document from main DB
 *   req.db         — Mongoose connection to that workspace's dedicated MongoDB
 *
 * Sets req.isMain = true when no workspace context is found (platform/admin routes).
 */
import Workspace from '../models/schemas/Workspace.js';
import { getTenantDB } from '../utils/dbManager.js';
import { registerWorkspaceModels } from '../utils/registerWorkspaceModels.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { apiResponse } from '../utils/apiResponse.js';

export const workspaceMiddleware = asyncHandler(async (req, res, next) => {
  // Resolve subdomain from header or Host
  let subdomain = req.headers['x-workspace-id'];
  if (!subdomain) {
    const host = req.headers.host || '';
    if (host.includes('.')) subdomain = host.split('.')[0];
  }

  // No subdomain → platform / admin / public route (main DB only)
  if (!subdomain || subdomain === 'localhost' || subdomain === 'www') {
    req.isMain = true;
    return next();
  }

  // software header — 'crm' | 'hr' | 'school' (default: crm)
  const software = ['crm', 'hr', 'school'].includes(req.headers['x-software'])
    ? req.headers['x-software']
    : 'crm';

  // Find workspace in main DB — subdomain + software uniquely identify a DB
  const workspace = await Workspace.findOne({
    subdomain: subdomain.toLowerCase().trim(),
    software,
  }).lean();

  if (!workspace) {
    return res.status(404).json(
      new apiResponse(404, null, `Workspace '${subdomain}' not found`),
    );
  }

  if (!workspace.is_active) {
    return res.status(403).json(
      new apiResponse(403, null, 'This workspace has been suspended. Contact support.'),
    );
  }

  if (!workspace.dbUri) {
    console.error(`[workspaceMiddleware] workspace "${subdomain}" has no dbUri`);
    return res.status(500).json(
      new apiResponse(500, null, 'Workspace database not configured'),
    );
  }

  // Connect to workspace's dedicated DB
  try {
    const db = await getTenantDB(workspace.dbUri);
    if (!db) {
      return res.status(500).json(
        new apiResponse(500, null, 'Database connection failed'),
      );
    }
    registerWorkspaceModels(db, workspace.software || 'crm');
    req.workspace = workspace;
    req.db        = db;
    next();
  } catch (err) {
    console.error(`[workspaceMiddleware] DB error for "${subdomain}":`, err.message);
    return res.status(503).json(
      new apiResponse(503, null, 'Database temporarily unavailable. Please retry.'),
    );
  }
});
