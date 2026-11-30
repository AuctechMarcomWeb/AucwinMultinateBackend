import { getTaskModel } from '../models/tenant/Task.model.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { apiResponse }  from '../utils/apiResponse.js';
import { bad, forbidden, idParam, oid, pick, blankToNull, sameId, json } from '../utils/http.js';
import { isAdmin, scopeFilter, canAssignTo, stampOwnership, loadAccessible, assertParent } from '../services/access.service.js';
import { emitChange }   from '../utils/realtime.js';

const FIELDS = ['title','description','status','priority','due_at','lead_id','client_id','assigned_to','completed_at'];
const POP    = [{ path:'lead', select:'name' }, { path:'client', select:'name' }, { path:'assignee', select:'full_name' }];
const STATUS_ORDER = { todo:0, in_progress:1, done:2 };

function clean(body) {
  const d = blankToNull(pick(body, FIELDS), ['description']);
  for (const k of ['lead_id','client_id','assigned_to']) if (k in d) d[k] = oid(d[k]);
  if ('due_at' in d && !d.due_at) d.due_at = null;
  if ('title' in d) d.title = String(d.title || '').trim();
  return d;
}

export const getTasks = asyncHandler(async (req, res) => {
  const Task = getTaskModel(req.db);
  const q = req.query, and = [scopeFilter(req.user)];
  if (q.status)      and.push({ status: q.status });
  if (q.assigned_to) and.push({ assigned_to: oid(q.assigned_to) });
  if (q.lead_id)     and.push({ lead_id: oid(q.lead_id) });
  if (q.client_id)   and.push({ client_id: oid(q.client_id) });
  const rows = await Task.find({ $and:and }).limit(500).populate(POP);
  rows.sort((a,b) => (STATUS_ORDER[a.status]-STATUS_ORDER[b.status]) || ((a.due_at ? a.due_at.getTime() : Infinity)-(b.due_at ? b.due_at.getTime() : Infinity)));
  res.json(new apiResponse(200, rows.map(json)));
});

export const createTask = asyncHandler(async (req, res) => {
  const Task = getTaskModel(req.db);
  const data = clean(req.body);
  if (!data.title) return res.status(400).json(new apiResponse(400, null, 'Title is required'));
  if (data.lead_id || data.client_id) await assertParent(req.db, req.user, data.lead_id, data.client_id);
  if (data.assigned_to && !(await canAssignTo(req.db, req.user, data.assigned_to))) return res.status(403).json(new apiResponse(403, null, 'You cannot assign this task to that person.'));
  data.completed_at = data.status === 'done' ? new Date() : null;
  await stampOwnership(req.db, req.user, data);
  const t = await Task.create(data);
  emitChange('tasks');
  await t.populate(POP);
  res.status(201).json(new apiResponse(201, json(t)));
});

export const updateTask = asyncHandler(async (req, res) => {
  const Task = getTaskModel(req.db);
  const t    = await loadAccessible(Task, req.user, idParam(req.params.id));
  const data = clean(req.body);
  if ('title' in data && !data.title) return res.status(400).json(new apiResponse(400, null, 'Title is required'));
  if ('assigned_to' in data && !sameId(data.assigned_to, t.assigned_to) && !(await canAssignTo(req.db, req.user, data.assigned_to))) return res.status(403).json(new apiResponse(403, null, 'You cannot assign this task to that person.'));
  t.set(data);
  if (t.status === 'done' && !t.completed_at) t.completed_at = new Date();
  if (t.status !== 'done') t.completed_at = null;
  await t.save();
  emitChange('tasks');
  await t.populate(POP);
  res.json(new apiResponse(200, json(t)));
});

export const deleteTask = asyncHandler(async (req, res) => {
  const Task = getTaskModel(req.db);
  const t    = await loadAccessible(Task, req.user, idParam(req.params.id));
  if (!isAdmin(req.user) && !sameId(t.created_by, req.user._id)) return res.status(403).json(new apiResponse(403, null, 'Only admins or the creator can delete this task.'));
  await t.deleteOne();
  emitChange('tasks');
  res.json(new apiResponse(200, null, 'Deleted'));
});
