/**
 * Permission service — all DB calls use req.db (workspace connection).
 * Pass `db` explicitly rather than relying on a shared connection.
 */
import { getUserModel }   from '../models/tenant/User.model.js';
import { getLeadModel }   from '../models/tenant/Lead.model.js';
import { getClientModel } from '../models/tenant/Client.model.js';
import { sameId, forbidden, notFound } from '../utils/http.js';

export const isAdmin = (u) => u.role === 'admin' || u.role === 'super_admin';
export const isSuper = (u) => u.role === 'super_admin';

export function scopeFilter(u) {
  const ws = { workspace_id: u.workspace_id };
  if (u.role === 'super_admin') return ws;
  if (u.role === 'admin') {
    const ids = u.subordinate_ids || [u._id];
    return { ...ws, $or: [{ assigned_to: { $in: ids } }, { created_by: { $in: ids } }, { shared_with: { $in: ids } }] };
  }
  return { ...ws, $or: [{ assigned_to: u._id }, { created_by: u._id }, { shared_with: u._id }] };
}

export function canAccess(u, rec) {
  if (!rec) return false;
  if (!sameId(rec.workspace_id, u.workspace_id)) return false;
  if (u.role === 'super_admin') return true;
  if (u.role === 'admin') {
    const ids = (u.subordinate_ids || [u._id]).map(String);
    return ids.includes(String(rec.assigned_to)) || ids.includes(String(rec.created_by)) ||
      (Array.isArray(rec.shared_with) && rec.shared_with.some((x) => ids.includes(String(x))));
  }
  return sameId(rec.assigned_to, u._id) || sameId(rec.created_by, u._id) ||
    (Array.isArray(rec.shared_with) && rec.shared_with.some((x) => sameId(x, u._id)));
}

export async function canAssignTo(db, u, targetId) {
  if (!targetId) return true;
  const User = getUserModel(db);
  const t = await User.findById(targetId).select('role manager_id workspace_id').lean();
  if (!t || !sameId(t.workspace_id, u.workspace_id)) return false;
  if (u.role === 'super_admin') return true;
  if (sameId(targetId, u._id)) return true;
  if (u.role === 'admin') {
    const ids = (u.subordinate_ids || [u._id]).map(String);
    return t.role === 'employee' && ids.includes(String(targetId));
  }
  return false;
}

export async function stampOwnership(db, u, data, options = {}) {
  data.workspace_id = u.workspace_id;
  data.created_by   = u._id;
  if (u.role === 'employee' || (!options.preserveUnassigned && !data.assigned_to))
    data.assigned_to = u._id;
  if (!data.department_id) {
    const User = getUserModel(db);
    const a = await User.findById(data.assigned_to).select('department_id').lean();
    data.department_id = (a && a.department_id) || u.department_id || null;
  }
  return data;
}

export async function loadAccessible(Model, u, id) {
  const rec = await Model.findById(id);
  if (!rec || !canAccess(u, rec)) throw notFound();
  return rec;
}

export async function canAccessParent(db, u, leadId, clientId) {
  if (leadId) {
    const l = await getLeadModel(db).findById(leadId).select('department_id assigned_to created_by workspace_id').lean();
    if (l) return canAccess(u, l);
  }
  if (clientId) {
    const c = await getClientModel(db).findById(clientId).select('department_id assigned_to created_by workspace_id').lean();
    if (c) return canAccess(u, c);
  }
  return false;
}

export async function assertParent(db, u, leadId, clientId) {
  if (!(await canAccessParent(db, u, leadId, clientId)))
    throw notFound('Record not found or access denied');
}

export async function parentDepartment(db, leadId, clientId) {
  if (clientId) {
    const c = await getClientModel(db).findById(clientId).select('department_id').lean();
    if (c) return c.department_id;
  }
  if (leadId) {
    const l = await getLeadModel(db).findById(leadId).select('department_id').lean();
    if (l) return l.department_id;
  }
  return null;
}

export async function parentWorkspace(db, leadId, clientId) {
  if (clientId) {
    const c = await getClientModel(db).findById(clientId).select('workspace_id').lean();
    if (c) return c.workspace_id;
  }
  if (leadId) {
    const l = await getLeadModel(db).findById(leadId).select('workspace_id').lean();
    if (l) return l.workspace_id;
  }
  return null;
}

export async function visibleIds(db, u) {
  if (u.role === 'super_admin') return { leadIds: null, clientIds: null };
  const f = scopeFilter(u);
  const [leadIds, clientIds] = await Promise.all([
    getLeadModel(db).find(f).distinct('_id'),
    getClientModel(db).find(f).distinct('_id'),
  ]);
  return { leadIds, clientIds };
}

export function requireAdmin(u) { if (!isAdmin(u)) throw forbidden(); }
export function requireSuper(u) { if (!isSuper(u)) throw forbidden(); }
