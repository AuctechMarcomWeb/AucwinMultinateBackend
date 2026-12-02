import Support       from '../models/schemas/Support.js';
import Workspace     from '../models/schemas/Workspace.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { apiResponse }  from '../utils/apiResponse.js';

/* ─────────────────────────────────────────────────────────────
   GET /api/support/all
   Query: page, limit, search, status, schoolId, role, fromDate, toDate
   ───────────────────────────────────────────────────────────── */
export const getAllSupports = asyncHandler(async (req, res) => {
  const {
    page      = 1,
    limit     = 10,
    search    = '',
    status,
    schoolId,
    role,
    fromDate,
    toDate,
  } = req.query;

  const filter = {};

  /* text search on title + description */
  if (search.trim()) {
    filter.$or = [
      { title:       { $regex: search.trim(), $options: 'i' } },
      { description: { $regex: search.trim(), $options: 'i' } },
      { ticketNo:    { $regex: search.trim(), $options: 'i' } },
    ];
  }

  if (status)   filter.status   = status;
  if (schoolId) filter.schoolId = schoolId;
  if (role)     filter.role     = role;

  /* date range on createdAt */
  if (fromDate || toDate) {
    filter.createdAt = {};
    if (fromDate) filter.createdAt.$gte = new Date(fromDate);
    if (toDate) {
      const end = new Date(toDate);
      end.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
  }

  const pageNum  = Math.max(1, parseInt(page)  || 1);
  const limitNum = Math.max(1, parseInt(limit) || 10);

  const [supports, total] = await Promise.all([
    Support.find(filter)
      .populate('schoolId', 'name subdomain logo software')
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    Support.countDocuments(filter),
  ]);

  res.json(new apiResponse(200, {
    supports,
    totalSupports: total,
    totalPages:    Math.ceil(total / limitNum),
    currentPage:   pageNum,
  }, 'Supports fetched'));
});

/* ─────────────────────────────────────────────────────────────
   POST /api/support/create
   Body: title, description, schoolId, route, attachment, role, raisedBy
   ───────────────────────────────────────────────────────────── */
export const createSupport = asyncHandler(async (req, res) => {
  const { title, description, schoolId, route, attachment, role, raisedBy } = req.body;

  if (!title?.trim())       return res.status(400).json(new apiResponse(400, null, 'Title is required'));
  if (!description?.trim()) return res.status(400).json(new apiResponse(400, null, 'Description is required'));

  /* Verify schoolId exists (optional field) */
  if (schoolId) {
    const ws = await Workspace.findById(schoolId).lean();
    if (!ws) return res.status(404).json(new apiResponse(404, null, 'Company/Workspace not found'));
  }

  const support = await Support.create({
    title:       title.trim(),
    description: description.trim(),
    schoolId:    schoolId || null,
    route:       route       || '',
    attachment:  attachment  || '',
    role:        role        || '',
    raisedBy:    raisedBy    || '',
  });

  res.status(201).json(new apiResponse(201, support, 'Support ticket created'));
});

/* ─────────────────────────────────────────────────────────────
   GET /api/support/:id
   ───────────────────────────────────────────────────────────── */
export const getSupportById = asyncHandler(async (req, res) => {
  const support = await Support.findById(req.params.id)
    .populate('schoolId', 'name subdomain logo software')
    .lean();

  if (!support) return res.status(404).json(new apiResponse(404, null, 'Support ticket not found'));

  res.json(new apiResponse(200, support, 'Support fetched'));
});

/* ─────────────────────────────────────────────────────────────
   PUT /api/support/update/:id
   Body: status, adminReply
   ───────────────────────────────────────────────────────────── */
export const updateSupport = asyncHandler(async (req, res) => {
  const support = await Support.findById(req.params.id);
  if (!support) return res.status(404).json(new apiResponse(404, null, 'Support ticket not found'));

  const { status, adminReply, title, description, route, attachment } = req.body;

  if (status      !== undefined) support.status      = status;
  if (adminReply  !== undefined) support.adminReply  = adminReply;
  if (title       !== undefined) support.title       = title.trim();
  if (description !== undefined) support.description = description.trim();
  if (route       !== undefined) support.route       = route;
  if (attachment  !== undefined) support.attachment  = attachment;

  await support.save();

  res.json(new apiResponse(200, support, 'Support updated successfully'));
});

/* ─────────────────────────────────────────────────────────────
   DELETE /api/support/delete/:id
   ───────────────────────────────────────────────────────────── */
export const deleteSupport = asyncHandler(async (req, res) => {
  const support = await Support.findById(req.params.id);
  if (!support) return res.status(404).json(new apiResponse(404, null, 'Support ticket not found'));

  await support.deleteOne();

  res.json(new apiResponse(200, null, 'Support ticket deleted'));
});
