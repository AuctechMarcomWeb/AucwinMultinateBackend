import { getIntegrationModel, getIntegrationEventModel } from '../models/tenant/Integration.model.js';
import { getLeadModel, digits } from '../models/tenant/Lead.model.js';
import { getUserModel } from '../models/tenant/User.model.js';
import { getNoteModel } from '../models/tenant/Note.model.js';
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

  // REMOVED: Duplicate validation - always create new lead even if email/phone exists
  // This allows the same person to submit multiple forms with different data

  let dept = integ.department_id;
  if (!dept && integ.assign_to) {
    const User = getUserModel(db);
    dept = (await User.findById(integ.assign_to).select('department_id').lean())?.department_id || null;
  }
  const lead = await Lead.create({ workspace_id: integ.workspace_id, name: (p.name && String(p.name).trim()) || 'Unknown', phone: p.phone || null, email: email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : null, company: p.company || null, address: p.address || null, source: integ.kind === 'facebook' ? 'facebook' : 'website', notes: p.notes || null, assigned_to: integ.assign_to, department_id: dept, created_by: integ.created_by });
  await logActivity(db, { workspace_id: integ.workspace_id, lead_id: lead._id, type: 'created', title: 'Lead created', user_id: integ.created_by, department_id: lead.department_id });
  
  // Auto-create note with all capture details attached to this lead
  try {
    const Note = getNoteModel(db);
    
    // Build detailed note content from payload
    const noteDetails = [];
    noteDetails.push('📋 **Lead Capture Details**\n');
    noteDetails.push(`**Source:** ${integ.kind === 'facebook' ? 'Facebook Lead Ad' : 'Website Form'}`);
    noteDetails.push(`**Integration:** ${integ.name}`);
    noteDetails.push(`**Captured:** ${new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}\n`);
    
    // Add lead basic info
    if (p.name) noteDetails.push(`**Name:** ${p.name}`);
    if (p.email) noteDetails.push(`**Email:** ${p.email}`);
    if (p.phone) noteDetails.push(`**Phone:** ${p.phone}`);
    if (p.company) noteDetails.push(`**Company:** ${p.company}`);
    if (p.address) noteDetails.push(`**Address:** ${p.address}`);
    if (p.notes) noteDetails.push(`**Message:** ${p.notes}`);
    
    // Add all additional fields from payload
    if (payload && typeof payload === 'object') {
      noteDetails.push('\n**Additional Information:**');
      
      const skipFields = ['name', 'email', 'phone', 'company', 'address', 'message', 'notes', 'ip', 'origin', '_hp', 'website_url'];
      
      for (const [key, value] of Object.entries(payload)) {
        if (!skipFields.includes(key) && value !== null && value !== undefined && value !== '') {
          const label = key.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
          noteDetails.push(`**${label}:** ${value}`);
        }
      }
      
      // Add technical details at the end
      if (payload.ip) noteDetails.push(`\n**IP Address:** ${payload.ip}`);
      if (payload.origin) noteDetails.push(`**Origin:** ${payload.origin}`);
      if (payload.page) noteDetails.push(`**Page URL:** ${payload.page}`);
    }
    
    await Note.create({
      workspace_id: integ.workspace_id,
      lead_id: lead._id,          // ✅ Attached to this specific lead
      client_id: null,            // ✅ Not attached to client
      title: '📋 Lead Capture Details',
      body: noteDetails.join('\n'),
      color: 'blue',
      pinned: true,               // Pin to top for visibility
      created_by: integ.created_by || lead.assigned_to,
      department_id: lead.department_id,
    });
    
    emitChange('notes');
  } catch (err) {
    console.error('Failed to create lead capture note:', err);
    // Don't fail the entire lead creation if note creation fails
  }
  
  await Integration.updateOne({ _id: integ._id }, { $inc: { leads_received: 1 }, $set: { last_lead_at: new Date() } });
  await IntegrationEvent.create({ workspace_id: integ.workspace_id, integration_id: integ._id, lead_id: lead._id, status: 'created', detail: null, payload });
  emitChange('leads');
  emitChange('integrations');
  return lead._id;
}
