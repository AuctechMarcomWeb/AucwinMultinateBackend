/**
 * tenantSupport.controller.js
 *
 * Workspace users (super_admin / admin / employee) apni tickets raise
 * karte hain — tickets main DB ke Support model mein store hoti hain
 * taaki CRM Admin panel (AucwinCrmManagment-system) unhe seedha dekh sake.
 *
 * Routes: /api/my-support
 */
import { Readable }     from 'stream';
import Support          from '../models/schemas/Support.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { apiResponse }  from '../utils/apiResponse.js';
import config           from '../config/index.js';

/* ── Cloudinary upload helper ─────────────────────────────── */
async function uploadToCloudinary(buffer, mimetype) {
  const cloudinary = await import('cloudinary').then(
    (m) => m.v2 || m.default?.v2 || m.default,
  );
  cloudinary.config({
    cloud_name: config.cloudinary.cloud,
    api_key:    config.cloudinary.key,
    api_secret: config.cloudinary.secret,
  });
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { resource_type: 'auto', folder: config.cloudinary.folder || 'aucwin-crm/support' },
      (err, result) => (err ? reject(err) : resolve(result.secure_url)),
    );
    Readable.from(buffer).pipe(stream);
  });
}

/* ─────────────────────────────────────────────────────────────
   GET /api/my-support
   Returns tickets raised by this workspace (schoolId = workspace_id)
   ───────────────────────────────────────────────────────────── */
export const getMyTickets = asyncHandler(async (req, res) => {
  const { page = 1, limit = 10 } = req.query;
  const workspaceId = req.user?.workspace_id || req.workspace?._id;

  if (!workspaceId)
    return res.status(400).json(new apiResponse(400, null, 'Workspace not identified'));

  const pageNum  = Math.max(1, parseInt(page)  || 1);
  const limitNum = Math.max(1, parseInt(limit) || 10);

  const filter = { schoolId: workspaceId };

  const [tickets, total] = await Promise.all([
    Support.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    Support.countDocuments(filter),
  ]);

  res.json(new apiResponse(200, { tickets, total, page: pageNum, limit: limitNum }, 'Tickets fetched'));
});

/* ─────────────────────────────────────────────────────────────
   POST /api/my-support   multipart/form-data
   Body fields: title, description, route (optional)
   File field:  attachment (optional image)
   ───────────────────────────────────────────────────────────── */
export const createTicket = asyncHandler(async (req, res) => {
  const { title, description, route } = req.body || {};

  if (!title?.trim())
    return res.status(400).json(new apiResponse(400, null, 'Title is required'));
  if (!description?.trim())
    return res.status(400).json(new apiResponse(400, null, 'Description is required'));

  const workspaceId = req.user?.workspace_id || req.workspace?._id;
  if (!workspaceId)
    return res.status(400).json(new apiResponse(400, null, 'Workspace not identified'));

  const userRole    = req.user?.role    || '';
  const raisedBy    = req.user?.full_name || req.user?.email || '';

  /* ── Handle image upload ── */
  let attachmentUrl = '';
  if (req.file) {
    if (config.cloudinary.enabled) {
      try {
        attachmentUrl = await uploadToCloudinary(req.file.buffer, req.file.mimetype);
      } catch (err) {
        console.error('[tenantSupport] Cloudinary error:', err.message);
        // base64 fallback for dev
        attachmentUrl = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
      }
    } else {
      // No Cloudinary — base64 fallback
      attachmentUrl = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
    }
  }

  const ticket = await Support.create({
    title:       title.trim(),
    description: description.trim(),
    schoolId:    workspaceId || null,
    route:       route?.trim() || '',
    attachment:  attachmentUrl,
    role:        userRole,
    raisedBy,
    status:      'OPEN',
  });

  res.status(201).json(new apiResponse(201, ticket, 'Support ticket raised successfully'));
});

/* ─────────────────────────────────────────────────────────────
   GET /api/my-support/:id
   ───────────────────────────────────────────────────────────── */
export const getTicketById = asyncHandler(async (req, res) => {
  const workspaceId = req.user?.workspace_id || req.workspace?._id;

  const ticket = await Support.findOne({
    _id: req.params.id,
    schoolId: workspaceId,     // workspace sirf apni ticket dekh sakti hai
  }).lean();

  if (!ticket)
    return res.status(404).json(new apiResponse(404, null, 'Ticket not found'));

  res.json(new apiResponse(200, ticket, 'Ticket fetched'));
});
