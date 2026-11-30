/**
 * Platform controller — owner-only company management.
 * Creates new workspaces with their own dedicated MongoDB database.
 */
import bcrypt from 'bcryptjs';
import Workspace from '../models/schemas/Workspace.js';
import { asyncHandler }  from '../utils/asyncHandler.js';
import { apiResponse }   from '../utils/apiResponse.js';
import { bad, forbidden, notFound, idParam } from '../utils/http.js';
import { getTenantDB }             from '../utils/dbManager.js';
import { registerWorkspaceModels } from '../utils/registerWorkspaceModels.js';
import { seedStagesForWorkspace }  from '../utils/stages.js';
import { seedMastersForWorkspace } from '../utils/masters.js';
import { getUserModel }            from '../models/tenant/User.model.js';

/** Guard — only the platform owner may manage companies. */
export const requireOwner = (req, _res, next) => {
  if (!req.user || req.user.is_owner !== true)
    return next(forbidden('Only the owner can manage companies.'));
  next();
};

// GET /api/platform/companies
export const getCompanies = asyncHandler(async (req, res) => {
  const workspaces = await Workspace.find().sort({ created_at: 1 }).lean();
  res.json(new apiResponse(200, workspaces.map((w) => ({
    id: String(w._id), name: w.name, subdomain: w.subdomain,
    is_active: w.is_active !== false, created_at: w.created_at,
  }))));
});

// POST /api/platform/companies
// body: { company_name, subdomain, email, password, full_name, software?, db_uri? }
export const createCompany = asyncHandler(async (req, res) => {
  const { company_name, subdomain, email, password, full_name, db_uri, software } = req.body || {};

  if (!company_name || !subdomain)
    return res.status(400).json(new apiResponse(400, null, 'company_name and subdomain are required'));

  const cleanSub = String(subdomain).toLowerCase().trim().replace(/[^a-z0-9-]/g, '-');

  // Which software — crm | hr | school (default crm)
  const cleanSoftware = ['crm', 'hr', 'school'].includes(software) ? software : 'crm';

  // ── subdomain + software unique ─────────────────────────────
  // Same company CRM ke liye "acme" use kar sakti hai, HR ke liye bhi —
  // alag-alag software workspaces, alag-alag DBs.
  if (await Workspace.exists({ subdomain: cleanSub, software: cleanSoftware }))
    return res.status(400).json(new apiResponse(400, null,
      `Subdomain '${cleanSub}' already in use for ${cleanSoftware.toUpperCase()}`));

  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email).trim()))
    return res.status(400).json(new apiResponse(400, null, 'A valid admin email is required'));

  if (!password || String(password).length < 8)
    return res.status(400).json(new apiResponse(400, null, 'Admin password must be at least 8 characters'));

  // ── Build DB URI — har software ki apni dedicated DB ─────────
  // e.g. acme_crm, acme_hr, acme_school
  const finalDbUri = db_uri || `${process.env.BASE_DB_URI || 'mongodb://localhost:27017'}/${cleanSub}_${cleanSoftware}`;

  // ── Create workspace in main DB ──────────────────────────────
  const workspace = await Workspace.create({
    name:      String(company_name).trim(),
    subdomain: cleanSub,
    dbUri:     finalDbUri,
    software:  cleanSoftware,
    is_active: true,
  });

  // ── Connect workspace DB & register software-specific models ──
  const db = await getTenantDB(finalDbUri);
  registerWorkspaceModels(db, cleanSoftware);

  // ── Create super admin in workspace DB ───────────────────────
  const User = getUserModel(db);
  const superAdmin = await User.create({
    workspace_id:  workspace._id,
    email:         String(email).trim().toLowerCase(),
    password_hash: await bcrypt.hash(String(password), 10),
    full_name:     String(full_name || '').trim() || String(email).split('@')[0],
    role:          'super_admin',
    is_active:     true,
  });

  // ── Seed default stages & masters (CRM only) ──────────────────
  if (cleanSoftware === 'crm') {
    await seedStagesForWorkspace(db, workspace._id);
    await seedMastersForWorkspace(db, workspace._id);
  }

  res.status(201).json(new apiResponse(201, {
    id:          String(workspace._id),
    name:        workspace.name,
    subdomain:   workspace.subdomain,
    software:    workspace.software,
    db_uri:      finalDbUri,
    admin_email: superAdmin.email,
  }, `${cleanSoftware.toUpperCase()} workspace created 🚀 — dedicated DB: ${cleanSub}_${cleanSoftware}`));
});

// PATCH /api/platform/companies/:id
export const updateCompany = asyncHandler(async (req, res) => {
  const w = await Workspace.findById(idParam(req.params.id));
  if (!w) return res.status(404).json(new apiResponse(404, null, 'Company not found'));
  const mine = String(w._id) === String(req.user.workspace_id);
  if (mine && req.body.is_active === false)
    return res.status(400).json(new apiResponse(400, null, 'You cannot suspend your own company.'));
  if (typeof req.body.name === 'string' && req.body.name.trim()) w.name = req.body.name.trim();
  if (typeof req.body.is_active === 'boolean') w.is_active = req.body.is_active;
  await w.save();
  res.json(new apiResponse(200, { id: String(w._id), name: w.name, is_active: w.is_active !== false }));
});

// DELETE /api/platform/companies/:id
export const deleteCompany = asyncHandler(async (req, res) => {
  const w = await Workspace.findById(idParam(req.params.id));
  if (!w) return res.status(404).json(new apiResponse(404, null, 'Company not found'));
  if (String(w._id) === String(req.user.workspace_id))
    return res.status(400).json(new apiResponse(400, null, 'You cannot delete your own company.'));
  await w.deleteOne();
  res.json(new apiResponse(200, null, 'Company deleted'));
});
