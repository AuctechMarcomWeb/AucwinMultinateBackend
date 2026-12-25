import { getActivityModel } from '../models/tenant/Activity.model.js';
import { parentDepartment, parentWorkspace } from './access.service.js';
import { emitChange } from '../utils/realtime.js';

export async function logActivity(db, {
  lead_id = null, client_id = null,
  type = 'note', title,
  body = null, metadata = {},
  user_id = null, department_id, workspace_id,
}) {
  const dept = department_id !== undefined ? department_id : await parentDepartment(db, lead_id, client_id);
  const ws   = workspace_id  !== undefined ? workspace_id  : await parentWorkspace(db, lead_id, client_id);

  const Activity = getActivityModel(db);
  const a = await Activity.create({
    workspace_id: ws, lead_id, client_id,
    type, title, body, metadata,
    user_id, department_id: dept,
  });
  emitChange('activities');
  return a;
}

export const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
