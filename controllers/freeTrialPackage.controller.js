/**
 * freeTrialPackage.controller.js
 * CRUD for CRM free trial packages.
 */
import FreeTrialPackage from '../models/schemas/FreeTrialPackage.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { apiResponse }  from '../utils/apiResponse.js';
import { idParam }      from '../utils/http.js';

/* ── GET /api/free-trial-packages ─── */
export const getPackages = asyncHandler(async (req, res) => {
  const {
    page         = 1,
    limit        = 10,
    isPagination = 'true',
    search       = '',
    isActive,
  } = req.query;

  const filter = {};
  if (isActive !== undefined && isActive !== '')
    filter.isActive = isActive === 'true';
  if (search.trim())
    filter.name = { $regex: search.trim(), $options: 'i' };

  const usePaging = isPagination !== 'false';
  const pageNum   = Math.max(1, parseInt(page)  || 1);
  const limitNum  = Math.max(1, parseInt(limit) || 10);

  const [packages, total] = usePaging
    ? await Promise.all([
        FreeTrialPackage.find(filter).sort({ isDefault: -1, createdAt: -1 })
          .skip((pageNum - 1) * limitNum).limit(limitNum).lean(),
        FreeTrialPackage.countDocuments(filter),
      ])
    : [await FreeTrialPackage.find(filter).sort({ isDefault: -1, createdAt: -1 }).lean(), 0];

  res.json(new apiResponse(200, {
    packages,
    total: usePaging ? total : packages.length,
    totalPages: usePaging ? Math.ceil(total / limitNum) : 1,
    currentPage: usePaging ? pageNum : null,
  }, 'Free trial packages fetched'));
});

/* ── POST /api/free-trial-packages ─── */
export const createPackage = asyncHandler(async (req, res) => {
  const {
    name, description, durationDays, studentLimit = 350,
    features = [], isDefault = false, eligibleOnce = true, isActive = true,
  } = req.body;

  if (!name || !name.trim())
    return res.status(400).json(new apiResponse(400, null, 'Package name is required'));
  if (!durationDays || Number(durationDays) < 1)
    return res.status(400).json(new apiResponse(400, null, 'durationDays must be at least 1'));

  const pkg = await FreeTrialPackage.create({
    name: name.trim(), description, durationDays: Number(durationDays),
    studentLimit: Number(studentLimit),
    features: Array.isArray(features) ? features : [],
    isDefault: Boolean(isDefault),
    eligibleOnce: Boolean(eligibleOnce),
    isActive: Boolean(isActive),
  });

  res.status(201).json(new apiResponse(201, pkg, 'Free trial package created'));
});

/* ── GET /api/free-trial-packages/:id ─── */
export const getPackageById = asyncHandler(async (req, res) => {
  const pkg = await FreeTrialPackage.findById(idParam(req.params.id)).lean();
  if (!pkg) return res.status(404).json(new apiResponse(404, null, 'Package not found'));
  res.json(new apiResponse(200, pkg));
});

/* ── PATCH /api/free-trial-packages/:id ─── */
export const updatePackage = asyncHandler(async (req, res) => {
  const pkg = await FreeTrialPackage.findById(idParam(req.params.id));
  if (!pkg) return res.status(404).json(new apiResponse(404, null, 'Package not found'));

  const ALLOWED = [
    'name', 'description', 'durationDays', 'studentLimit',
    'features', 'isDefault', 'eligibleOnce', 'isActive',
  ];
  ALLOWED.forEach((k) => { if (req.body[k] !== undefined) pkg[k] = req.body[k]; });
  await pkg.save();   // pre-save hook handles single-default rule

  res.json(new apiResponse(200, pkg, 'Package updated'));
});

/* ── PATCH /api/free-trial-packages/:id/toggle ─── */
export const togglePackage = asyncHandler(async (req, res) => {
  const pkg = await FreeTrialPackage.findById(idParam(req.params.id));
  if (!pkg) return res.status(404).json(new apiResponse(404, null, 'Package not found'));
  pkg.isActive = !pkg.isActive;
  await pkg.save();
  res.json(new apiResponse(200, { isActive: pkg.isActive }, `Package ${pkg.isActive ? 'activated' : 'deactivated'}`));
});

/* ── PATCH /api/free-trial-packages/:id/set-default ─── */
export const setDefault = asyncHandler(async (req, res) => {
  const pkg = await FreeTrialPackage.findById(idParam(req.params.id));
  if (!pkg) return res.status(404).json(new apiResponse(404, null, 'Package not found'));
  pkg.isDefault = true;
  await pkg.save();
  res.json(new apiResponse(200, { isDefault: true }, 'Set as default package'));
});

/* ── DELETE /api/free-trial-packages/:id ─── */
export const deletePackage = asyncHandler(async (req, res) => {
  const pkg = await FreeTrialPackage.findById(idParam(req.params.id));
  if (!pkg) return res.status(404).json(new apiResponse(404, null, 'Package not found'));
  await pkg.deleteOne();
  res.json(new apiResponse(200, null, 'Package deleted'));
});
