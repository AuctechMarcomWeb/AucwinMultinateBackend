import ContactInquiry from '../models/schemas/ContactInquiry.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { apiResponse }  from '../utils/apiResponse.js';

/* GET /api/contact/all */
export const getAllInquiries = asyncHandler(async (req, res) => {
  const { page = 1, limit = 10, search = '', status } = req.query;

  const filter = {};
  if (status) filter.status = status;
  if (search.trim()) {
    filter.$or = [
      { name:    { $regex: search.trim(), $options: 'i' } },
      { email:   { $regex: search.trim(), $options: 'i' } },
      { message: { $regex: search.trim(), $options: 'i' } },
      { subject: { $regex: search.trim(), $options: 'i' } },
    ];
  }

  const pageNum  = Math.max(1, parseInt(page)  || 1);
  const limitNum = Math.max(1, parseInt(limit) || 10);

  const [inquiries, total] = await Promise.all([
    ContactInquiry.find(filter).sort({ createdAt: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum).lean(),
    ContactInquiry.countDocuments(filter),
  ]);

  res.json(new apiResponse(200, {
    inquiries,
    total,
    totalPages:  Math.ceil(total / limitNum),
    currentPage: pageNum,
  }, 'Inquiries fetched'));
});

/* POST /api/contact  — public, no auth (website form submit) */
export const createInquiry = asyncHandler(async (req, res) => {
  const { name, email, phone, subject, message } = req.body;
  if (!name?.trim())    return res.status(400).json(new apiResponse(400, null, 'Name is required'));
  if (!email?.trim())   return res.status(400).json(new apiResponse(400, null, 'Email is required'));
  if (!message?.trim()) return res.status(400).json(new apiResponse(400, null, 'Message is required'));

  const inquiry = await ContactInquiry.create({
    name: name.trim(), email: email.trim().toLowerCase(),
    phone: phone?.trim() || null,
    subject: subject?.trim() || null,
    message: message.trim(),
  });
  res.status(201).json(new apiResponse(201, inquiry, 'Inquiry submitted successfully'));
});

/* PUT /api/contact/update/:id */
export const updateInquiry = asyncHandler(async (req, res) => {
  const inquiry = await ContactInquiry.findById(req.params.id);
  if (!inquiry) return res.status(404).json(new apiResponse(404, null, 'Inquiry not found'));

  const { status } = req.body;
  if (status && ['PENDING', 'REVIEWED', 'RESOLVED'].includes(status)) {
    inquiry.status = status;
  }
  await inquiry.save();
  res.json(new apiResponse(200, inquiry, 'Inquiry updated'));
});

/* DELETE /api/contact/delete/:id */
export const deleteInquiry = asyncHandler(async (req, res) => {
  const inquiry = await ContactInquiry.findById(req.params.id);
  if (!inquiry) return res.status(404).json(new apiResponse(404, null, 'Inquiry not found'));
  await inquiry.deleteOne();
  res.json(new apiResponse(200, null, 'Inquiry deleted'));
});
