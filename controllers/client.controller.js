import { getClientModel }  from '../models/tenant/Client.model.js';
import { asyncHandler }    from '../utils/asyncHandler.js';
import { apiResponse }     from '../utils/apiResponse.js';
import { bad, forbidden, idParam, oid, pick, blankToNull, sameId, json } from '../utils/http.js';
import { isAdmin, isSuper, scopeFilter, canAssignTo, stampOwnership, loadAccessible } from '../services/access.service.js';
import { deleteClientCascade } from '../services/cascade.service.js';
import { logActivity }     from '../services/activity.service.js';
import { emitChange }      from '../utils/realtime.js';
import { searchFilter, callFields } from './lead.controller.js';

const FIELDS   = ['name','phone','email','company','address','service_status','service_name','contract_value','notes','assigned_to','lead_id'];
const TEXT     = ['phone','email','company','address','notes','service_name'];
const ASSIGNEE = { path: 'assignee', select: 'full_name' };

function clean(body, u) {
  const d = blankToNull(pick(body, [...FIELDS, 'department_id']), TEXT);
  if (!isSuper(u)) delete d.department_id;
  else if ('department_id' in d) d.department_id = oid(d.department_id);
  if ('assigned_to' in d)    d.assigned_to    = oid(d.assigned_to);
  if ('lead_id' in d)        d.lead_id        = oid(d.lead_id);
  if ('contract_value' in d) d.contract_value = Number(d.contract_value) || 0;
  if ('name' in d)           d.name           = String(d.name || '').trim();
  return d;
}

export const getClients = asyncHandler(async (req, res) => {
  const Client = getClientModel(req.db);
  const q = req.query;
  const and = [scopeFilter(req.user), searchFilter(q.search, ['name','email','phone','company'])];
  if (q.status)      and.push({ service_status: q.status });
  if (q.assigned_to) and.push({ assigned_to: oid(q.assigned_to) });
  const rows = await Client.find({ $and: and }).sort({ created_at: -1 }).limit(2000).populate(ASSIGNEE);
  res.json(new apiResponse(200, rows.map(json)));
});

export const getClientById = asyncHandler(async (req, res) => {
  const Client = getClientModel(req.db);
  const c = await loadAccessible(Client, req.user, idParam(req.params.id));
  await c.populate(ASSIGNEE);
  res.json(new apiResponse(200, json(c)));
});

export const createClient = asyncHandler(async (req, res) => {
  const Client = getClientModel(req.db);
  const data = clean(req.body, req.user);
  if (!data.name) return res.status(400).json(new apiResponse(400, null, 'Name is required'));
  if (data.assigned_to && !(await canAssignTo(req.db, req.user, data.assigned_to)))
    return res.status(403).json(new apiResponse(403, null, 'You cannot assign this client to that person.'));
  await stampOwnership(req.db, req.user, data);
  const c = await Client.create(data);
  emitChange('clients');
  await c.populate(ASSIGNEE);
  res.status(201).json(new apiResponse(201, json(c)));
});

export const updateClient = asyncHandler(async (req, res) => {
  const Client = getClientModel(req.db);
  const c = await loadAccessible(Client, req.user, idParam(req.params.id));
  const data = clean(req.body, req.user);
  if ('name' in data && !data.name) return res.status(400).json(new apiResponse(400, null, 'Name is required'));
  if ('assigned_to' in data && !sameId(data.assigned_to, c.assigned_to) && !(await canAssignTo(req.db, req.user, data.assigned_to)))
    return res.status(403).json(new apiResponse(403, null, 'You cannot assign this client to that person.'));
  c.set(data);
  await c.save();
  emitChange('clients');
  await c.populate(ASSIGNEE);
  res.json(new apiResponse(200, json(c)));
});

export const deleteClient = asyncHandler(async (req, res) => {
  const Client = getClientModel(req.db);
  if (!isAdmin(req.user)) return res.status(403).json(new apiResponse(403, null, 'You do not have permission to delete this client.'));
  const c = await loadAccessible(Client, req.user, idParam(req.params.id));
  await deleteClientCascade(req.db, c._id);
  emitChange('clients');
  emitChange('payments');
  emitChange('follow_ups');
  res.json(new apiResponse(200, { count: 1 }));
});

export const logCall = asyncHandler(async (req, res) => {
  const Client = getClientModel(req.db);
  const c = await loadAccessible(Client, req.user, idParam(req.params.id));
  const { title, metadata } = callFields(req.body);
  await logActivity(req.db, { client_id: c._id, type: 'call', title, metadata, user_id: req.user._id, department_id: c.department_id, workspace_id: c.workspace_id });
  c.last_contacted_at = new Date();
  await c.save();
  emitChange('clients');
  res.json(new apiResponse(200, { ok: true }));
});
