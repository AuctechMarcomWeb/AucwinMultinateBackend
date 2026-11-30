import { getIntegrationModel, getIntegrationEventModel } from '../models/tenant/Integration.model.js';
import { getLeadModel, digits } from '../models/tenant/Lead.model.js';
import { getUserModel } from '../models/tenant/User.model.js';
import { logActivity } from '../services/activity.service.js';
import { emitChange }  from './realtime.js';
import { escapeRegex } from './http.js';

export async function ingestIntegrationLead(db, integrationId, p, payload = null) {
  const Integration      = getIntegrationModel(db);
  const IntegrationEvent = getIntegrationEventModel(db);
  const Lead             = getLeadModel(db);

  const integ = await Integration.findOne({ _id: integrationId, enabled: true });
  if (!integ) throw new Error('Integration disabled or not found');

  const email       = p.email ? String(p.email).trim() : null;
  const phoneDigits = digits(p.phone);

  // De-duplicate on email/phone within 30 days
  const or = [];
  if (email)       or.push({ email: new RegExp(`^${escapeRegex(email)}$`, 'i') });
  if (phoneDigits) or.push({ phone_digits: phoneDigits });
  const existing = or.length
    ? await Lead.findOne({ workspace_id: integ.workspace_id, $or: or }).sort({ created_at: -1 })
    : null;
  if (existing && existing.created_at > new Date(Date.now() - 30 * 86400_000)) {
    await IntegrationEvent.create({ workspace_id: integ.workspace_id, integration_id: integ._id, lead_id: existing._id, status: 'duplicate', detail: 'Matched existing lead', payload });
    await logActivity(db, { workspace_id: integ.workspace_id, lead_id: existing._id, type: 'system', title: `New enquiry via ${integ.name}`, body: p.notes || '', department_id: integ.department_id });
    return existing._id;
  }

  let dept = integ.department_id;
  if (!dept && integ.assign_to) {
    const User = getUserModel(db);
    dept = (await User.findById(integ.assign_to).select('department_id').lean())?.department_id || null;
  }
  const lead = await Lead.create({ workspace_id: integ.workspace_id, name: (p.name && String(p.name).trim()) || 'Unknown', phone: p.phone || null, email: email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : null, company: p.company || null, address: p.address || null, source: integ.kind === 'facebook' ? 'facebook' : 'website', notes: p.notes || null, assigned_to: integ.assign_to, department_id: dept, created_by: integ.created_by });
  await logActivity(db, { workspace_id: integ.workspace_id, lead_id: lead._id, type: 'created', title: 'Lead created', user_id: integ.created_by, department_id: lead.department_id });
  await Integration.updateOne({ _id: integ._id }, { $inc: { leads_received: 1 }, $set: { last_lead_at: new Date() } });
  await IntegrationEvent.create({ workspace_id: integ.workspace_id, integration_id: integ._id, lead_id: lead._id, status: 'created', detail: null, payload });
  emitChange('leads');
  emitChange('integrations');
  return lead._id;
}
