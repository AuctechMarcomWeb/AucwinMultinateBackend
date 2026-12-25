import { getFollowUpModel } from '../models/tenant/FollowUp.model.js';
import { getLeadModel }     from '../models/tenant/Lead.model.js';
import { asyncHandler }     from '../utils/asyncHandler.js';
import { apiResponse }      from '../utils/apiResponse.js';
import { bad, forbidden, idParam, oid, pick, blankToNull, sameId, startOfDay, endOfDay, json } from '../utils/http.js';
import { scopeFilter, canAssignTo, stampOwnership, loadAccessible, assertParent } from '../services/access.service.js';
import { logActivity, cap } from '../services/activity.service.js';
import { emitChange }       from '../utils/realtime.js';

const FIELDS = ['lead_id','client_id','type','title','due_at','ends_at','status','notes','outcome','location','meeting_link','attendees','assigned_to'];
const TEXT   = ['notes','outcome','location','meeting_link'];
const POP    = [{ path:'lead', select:'name phone' }, { path:'client', select:'name phone' }, { path:'assignee', select:'full_name' }];

function clean(body) {
  const d = blankToNull(pick(body, FIELDS), TEXT);
  for (const k of ['lead_id','client_id','assigned_to']) if (k in d) d[k] = oid(d[k]);
  if ('attendees' in d) d.attendees = (Array.isArray(d.attendees) ? d.attendees : []).map(oid).filter(Boolean);
  if ('ends_at' in d && !d.ends_at) d.ends_at = null;
  if ('title' in d) d.title = String(d.title || '').trim();
  return d;
}

export const getFollowUps = asyncHandler(async (req, res) => {
  const FollowUp = getFollowUpModel(req.db);
  const q = req.query, and = [], now = new Date();
  
  // Build base filter: for meetings, include where user is attendee OR creator/assignee
  // For reminders/calls, only show user's own items
  const type = q.type;
  if (type === 'meeting') {
    // For meetings: user is creator, assignee, OR in attendees array
    and.push({
      $or: [
        { created_by: req.user._id },
        { assigned_to: req.user._id },
        { attendees: { $in: [req.user._id] } }
      ]
    });
  } else {
    // For reminders/calls/emails: use standard scope filter
    and.push(scopeFilter(req.user));
  }
  
  switch (q.scope) {
    case 'upcoming': and.push({ status:'pending', due_at:{ $gte:now } }); break;
    case 'overdue':  and.push({ status:'pending', due_at:{ $lt:now }  }); break;
    case 'today':    and.push({ status:'pending', due_at:{ $gte:startOfDay(), $lte:endOfDay() } }); break;
    case 'done':     and.push({ status:'done' }); break;
    default: break;
  }
  if (q.lead_id)   and.push({ lead_id: oid(q.lead_id) });
  if (q.client_id) and.push({ client_id: oid(q.client_id) });
  if (q.type)      and.push({ type: q.type });
  const rows = await FollowUp.find({ $and:and }).sort(q.scope==='done' ? { completed_at:-1, due_at:1 } : { due_at:1 }).limit(500).populate(POP);
  res.json(new apiResponse(200, rows.map(json)));
});

export const getFollowUpById = asyncHandler(async (req, res) => {
  const f = await loadAccessible(getFollowUpModel(req.db), req.user, idParam(req.params.id));
  await f.populate(POP);
  res.json(new apiResponse(200, json(f)));
});

export const createFollowUp = asyncHandler(async (req, res) => {
  const FollowUp = getFollowUpModel(req.db);
  const data = clean(req.body);
  if (!data.title) return res.status(400).json(new apiResponse(400, null, 'Title is required'));
  if (!data.due_at) return res.status(400).json(new apiResponse(400, null, 'Date is required'));
  if (data.lead_id || data.client_id) await assertParent(req.db, req.user, data.lead_id, data.client_id);
  if (data.assigned_to && !(await canAssignTo(req.db, req.user, data.assigned_to))) return res.status(403).json(new apiResponse(403, null, 'You cannot assign this to that person.'));
  delete data.outcome;
  if (data.status === 'done') data.completed_at = new Date();
  await stampOwnership(req.db, req.user, data);
  const f = await FollowUp.create(data);
  emitChange('follow_ups');
  await f.populate(POP);
  res.status(201).json(new apiResponse(201, json(f)));
});

export const updateFollowUp = asyncHandler(async (req, res) => {
  const FollowUp = getFollowUpModel(req.db);
  const Lead     = getLeadModel(req.db);
  const f    = await loadAccessible(FollowUp, req.user, idParam(req.params.id));
  const data = clean(req.body);
  delete data.lead_id; delete data.client_id;
  if ('title' in data && !data.title) return res.status(400).json(new apiResponse(400, null, 'Title is required'));
  if ('assigned_to' in data && !sameId(data.assigned_to, f.assigned_to) && !(await canAssignTo(req.db, req.user, data.assigned_to))) return res.status(403).json(new apiResponse(403, null, 'You cannot assign this to that person.'));
  const wasDone = f.status === 'done', oldDue = f.due_at ? f.due_at.getTime() : null;
  f.set(data);
  if (data.due_at && new Date(data.due_at).getTime() !== oldDue) f.notified_at = null;
  const nowDone = f.status === 'done' && !wasDone;
  if (nowDone) f.completed_at = new Date();
  if (f.status !== 'done') f.completed_at = null;
  await f.save();
  if (nowDone && (f.lead_id || f.client_id)) {
    const actType = ['call','meeting','email'].includes(f.type) ? f.type : 'note';
    await logActivity(req.db, { lead_id:f.lead_id, client_id:f.client_id, type:actType, title:`${cap(f.type)} completed: ${f.title}`, body:f.outcome||f.notes||null, user_id:req.user._id, department_id:f.department_id });
    if (f.lead_id) { await Lead.updateOne({ _id:f.lead_id }, { $set:{ last_contacted_at:new Date() } }); emitChange('leads'); }
  }
  emitChange('follow_ups');
  await f.populate(POP);
  res.json(new apiResponse(200, json(f)));
});

export const deleteFollowUp = asyncHandler(async (req, res) => {
  const f = await loadAccessible(getFollowUpModel(req.db), req.user, idParam(req.params.id));
  await f.deleteOne();
  emitChange('follow_ups');
  res.json(new apiResponse(200, null, 'Deleted'));
});
