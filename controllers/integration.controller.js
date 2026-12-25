import crypto from 'crypto';
import { getIntegrationModel, getIntegrationEventModel } from '../models/tenant/Integration.model.js';
import { asyncHandler }  from '../utils/asyncHandler.js';
import { apiResponse }   from '../utils/apiResponse.js';
import { bad, notFound, idParam, oid, pick, json } from '../utils/http.js';
import { requireSuper }  from '../services/access.service.js';
import { emitChange }    from '../utils/realtime.js';

const randomKey = (prefix) => prefix + crypto.randomBytes(16).toString('hex');

function cleanConfig(kind, cfg = {}) {
  const c = { ...cfg };
  if (kind === 'facebook') {
    c.page_id           = String(c.page_id || '').trim();
    c.page_access_token = String(c.page_access_token || '').trim();
    c.verify_token      = c.verify_token || randomKey('vt_');
  } else {
    c.api_key          = c.api_key || randomKey('wk_live_');
    c.allowed_origins  = String(c.allowed_origins || '*').trim() || '*';
  }
  return c;
}

export const getIntegrations = asyncHandler(async (req, res) => {
  const Integration = getIntegrationModel(req.db);
  res.json(new apiResponse(200, (await Integration.find({ workspace_id: req.user.workspace_id }).sort({ created_at: 1 })).map(json)));
});

export const createIntegration = asyncHandler(async (req, res) => {
  const Integration = getIntegrationModel(req.db);
  const d = pick(req.body, ['kind','name','enabled','config','assign_to','department_id']);
  if (!['facebook','website'].includes(d.kind)) return res.status(400).json(new apiResponse(400, null, 'kind must be facebook or website'));
  if (!String(d.name || '').trim()) return res.status(400).json(new apiResponse(400, null, 'Name is required'));
  d.config = cleanConfig(d.kind, d.config);
  if (d.kind === 'facebook' && (!d.config.page_id || !d.config.page_access_token)) return res.status(400).json(new apiResponse(400, null, 'Page ID and page access token are required'));
  d.assign_to    = oid(d.assign_to);
  d.department_id = oid(d.department_id);
  const i = await Integration.create({ ...d, workspace_id: req.user.workspace_id, created_by: req.user._id });
  emitChange('integrations', {}, [req.user._id]);
  res.status(201).json(new apiResponse(201, json(i)));
});

export const updateIntegration = asyncHandler(async (req, res) => {
  const Integration = getIntegrationModel(req.db);
  const i = await Integration.findOne({ _id: idParam(req.params.id), workspace_id: req.user.workspace_id });
  if (!i) return res.status(404).json(new apiResponse(404, null, 'Not found'));
  const d = pick(req.body, ['name','enabled','config','assign_to','department_id']);
  if ('config' in d) { d.config = cleanConfig(i.kind, d.config); i.markModified('config'); }
  if ('assign_to' in d)    d.assign_to    = oid(d.assign_to);
  if ('department_id' in d) d.department_id = oid(d.department_id);
  i.set(d);
  await i.save();
  emitChange('integrations', {}, [req.user._id]);
  res.json(new apiResponse(200, json(i)));
});

export const deleteIntegration = asyncHandler(async (req, res) => {
  const Integration      = getIntegrationModel(req.db);
  const IntegrationEvent = getIntegrationEventModel(req.db);
  const id = idParam(req.params.id);
  const owned = await Integration.findOne({ _id: id, workspace_id: req.user.workspace_id }).select('_id');
  if (!owned) return res.status(404).json(new apiResponse(404, null, 'Not found'));
  await IntegrationEvent.deleteMany({ integration_id: id });
  await Integration.deleteOne({ _id: id });
  emitChange('integrations', {}, [req.user._id]);
  res.json(new apiResponse(200, null, 'Deleted'));
});

export const getIntegrationEvents = asyncHandler(async (req, res) => {
  const Integration      = getIntegrationModel(req.db);
  const IntegrationEvent = getIntegrationEventModel(req.db);
  const id = idParam(req.params.id);
  if (!(await Integration.exists({ _id: id, workspace_id: req.user.workspace_id }))) return res.status(404).json(new apiResponse(404, null, 'Not found'));
  const rows = await IntegrationEvent.find({ integration_id: id }).sort({ created_at: -1 }).limit(50).select('-payload');
  res.json(new apiResponse(200, rows.map(json)));
});

export const requireSuperMiddleware = (req, _res, next) => {
  try { requireSuper(req.user); next(); } catch (e) { next(e); }
};
