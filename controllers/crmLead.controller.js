/**
 * crmLead.controller.js
 * Platform-level CRM lead / registration management.
 *
 * Public  : POST /api/crm-leads/register   (anyone can submit interest)
 * Owner   : GET/PATCH/DELETE               (platform owner only)
 */
import CrmLead   from '../models/schemas/CrmLead.js';
import Workspace from '../models/schemas/Workspace.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { apiResponse }  from '../utils/apiResponse.js';
import { idParam }      from '../utils/http.js';

/* ─── helpers ─────────────────────────────────────────── */
function buildFilter(query) {
  const { search, status, priority, source, is_converted, trial_requested } = query;
  const filter = {};
  if (search) {
    filter.$or = [
      { full_name:    { $regex: search, $options: 'i' } },
      { email:        { $regex: search, $options: 'i' } },
      { company_name: { $regex: search, $options: 'i' } },
      { phone:        { $regex: search, $options: 'i' } },
    ];
  }
  if (status)   filter.status   = status;
  if (priority) filter.priority = priority;
  if (source)   filter.source   = source;
  if (is_converted   !== undefined && is_converted   !== '') filter.is_converted   = is_converted   === 'true';
  if (trial_requested !== undefined && trial_requested !== '') filter.trial_requested = trial_requested === 'true';
  return filter;
}

/* ─────────────────────────────────────────────────────── */

/**
 * PUBLIC — POST /api/crm-leads/register
 * Anyone (from landing page / contact form) can submit.
 */
export const publicRegister = asyncHandler(async (req, res) => {
  const {
    full_name, email, phone, company_name, designation,
    message, team_size, software_interest, source, trial_requested,
  } = req.body;

  if (!full_name || !full_name.trim())
    return res.status(400).json(new apiResponse(400, null, 'Full name is required'));
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim()))
    return res.status(400).json(new apiResponse(400, null, 'A valid email is required'));

  // Allow duplicate emails (same person can re-enquire); just create a new lead.
  const lead = await CrmLead.create({
    full_name:    String(full_name).trim(),
    email:        String(email).trim().toLowerCase(),
    phone:        phone        ? String(phone).trim()        : null,
    company_name: company_name ? String(company_name).trim() : null,
    designation:  designation  ? String(designation).trim()  : null,
    message:      message      ? String(message).trim()      : null,
    team_size:    team_size    ? Number(team_size)           : null,
    software_interest: Array.isArray(software_interest) ? software_interest : ['crm'],
    source:        ['website','referral','social_media','facebook','phone','walk_in','advertisement','other']
                     .includes(source) ? source : 'website',
    trial_requested: trial_requested === true || trial_requested === 'true',
    status:   'new',
  });

  res.status(201).json(new apiResponse(201, { id: String(lead._id) }, 'Thank you! We will contact you shortly.'));
});

/**
 * OWNER — GET /api/crm-leads
 * List leads with filters, search, pagination.
 */
export const getLeads = asyncHandler(async (req, res) => {
  const {
    page  = 1,
    limit = 20,
    sort  = '-created_at',
    isPagination,
  } = req.query;

  const filter    = buildFilter(req.query);
  const pageNum   = Math.max(1, parseInt(page)  || 1);
  const limitNum  = Math.max(1, Math.min(100, parseInt(limit) || 20));
  const usePaging = isPagination === 'true' || isPagination === true;

  const [leads, total] = usePaging
    ? await Promise.all([
        CrmLead.find(filter).sort(sort).skip((pageNum - 1) * limitNum).limit(limitNum).lean(),
        CrmLead.countDocuments(filter),
      ])
    : [await CrmLead.find(filter).sort(sort).lean(), null];

  res.json(new apiResponse(200, usePaging
    ? { list: leads, total, page: pageNum, limit: limitNum }
    : leads
  ));
});

/**
 * OWNER — GET /api/crm-leads/stats
 * Dashboard stats for leads.
 */
export const getLeadStats = asyncHandler(async (_req, res) => {
  const [
    total,
    newLeads,
    contacted,
    demoScheduled,
    demoDone,
    converted,
    lost,
    junk,
    trialRequested,
    thisMonth,
  ] = await Promise.all([
    CrmLead.countDocuments(),
    CrmLead.countDocuments({ status: 'new' }),
    CrmLead.countDocuments({ status: 'contacted' }),
    CrmLead.countDocuments({ status: 'demo_scheduled' }),
    CrmLead.countDocuments({ status: 'demo_done' }),
    CrmLead.countDocuments({ status: 'converted' }),
    CrmLead.countDocuments({ status: 'lost' }),
    CrmLead.countDocuments({ status: 'junk' }),
    CrmLead.countDocuments({ trial_requested: true }),
    CrmLead.countDocuments({
      created_at: { $gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) },
    }),
  ]);

  res.json(new apiResponse(200, {
    total, new: newLeads, contacted, demo_scheduled: demoScheduled,
    demo_done: demoDone, converted, lost, junk,
    trial_requested: trialRequested, this_month: thisMonth,
    conversion_rate: total > 0 ? +((converted / total) * 100).toFixed(1) : 0,
  }));
});

/**
 * OWNER — GET /api/crm-leads/:id
 */
export const getLeadById = asyncHandler(async (req, res) => {
  const lead = await CrmLead.findById(idParam(req.params.id)).lean();
  if (!lead) return res.status(404).json(new apiResponse(404, null, 'Lead not found'));
  res.json(new apiResponse(200, lead));
});

/**
 * OWNER — PATCH /api/crm-leads/:id
 * Update status, priority, notes, next_followup, etc.
 */
export const updateLead = asyncHandler(async (req, res) => {
  const lead = await CrmLead.findById(idParam(req.params.id));
  if (!lead) return res.status(404).json(new apiResponse(404, null, 'Lead not found'));

  const ALLOWED = [
    'status', 'priority', 'notes', 'next_followup',
    'phone', 'company_name', 'designation', 'team_size',
    'source', 'trial_requested', 'trial_expires',
    'software_interest', 'message',
  ];

  ALLOWED.forEach((k) => {
    if (req.body[k] !== undefined) lead[k] = req.body[k];
  });

  // Convert lead → workspace link
  if (req.body.workspace_id && !lead.is_converted) {
    const ws = await Workspace.findById(idParam(req.body.workspace_id)).lean();
    if (!ws) return res.status(400).json(new apiResponse(400, null, 'Workspace not found'));
    lead.workspace_id  = ws._id;
    lead.is_converted  = true;
    lead.converted_at  = new Date();
    lead.status        = 'converted';
  }

  await lead.save();
  res.json(new apiResponse(200, lead, 'Lead updated'));
});

/**
 * OWNER — DELETE /api/crm-leads/:id
 */
export const deleteLead = asyncHandler(async (req, res) => {
  const lead = await CrmLead.findById(idParam(req.params.id));
  if (!lead) return res.status(404).json(new apiResponse(404, null, 'Lead not found'));
  await lead.deleteOne();
  res.json(new apiResponse(200, null, 'Lead deleted'));
});

/**
 * OWNER — POST /api/crm-leads/:id/convert
 * Quick action: convert lead → create workspace in one shot.
 */
export const convertLead = asyncHandler(async (req, res) => {
  const lead = await CrmLead.findById(idParam(req.params.id));
  if (!lead) return res.status(404).json(new apiResponse(404, null, 'Lead not found'));
  if (lead.is_converted) return res.status(400).json(new apiResponse(400, null, 'Lead already converted'));

  // Workspace creation is handled by the caller (platform/companies POST).
  // This endpoint just marks the lead as converted and links the workspace.
  const { workspace_id } = req.body;
  if (!workspace_id) return res.status(400).json(new apiResponse(400, null, 'workspace_id is required'));

  const ws = await Workspace.findById(idParam(workspace_id)).lean();
  if (!ws) return res.status(400).json(new apiResponse(400, null, 'Workspace not found'));

  lead.workspace_id = ws._id;
  lead.is_converted = true;
  lead.converted_at = new Date();
  lead.status       = 'converted';
  await lead.save();

  res.json(new apiResponse(200, lead, `Lead converted → workspace "${ws.name}"`));
});
