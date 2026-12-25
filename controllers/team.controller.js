import bcrypt from 'bcryptjs';
import { getDepartmentModel } from '../models/tenant/Department.model.js';
import { getUserModel }       from '../models/tenant/User.model.js';
import { getLeadModel }       from '../models/tenant/Lead.model.js';
import { getClientModel }     from '../models/tenant/Client.model.js';
import { getFollowUpModel }   from '../models/tenant/FollowUp.model.js';
import { getTaskModel }       from '../models/tenant/Task.model.js';
import { getPaymentModel }    from '../models/tenant/Payment.model.js';
import { getActivityModel }   from '../models/tenant/Activity.model.js';
import { ENUMS }              from '../models/schemas/base.js';
import { EMAIL_RE }           from '../models/tenant/Lead.model.js';
import { asyncHandler }       from '../utils/asyncHandler.js';
import { apiResponse }        from '../utils/apiResponse.js';
import { bad, forbidden, notFound, idParam, oid, pick, sameId, json } from '../utils/http.js';
import { isAdmin, isSuper, scopeFilter, requireAdmin, requireSuper, visibleIds } from '../services/access.service.js';
import { ensureDefaultChannels } from '../utils/channels.js';
import { emitChange } from '../utils/realtime.js';
import { checkEmailAvailability, registerEmail, deactivateEmail, updateEmailRegistry, changeEmail } from '../utils/emailRegistry.js';

export function profileScope(u) {
  const ws = { workspace_id: u.workspace_id };
  if (u.role === 'super_admin') return ws;
  if (u.role === 'admin') return { ...ws, _id: { $in: u.subordinate_ids || [u._id] } };
  return { ...ws, _id: u._id };
}

// ---- Departments ----
export const getDepartments = asyncHandler(async (req, res) => {
  const Department = getDepartmentModel(req.db);
  res.json(new apiResponse(200, (await Department.find({ workspace_id: req.user.workspace_id }).sort({ name: 1 })).map(json)));
});

export const createDepartment = asyncHandler(async (req, res) => {
  requireSuper(req.user);
  const Department = getDepartmentModel(req.db);
  const name = String(req.body.name || '').trim();
  if (!name) return res.status(400).json(new apiResponse(400, null, 'Department name is required'));
  const d = await Department.create({ workspace_id: req.user.workspace_id, name });
  await ensureDefaultChannels(req.db, req.user.workspace_id);
  emitChange('departments');
  emitChange('chat_channels');
  res.status(201).json(new apiResponse(201, json(d)));
});

// ---- Profiles ----
export const getProfiles = asyncHandler(async (req, res) => {
  const User = getUserModel(req.db);
  const rows = await User.find(profileScope(req.user)).populate({ path: 'department', select: 'name' }).sort({ full_name: 1 });
  res.json(new apiResponse(200, rows.map(json)));
});

export const createProfile = asyncHandler(async (req, res) => {
  const me = req.user;
  requireAdmin(me);
  const User       = getUserModel(req.db);
  const Department = getDepartmentModel(req.db);
  const email     = String(req.body.email || '').trim().toLowerCase();
  const password  = String(req.body.password || '');
  const full_name = String(req.body.full_name || '').trim();
  const phone     = req.body.phone ? String(req.body.phone).trim() : null;
  const role      = String(req.body.role || 'employee');
  let department_id = oid(req.body.department_id);
  
  if (!EMAIL_RE.test(email)) return res.status(400).json(new apiResponse(400, null, 'Valid email required'));
  if (password.length < 8) return res.status(400).json(new apiResponse(400, null, 'Password must be at least 8 characters'));
  if (!full_name) return res.status(400).json(new apiResponse(400, null, 'Full name required'));
  if (!ENUMS.role.includes(role)) return res.status(400).json(new apiResponse(400, null, 'Invalid role'));
  
  if (me.role === 'admin') {
    if (role === 'super_admin') return res.status(403).json(new apiResponse(403, null, 'Admins cannot create super admins'));
    department_id = me.department_id || null;
  }
  
  if (department_id && !(await Department.exists({ _id: department_id, workspace_id: me.workspace_id })))
    return res.status(400).json(new apiResponse(400, null, 'Department not found'));
  
  // 🔥 CHECK GLOBAL EMAIL AVAILABILITY
  const emailCheck = await checkEmailAvailability(email);
  if (!emailCheck.available) {
    return res.status(400).json(new apiResponse(
      400, 
      null, 
      `This email is already registered to ${emailCheck.workspace.name}. Each email can only be used by one company.`
    ));
  }
  
  // Check in current workspace (double-check)
  if (await User.exists({ email }))
    return res.status(400).json(new apiResponse(400, null, 'A user with this email address has already been registered'));
  
  // Create user
  const u = await User.create({ 
    workspace_id: me.workspace_id, 
    email, 
    password_hash: await bcrypt.hash(password, 10), 
    full_name, 
    phone, 
    role, 
    department_id, 
    manager_id: me._id, 
    designation: String(req.body.designation || '').trim() || null 
  });
  
  // 🔥 REGISTER EMAIL IN CENTRAL REGISTRY
  try {
    await registerEmail({
      email,
      workspace_id: me.workspace_id,
      subdomain: req.workspace?.subdomain || 'unknown',
      software: req.workspace?.software || 'crm',
      user_id: String(u._id),
      full_name: u.full_name,
      role: u.role
    });
  } catch (err) {
    console.error('Failed to register email in registry:', err);
    // Don't fail the request, but log the error
  }
  await ensureDefaultChannels(req.db, me.workspace_id);
  emitChange('profiles');
  emitChange('chat_channels');
  res.status(201).json(new apiResponse(201, { user_id: String(u._id) }));
});

export const updateProfile = asyncHandler(async (req, res) => {
  const me   = req.user;
  const User = getUserModel(req.db);
  const target = await User.findById(idParam(req.params.id));
  if (!target || !sameId(target.workspace_id, me.workspace_id)) return res.status(404).json(new apiResponse(404, null, 'Not found'));
  const self = sameId(target._id, me._id);
  const adminOfDept = me.role === 'admin' && target.department_id && sameId(target.department_id, me.department_id);
  if (!self && !isSuper(me) && !adminOfDept) return res.status(403).json(new apiResponse(403, null, 'Forbidden'));
  const patch = pick(req.body, ['full_name','phone','avatar_url','role','department_id','designation','is_active']);
  
  // 🔥 HANDLE EMAIL CHANGE
  if (req.body.email !== undefined) {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (email !== target.email) {
      if (!EMAIL_RE.test(email)) return res.status(400).json(new apiResponse(400, null, 'Enter a valid email address.'));
      if (self) {
        const current = String(req.body.current_password || '');
        if (!current || !(await bcrypt.compare(current, target.password_hash))) return res.status(400).json(new apiResponse(400, null, 'Your current password is not correct.'));
      } else {
        const ownEmployee = me.role === 'admin' && target.role === 'employee' && target.department_id && sameId(target.department_id, me.department_id);
        if (!isSuper(me) && !ownEmployee) return res.status(403).json(new apiResponse(403, null, "You cannot change this person's email."));
      }
      if (await User.exists({ email, _id: { $ne: target._id } })) return res.status(400).json(new apiResponse(400, null, 'Another account already uses this email.'));
      
      // 🔥 CHECK GLOBAL EMAIL AVAILABILITY
      const emailCheck = await checkEmailAvailability(email);
      if (!emailCheck.available) {
        return res.status(400).json(new apiResponse(
          400, 
          null, 
          `This email is already registered to ${emailCheck.workspace.name}. Each email can only be used by one company.`
        ));
      }
      
      // 🔥 HANDLE EMAIL CHANGE IN REGISTRY
      try {
        await changeEmail(target.email, email, {
          email,
          workspace_id: me.workspace_id,
          subdomain: req.workspace?.subdomain || 'unknown',
          software: req.workspace?.software || 'crm',
          user_id: String(target._id),
          full_name: target.full_name,
          role: target.role
        });
      } catch (err) {
        console.error('Failed to change email in registry:', err);
      }
      
      patch.email = email;
    }
  }
  
  if ('role' in patch && patch.role !== target.role) {
    if (!isSuper(me)) return res.status(403).json(new apiResponse(403, null, 'Only a super admin can change roles'));
    if (!ENUMS.role.includes(patch.role)) return res.status(400).json(new apiResponse(400, null, 'Invalid role'));
  }
  if ('department_id' in patch) {
    patch.department_id = oid(patch.department_id);
    if (!sameId(patch.department_id, target.department_id)) {
      if (!isAdmin(me)) return res.status(403).json(new apiResponse(403, null, 'You cannot change departments'));
      if (me.role === 'admin' && !sameId(patch.department_id, me.department_id)) return res.status(403).json(new apiResponse(403, null, 'Admins can only keep people in their own department'));
    }
  }
  
  // 🔥 HANDLE ACTIVATION/DEACTIVATION
  if ('is_active' in patch && Boolean(patch.is_active) !== target.is_active) {
    if (!isAdmin(me)) return res.status(403).json(new apiResponse(403, null, 'You cannot activate/deactivate accounts'));
    if (self) return res.status(403).json(new apiResponse(403, null, 'You cannot deactivate your own account'));
    patch.is_active = Boolean(patch.is_active);
    
    // 🔥 UPDATE REGISTRY ON DEACTIVATION/ACTIVATION
    try {
      if (patch.is_active === false) {
        await deactivateEmail(target.email);
      } else {
        await updateEmailRegistry(target.email, { is_active: true });
      }
    } catch (err) {
      console.error('Failed to update email registry on activation/deactivation:', err);
    }
  }
  
  if (me.role === 'admin' && patch.role === 'super_admin') return res.status(403).json(new apiResponse(403, null, 'Admins cannot promote to super admin'));
  if ('full_name' in patch)   patch.full_name  = String(patch.full_name || '').trim();
  if ('phone' in patch)       patch.phone      = patch.phone ? String(patch.phone).trim() : null;
  if ('designation' in patch) patch.designation = patch.designation ? String(patch.designation).trim().slice(0, 80) || null : null;
  
  const membershipChanged = ['role','department_id','is_active'].some((k) => k in patch);
  target.set(patch);
  await target.save();
  
  // 🔥 UPDATE REGISTRY WITH NEW DATA (role, full_name, etc.)
  if (membershipChanged || 'full_name' in patch || 'role' in patch) {
    try {
      await updateEmailRegistry(target.email, {
        full_name: target.full_name,
        role: target.role,
        is_active: target.is_active
      });
    } catch (err) {
      console.error('Failed to update email registry:', err);
    }
  }
  
  if (membershipChanged) { await ensureDefaultChannels(req.db, me.workspace_id); emitChange('chat_channels'); }
  emitChange('profiles');
  const out = await User.findById(target._id).populate({ path: 'department', select: 'name' });
  res.json(new apiResponse(200, json(out)));
});

export const setProfilePassword = asyncHandler(async (req, res) => {
  const me   = req.user;
  requireAdmin(me);
  const User   = getUserModel(req.db);
  const target = await User.findById(idParam(req.params.id));
  if (!target || !sameId(target.workspace_id, me.workspace_id)) return res.status(404).json(new apiResponse(404, null, 'Not found'));
  if (sameId(target._id, me._id)) return res.status(400).json(new apiResponse(400, null, 'Use Settings → Security to change your own password.'));
  if (!isSuper(me)) {
    const ownDept = target.department_id && sameId(target.department_id, me.department_id);
    if (!ownDept || target.role !== 'employee') return res.status(403).json(new apiResponse(403, null, 'Admins can only reset passwords of employees in their own department.'));
  }
  const pw = String(req.body.password || '');
  if (pw.length < 8)   return res.status(400).json(new apiResponse(400, null, 'Password must be at least 8 characters'));
  if (pw.length > 128) return res.status(400).json(new apiResponse(400, null, 'Password is too long'));
  target.password_hash  = await bcrypt.hash(pw, 10);
  target.token_version  = (target.token_version || 0) + 1;
  await target.save();
  res.json(new apiResponse(200, null, 'Password updated'));
});

export const deleteProfile = asyncHandler(async (req, res) => {
  requireAdmin(req.user);
  const User      = getUserModel(req.db);
  const Lead      = getLeadModel(req.db);
  const Client    = getClientModel(req.db);
  const FollowUp  = getFollowUpModel(req.db);
  const Task      = getTaskModel(req.db);
  const Activity  = getActivityModel(req.db);
  const target = await User.findOne({ _id: idParam(req.params.id), workspace_id: req.user.workspace_id });
  if (!target) return res.status(404).json(new apiResponse(404, null, 'Not found'));
  if (sameId(target._id, req.user._id)) return res.status(403).json(new apiResponse(403, null, 'You cannot delete your own account.'));
  if (target.is_owner || target.role === 'super_admin') return res.status(403).json(new apiResponse(403, null, 'Owner and super admin accounts cannot be deleted.'));
  if (!isSuper(req.user) && !(target.role === 'employee' && sameId(target.department_id, req.user.department_id))) return res.status(403).json(new apiResponse(403, null, 'You can only delete employees in your department.'));
  const checks = [[Lead,['assigned_to','shared_with','created_by']], [Client,['assigned_to','created_by']], [FollowUp,['assigned_to','created_by','attendees']], [Task,['assigned_to','created_by']], [Activity,['user_id']]];
  for (const [Model, fields] of checks) {
    if (await Model.exists({ workspace_id: req.user.workspace_id, $or: fields.map((f) => ({ [f]: target._id })) }))
      return res.status(400).json(new apiResponse(400, null, 'This employee has associated CRM records. Reassign their leads and work first.'));
  }
  await target.deleteOne();
  await ensureDefaultChannels(req.db, req.user.workspace_id);
  emitChange('profiles');
  emitChange('chat_channels');
  res.json(new apiResponse(200, null, 'Deleted'));
});

// ---- Reports ----
export const getAgentOutreach = asyncHandler(async (req, res) => {
  requireAdmin(req.user);
  const User     = getUserModel(req.db);
  const Lead     = getLeadModel(req.db);
  const Client   = getClientModel(req.db);
  const FollowUp = getFollowUpModel(req.db);
  const Activity = getActivityModel(req.db);
  const start = new Date(String(req.query.from || '')), end = new Date(String(req.query.to || ''));
  if (Number.isNaN(+start) || Number.isNaN(+end) || start > end || +end - +start > 366 * 86400000) return res.status(400).json(new apiResponse(400, null, 'Select a valid date range of up to 366 days.'));
  const people = (await User.find(profileScope(req.user)).select('full_name email role is_active').lean()).filter((p) => p.role !== 'super_admin');
  const ids = people.map((p) => p._id);
  const leadCounts = await Lead.aggregate([{ $match: { workspace_id: req.user.workspace_id, assigned_to: { $in: ids } } }, { $group: { _id: '$assigned_to', count: { $sum: 1 } } }]);
  const leadMap = Object.fromEntries(leadCounts.map((x) => [String(x._id), x.count]));
  const calls = await Activity.find({ workspace_id: req.user.workspace_id, user_id: { $in: ids }, type: 'call', created_at: { $gte: start, $lte: end } }).select('user_id created_at lead_id client_id metadata').lean();
  const followups = await FollowUp.find({ workspace_id: req.user.workspace_id, assigned_to: { $in: ids }, type: 'call', status: 'done', completed_at: { $gte: start, $lte: end } }).select('assigned_to completed_at').lean();
  const rows = people.map((p) => ({ id: String(p._id), full_name: p.full_name, email: p.email, role: p.role, is_active: p.is_active, leads_assigned: leadMap[String(p._id)] || 0, logged_calls: 0, answered_calls: 0, not_answered_calls: 0, talk_time_seconds: 0, completed_call_followups: 0, unique_leads_contacted: 0, hourly: Array.from({ length: 24 }, (_, hour) => ({ hour, calls: 0 })) }));
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  const contacted = {};
  for (const c of calls) {
    const id = String(c.user_id), r = byId[id];
    if (!r) continue;
    r.logged_calls++;
    const o = c.metadata?.outcome;
    if (o === 'answered') { r.answered_calls++; r.talk_time_seconds += Number(c.metadata?.duration_seconds) || 0; }
    else if (o === 'not_answered') r.not_answered_calls++;
    r.hourly[new Date(c.created_at).getUTCHours()].calls++;
    if (c.lead_id) (contacted[id] ||= new Set()).add(String(c.lead_id));
  }
  for (const c of followups) { const r = byId[String(c.assigned_to)]; if (r) r.completed_call_followups++; }
  for (const r of rows) r.unique_leads_contacted = contacted[r.id]?.size || 0;
  const recent = [...calls].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 500);
  const [leadsN, clientsN] = await Promise.all([
    Lead.find({ _id: { $in: recent.filter((c) => c.lead_id).map((c) => c.lead_id) } }).select('name').lean(),
    Client.find({ _id: { $in: recent.filter((c) => c.client_id).map((c) => c.client_id) } }).select('name').lean(),
  ]);
  const leadName = Object.fromEntries(leadsN.map((l) => [String(l._id), l.name]));
  const clientName = Object.fromEntries(clientsN.map((c) => [String(c._id), c.name]));
  const agentName = Object.fromEntries(rows.map((r) => [r.id, r.full_name]));
  const recent_calls = recent.map((c) => ({ agent: agentName[String(c.user_id)] || '—', contact: c.lead_id ? leadName[String(c.lead_id)] || 'Lead' : c.client_id ? clientName[String(c.client_id)] || 'Customer' : '—', kind: c.lead_id ? 'Lead' : c.client_id ? 'Customer' : '—', lead_id: c.lead_id ? String(c.lead_id) : null, client_id: c.client_id ? String(c.client_id) : null, at: c.created_at, outcome: c.metadata?.outcome || null, duration_seconds: Number(c.metadata?.duration_seconds) || 0 }));
  res.json(new apiResponse(200, { from: start.toISOString(), to: end.toISOString(), rows, recent_calls }));
});

export const getCallsReport = asyncHandler(async (req, res) => {
  requireAdmin(req.user);
  const User     = getUserModel(req.db);
  const Lead     = getLeadModel(req.db);
  const Client   = getClientModel(req.db);
  const Activity = getActivityModel(req.db);
  const start = new Date(String(req.query.from || '')), end = new Date(String(req.query.to || ''));
  if (Number.isNaN(+start) || Number.isNaN(+end) || start > end || +end - +start > 366 * 86400000) return res.status(400).json(new apiResponse(400, null, 'Select a valid date range of up to 366 days.'));
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize, 10) || 20));
  const people = (await User.find(profileScope(req.user)).select('full_name role').lean()).filter((p) => p.role !== 'super_admin');
  const nameById = Object.fromEntries(people.map((p) => [String(p._id), p.full_name]));
  let ids = people.map((p) => p._id);
  const agentId = String(req.query.agent || '').trim();
  if (agentId) ids = ids.filter((id) => String(id) === agentId);
  const and = [{ workspace_id: req.user.workspace_id }, { type: 'call' }, { user_id: { $in: ids } }, { created_at: { $gte: start, $lte: end } }];
  const type = String(req.query.type || '').toLowerCase();
  if (type === 'lead') and.push({ lead_id: { $ne: null } });
  else if (type === 'customer') and.push({ client_id: { $ne: null } });
  const outcome = String(req.query.outcome || '').toLowerCase();
  if (outcome === 'answered' || outcome === 'not_answered') and.push({ 'metadata.outcome': outcome });
  else if (outcome === 'none') and.push({ $or: [{ 'metadata.outcome': null }, { 'metadata.outcome': { $exists: false } }] });
  const q = String(req.query.q || '').trim();
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const [leadsM, clientsM] = await Promise.all([Lead.find({ workspace_id: req.user.workspace_id, name: rx }).select('_id').lean(), Client.find({ workspace_id: req.user.workspace_id, name: rx }).select('_id').lean()]);
    and.push({ $or: [{ lead_id: { $in: leadsM.map((l) => l._id) } }, { client_id: { $in: clientsM.map((c) => c._id) } }, { user_id: { $in: people.filter((p) => rx.test(p.full_name || '')).map((p) => p._id) } }] });
  }
  const match = { $and: and };
  const total = await Activity.countDocuments(match);
  const docs  = await Activity.find(match).select('user_id created_at lead_id client_id metadata').sort({ created_at: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean();
  const [leadsN, clientsN] = await Promise.all([Lead.find({ _id: { $in: docs.filter((c) => c.lead_id).map((c) => c.lead_id) } }).select('name').lean(), Client.find({ _id: { $in: docs.filter((c) => c.client_id).map((c) => c.client_id) } }).select('name').lean()]);
  const leadName = Object.fromEntries(leadsN.map((l) => [String(l._id), l.name]));
  const clientName = Object.fromEntries(clientsN.map((c) => [String(c._id), c.name]));
  const rows = docs.map((c) => ({ agent: nameById[String(c.user_id)] || '—', contact: c.lead_id ? leadName[String(c.lead_id)] || 'Lead' : c.client_id ? clientName[String(c.client_id)] || 'Customer' : '—', kind: c.lead_id ? 'Lead' : c.client_id ? 'Customer' : '—', lead_id: c.lead_id ? String(c.lead_id) : null, client_id: c.client_id ? String(c.client_id) : null, at: c.created_at, outcome: c.metadata?.outcome || null, duration_seconds: Number(c.metadata?.duration_seconds) || 0 }));
  res.json(new apiResponse(200, { rows, total, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)) }));
});

// GET /api/reports/my-calls - User's own call log
export const getMyCalls = asyncHandler(async (req, res) => {
  const Lead     = getLeadModel(req.db);
  const Client   = getClientModel(req.db);
  const Activity = getActivityModel(req.db);
  
  const start = new Date(String(req.query.from || ''));
  const end = new Date(String(req.query.to || ''));
  if (Number.isNaN(+start) || Number.isNaN(+end) || start > end || +end - +start > 366 * 86400000) {
    return res.status(400).json(new apiResponse(400, null, 'Select a valid date range of up to 366 days.'));
  }
  
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize, 10) || 20));
  
  const base = {
    workspace_id: req.user.workspace_id,
    user_id: req.user._id,
    type: 'call',
    created_at: { $gte: start, $lte: end },
  };
  
  // Totals across all my calls in the range
  const forTotals = await Activity.find(base).select('metadata').lean();
  let answered = 0;
  let notAnswered = 0;
  let talk = 0;
  for (const c of forTotals) {
    const o = c.metadata?.outcome;
    if (o === 'answered') {
      answered++;
      talk += Number(c.metadata?.duration_seconds) || 0;
    } else if (o === 'not_answered') notAnswered++;
  }
  
  const and = [base];
  const type = String(req.query.type || '').toLowerCase();
  if (type === 'lead') and.push({ lead_id: { $ne: null } });
  else if (type === 'customer') and.push({ client_id: { $ne: null } });
  
  const outcome = String(req.query.outcome || '').toLowerCase();
  if (outcome === 'answered' || outcome === 'not_answered') {
    and.push({ 'metadata.outcome': outcome });
  } else if (outcome === 'none') {
    and.push({ $or: [{ 'metadata.outcome': null }, { 'metadata.outcome': { $exists: false } }] });
  }
  
  const q = String(req.query.q || '').trim();
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const [leadsM, clientsM] = await Promise.all([
      Lead.find({ workspace_id: req.user.workspace_id, name: rx }).select('_id').lean(),
      Client.find({ workspace_id: req.user.workspace_id, name: rx }).select('_id').lean(),
    ]);
    and.push({
      $or: [
        { lead_id: { $in: leadsM.map((l) => l._id) } },
        { client_id: { $in: clientsM.map((c) => c._id) } },
      ],
    });
  }
  
  const match = { $and: and };
  const total = await Activity.countDocuments(match);
  const docs = await Activity.find(match)
    .select('user_id created_at lead_id client_id metadata')
    .sort({ created_at: -1 })
    .skip((page - 1) * pageSize)
    .limit(pageSize)
    .lean();
  
  const lids = docs.map((d) => d.lead_id).filter(Boolean);
  const cids = docs.map((d) => d.client_id).filter(Boolean);
  const [leads, clients] = await Promise.all([
    lids.length ? Lead.find({ _id: { $in: lids } }).select('name').lean() : [],
    cids.length ? Client.find({ _id: { $in: cids } }).select('name').lean() : [],
  ]);
  
  const lMap = Object.fromEntries(leads.map((l) => [String(l._id), l.name]));
  const cMap = Object.fromEntries(clients.map((c) => [String(c._id), c.name]));
  
  const rows = docs.map((d) => ({
    id: d._id,
    created_at: d.created_at,
    type: d.lead_id ? 'lead' : d.client_id ? 'customer' : 'general',
    lead_name: d.lead_id ? lMap[String(d.lead_id)] : null,
    customer_name: d.client_id ? cMap[String(d.client_id)] : null,
    outcome: d.metadata?.outcome || null,
    duration_seconds: d.metadata?.duration_seconds || null,
    notes: d.metadata?.notes || null,
  }));
  
  res.json(new apiResponse(200, {
    rows,
    page,
    pageSize,
    total,
    answered,
    not_answered: notAnswered,
    talk_time_seconds: talk,
  }));
});

export const getEmployeePerformance = asyncHandler(async (req, res) => {
  const u        = req.user;
  const User     = getUserModel(req.db);
  const Lead     = getLeadModel(req.db);
  const Client   = getClientModel(req.db);
  const FollowUp = getFollowUpModel(req.db);
  const Task     = getTaskModel(req.db);
  const Payment  = getPaymentModel(req.db);
  const Activity = getActivityModel(req.db);
  const scope = scopeFilter(u), since30 = new Date(Date.now() - 30 * 86400_000), now = new Date();
  const people = await User.find(profileScope(u)).populate({ path: 'department', select: 'name' }).lean();
  const countBy = async (Model, match) => Object.fromEntries((await Model.aggregate([{ $match: { ...scope, ...match } }, { $group: { _id: '$assigned_to', n: { $sum: 1 } } }])).map((r) => [String(r._id), r.n]));
  const [leadsAssigned, leadsWon, leads30, clients, fuDone, fuOverdue, tasksDone, tasksOpen] = await Promise.all([countBy(Lead, {}), countBy(Lead, { status: 'sale_done' }), countBy(Lead, { created_at: { $gte: since30 } }), countBy(Client, {}), countBy(FollowUp, { status: 'done', completed_at: { $gte: since30 } }), countBy(FollowUp, { status: 'pending', due_at: { $lt: now } }), countBy(Task, { status: 'done', completed_at: { $gte: since30 } }), countBy(Task, { status: { $ne: 'done' } })]);
  const visibleClients = await Client.find(scope).select('_id assigned_to').lean();
  const ownerOf = Object.fromEntries(visibleClients.map((c) => [String(c._id), String(c.assigned_to)]));
  const paid = await Payment.aggregate([{ $match: { status: 'paid', client_id: { $in: visibleClients.map((c) => c._id) } } }, { $group: { _id: '$client_id', s: { $sum: '$amount' } } }]);
  const revenue = {};
  for (const p of paid) { const o = ownerOf[String(p._id)]; if (o) revenue[o] = (revenue[o] || 0) + p.s; }
  const { leadIds, clientIds } = await visibleIds(req.db, u);
  const actMatch = leadIds ? { workspace_id: u.workspace_id, $or: [{ lead_id: { $in: leadIds } }, { client_id: { $in: clientIds } }] } : { workspace_id: u.workspace_id };
  const lastAct = await Promise.all(people.map((p) => Activity.findOne({ ...actMatch, user_id: p._id }).sort({ created_at: -1 }).select('created_at').lean()));
  const last = Object.fromEntries(people.map((p, i) => [String(p._id), lastAct[i]?.created_at || null]));
  const rows = people.map((p) => { const id = String(p._id); return { id, full_name: p.full_name, email: p.email, role: p.role, department_id: p.department_id ? String(p.department_id) : null, department_name: p.department?.name ?? null, is_active: p.is_active, leads_assigned: leadsAssigned[id] || 0, leads_won: leadsWon[id] || 0, leads_last_30d: leads30[id] || 0, clients_assigned: clients[id] || 0, followups_done_30d: fuDone[id] || 0, followups_overdue: fuOverdue[id] || 0, tasks_done_30d: tasksDone[id] || 0, tasks_open: tasksOpen[id] || 0, revenue_collected: Math.round((revenue[id] || 0) * 100) / 100, last_activity_at: last[id] || null }; });
  rows.sort((a, b) => b.leads_won - a.leads_won);
  res.json(new apiResponse(200, rows));
});
