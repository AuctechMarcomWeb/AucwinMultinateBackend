import { Router } from 'express';
import Workspace from '../models/schemas/Workspace.js';
import { getTenantDB } from '../utils/dbManager.js';
import { registerWorkspaceModels } from '../utils/registerWorkspaceModels.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  viewContractForSigning,
  submitSignature,
} from '../controllers/contract.controller.js';

const router = Router();

/**
 * Middleware to resolve workspace from URL param for public signing routes.
 * URL pattern: /api/contract/sign/:workspace/:token
 */
const resolveWorkspace = asyncHandler(async (req, res, next) => {
  const { workspace: subdomain } = req.params;
  if (!subdomain) return res.status(400).json({ success: false, message: 'Invalid link' });

  const ws = await Workspace.findOne({
    subdomain: subdomain.toLowerCase().trim(),
    software: 'crm',
  }).lean();

  if (!ws || !ws.is_active || !ws.dbUri) {
    return res.status(404).json({ success: false, message: 'Invalid link' });
  }

  const db = await getTenantDB(ws.dbUri);
  registerWorkspaceModels(db, 'crm');
  req.workspace = ws;
  req.db = db;
  next();
});

// Public routes — no auth needed. Accessed via signing token.
// /api/contract/sign/:workspace/:token
router.get('/sign/:workspace/:token',  resolveWorkspace, viewContractForSigning);
router.post('/sign/:workspace/:token', resolveWorkspace, submitSignature);

export default router;
