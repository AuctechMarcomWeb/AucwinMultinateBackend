import { getLeadStageModel } from '../models/tenant/LeadStage.model.js';
import { getLeadModel }      from '../models/tenant/Lead.model.js';
import { asyncHandler }      from '../utils/asyncHandler.js';
import { apiResponse }       from '../utils/apiResponse.js';
import { bad, idParam, oid, json } from '../utils/http.js';
import { requireAdmin }      from '../services/access.service.js';
import { slugify, uniqueKey } from '../utils/stages.js';
import { emitChange }        from '../utils/realtime.js';

const HEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export const getLeadStages = asyncHandler(async (req, res) => {
  const LeadStage = getLeadStageModel(req.db);
  const rows = await LeadStage.find({ workspace_id: req.user.workspace_id }).sort({ position: 1, _id: 1 }).lean();
  res.json(new apiResponse(200, rows.map((r) => ({ ...r, id: String(r._id), _id: undefined }))));
});

export const createLeadStage = asyncHandler(async (req, res) => {
  requireAdmin(req.user);
  const LeadStage = getLeadStageModel(req.db);
  const ws = req.user.workspace_id;
  const label = String(req.body.label || '').trim();
  if (!label) return res.status(400).json(new apiResponse(400, null, 'Stage name is required.'));
  const color   = HEX.test(req.body.color) ? req.body.color : '#64748B';
  const is_open = req.body.is_open === undefined ? true : !!req.body.is_open;
  const base    = slugify(label);
  if (!base) return res.status(400).json(new apiResponse(400, null, 'Stage name must contain letters or numbers.'));
  const key      = await uniqueKey(req.db, ws, base);
  const last     = await LeadStage.find({ workspace_id: ws }).sort({ position: -1 }).limit(1).lean();
  const position = (last[0]?.position ?? -1) + 1;
  const stage    = await LeadStage.create({ workspace_id: ws, key, label, color, is_open, position });
  emitChange('lead_stages');
  res.status(201).json(new apiResponse(201, json(stage)));
});

export const updateLeadStage = asyncHandler(async (req, res) => {
  requireAdmin(req.user);
  const LeadStage = getLeadStageModel(req.db);
  const stage = await LeadStage.findOne({ _id: idParam(req.params.id), workspace_id: req.user.workspace_id });
  if (!stage) return res.status(400).json(new apiResponse(400, null, 'Stage not found.'));
  if ('label' in req.body) { const label = String(req.body.label || '').trim(); if (!label) return res.status(400).json(new apiResponse(400, null, 'Stage name is required.')); stage.label = label; }
  if ('color' in req.body && HEX.test(req.body.color)) stage.color = req.body.color;
  if ('is_open' in req.body) stage.is_open = !!req.body.is_open;
  if ('position' in req.body && Number.isFinite(Number(req.body.position))) stage.position = Number(req.body.position);
  await stage.save();
  emitChange('lead_stages');
  res.json(new apiResponse(200, json(stage)));
});

export const reorderLeadStages = asyncHandler(async (req, res) => {
  requireAdmin(req.user);
  const LeadStage = getLeadStageModel(req.db);
  const ids = (Array.isArray(req.body.order) ? req.body.order : []).map(oid).filter(Boolean);
  if (!ids.length) return res.status(400).json(new apiResponse(400, null, 'No order provided.'));
  await Promise.all(ids.map((id, i) => LeadStage.updateOne({ _id: id, workspace_id: req.user.workspace_id }, { $set: { position: i } })));
  emitChange('lead_stages');
  res.json(new apiResponse(200, null, 'Reordered'));
});

export const deleteLeadStage = asyncHandler(async (req, res) => {
  requireAdmin(req.user);
  const LeadStage = getLeadStageModel(req.db);
  const Lead      = getLeadModel(req.db);
  const ws    = req.user.workspace_id;
  const stage = await LeadStage.findOne({ _id: idParam(req.params.id), workspace_id: ws });
  if (!stage) return res.status(400).json(new apiResponse(400, null, 'Stage not found.'));
  const total = await LeadStage.countDocuments({ workspace_id: ws });
  if (total <= 1) return res.status(400).json(new apiResponse(400, null, 'You must keep at least one stage.'));
  const inUse = await Lead.countDocuments({ workspace_id: ws, status: stage.key });
  if (inUse > 0) return res.status(400).json(new apiResponse(400, null, `This stage has ${inUse} lead(s). Move them first.`));
  await stage.deleteOne();
  emitChange('lead_stages');
  res.json(new apiResponse(200, null, 'Deleted'));
});
