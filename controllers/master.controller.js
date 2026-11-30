import { getMasterModel } from '../models/tenant/Master.model.js';
import { asyncHandler }   from '../utils/asyncHandler.js';
import { apiResponse }    from '../utils/apiResponse.js';
import { bad, idParam, oid, json } from '../utils/http.js';
import { requireAdmin }   from '../services/access.service.js';
import { TYPES, slugify, uniqueKey } from '../utils/masters.js';

const HEX    = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const okType = (t) => TYPES.includes(t);

export const getMasters = asyncHandler(async (req, res) => {
  const Master = getMasterModel(req.db);
  const type = String(req.query.type || '');
  if (!okType(type)) return res.status(400).json(new apiResponse(400, null, 'Unknown master type.'));
  const rows = await Master.find({ workspace_id: req.user.workspace_id, type }).sort({ position: 1, _id: 1 }).lean();
  res.json(new apiResponse(200, rows.map((r) => ({ ...r, id: String(r._id), _id: undefined }))));
});

export const createMaster = asyncHandler(async (req, res) => {
  requireAdmin(req.user);
  const Master = getMasterModel(req.db);
  const ws   = req.user.workspace_id;
  const type = String(req.body.type || '');
  if (!okType(type)) return res.status(400).json(new apiResponse(400, null, 'Unknown master type.'));
  const label = String(req.body.label || '').trim();
  if (!label) return res.status(400).json(new apiResponse(400, null, 'Name is required.'));
  const base = slugify(label);
  if (!base) return res.status(400).json(new apiResponse(400, null, 'Name must contain letters or numbers.'));
  const color    = HEX.test(req.body.color) ? req.body.color : null;
  const key      = await uniqueKey(req.db, ws, type, base);
  const last     = await Master.find({ workspace_id: ws, type }).sort({ position: -1 }).limit(1).lean();
  const position = (last[0]?.position ?? -1) + 1;
  const row      = await Master.create({ workspace_id: ws, type, key, label, color, position });
  res.status(201).json(new apiResponse(201, json(row)));
});

export const updateMaster = asyncHandler(async (req, res) => {
  requireAdmin(req.user);
  const Master = getMasterModel(req.db);
  const row = await Master.findOne({ _id: idParam(req.params.id), workspace_id: req.user.workspace_id });
  if (!row) return res.status(400).json(new apiResponse(400, null, 'Item not found.'));
  if ('label' in req.body) { const label = String(req.body.label || '').trim(); if (!label) return res.status(400).json(new apiResponse(400, null, 'Name is required.')); row.label = label; }
  if ('color' in req.body) row.color = HEX.test(req.body.color) ? req.body.color : null;
  if ('position' in req.body && Number.isFinite(Number(req.body.position))) row.position = Number(req.body.position);
  await row.save();
  res.json(new apiResponse(200, json(row)));
});

export const reorderMasters = asyncHandler(async (req, res) => {
  requireAdmin(req.user);
  const Master = getMasterModel(req.db);
  const type = String(req.body.type || '');
  if (!okType(type)) return res.status(400).json(new apiResponse(400, null, 'Unknown master type.'));
  const ids = (Array.isArray(req.body.order) ? req.body.order : []).map(oid).filter(Boolean);
  if (!ids.length) return res.status(400).json(new apiResponse(400, null, 'No order provided.'));
  await Promise.all(ids.map((id, i) => Master.updateOne({ _id: id, workspace_id: req.user.workspace_id, type }, { $set: { position: i } })));
  res.json(new apiResponse(200, null, 'Reordered'));
});

export const deleteMaster = asyncHandler(async (req, res) => {
  requireAdmin(req.user);
  const Master = getMasterModel(req.db);
  const row = await Master.findOne({ _id: idParam(req.params.id), workspace_id: req.user.workspace_id });
  if (!row) return res.status(400).json(new apiResponse(400, null, 'Item not found.'));
  await row.deleteOne();
  res.json(new apiResponse(200, null, 'Deleted'));
});
