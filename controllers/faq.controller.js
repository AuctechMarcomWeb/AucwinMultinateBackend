import FAQ            from '../models/schemas/FAQ.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { apiResponse }  from '../utils/apiResponse.js';

/* GET /api/faq */
export const getFAQs = asyncHandler(async (req, res) => {
  const { page = 1, limit = 10, isPagination = 'true', search = '', category } = req.query;

  const filter = {};
  if (category)      filter.category = category;
  if (search.trim()) filter.$or = [
    { question: { $regex: search.trim(), $options: 'i' } },
    { answer:   { $regex: search.trim(), $options: 'i' } },
    { category: { $regex: search.trim(), $options: 'i' } },
  ];

  const usePaging = isPagination === 'true';
  const pageNum   = Math.max(1, parseInt(page)  || 1);
  const limitNum  = Math.max(1, parseInt(limit) || 10);

  const [faqs, total] = usePaging
    ? await Promise.all([
        FAQ.find(filter).sort({ sortOrder: 1, createdAt: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum).lean(),
        FAQ.countDocuments(filter),
      ])
    : [await FAQ.find(filter).sort({ sortOrder: 1, createdAt: -1 }).lean(), 0];

  res.json(new apiResponse(200, {
    faqs,
    total:      usePaging ? total : faqs.length,
    totalFAQs:  usePaging ? total : faqs.length,
    totalPages: usePaging ? Math.ceil(total / limitNum) : 1,
    currentPage: usePaging ? pageNum : null,
  }, 'FAQs fetched'));
});

/* POST /api/faq */
export const createFAQ = asyncHandler(async (req, res) => {
  const { category, question, answer, sortOrder } = req.body;
  if (!category?.trim()) return res.status(400).json(new apiResponse(400, null, 'Category is required'));
  if (!question?.trim()) return res.status(400).json(new apiResponse(400, null, 'Question is required'));
  if (!answer?.trim())   return res.status(400).json(new apiResponse(400, null, 'Answer is required'));

  const faq = await FAQ.create({
    category: category.trim(),
    question: question.trim(),
    answer:   answer.trim(),
    sortOrder: Number(sortOrder) || 0,
  });
  res.status(201).json(new apiResponse(201, faq, 'FAQ created'));
});

/* GET /api/faq/:id */
export const getFAQById = asyncHandler(async (req, res) => {
  const faq = await FAQ.findById(req.params.id).lean();
  if (!faq) return res.status(404).json(new apiResponse(404, null, 'FAQ not found'));
  res.json(new apiResponse(200, faq));
});

/* PUT /api/faq/:id */
export const updateFAQ = asyncHandler(async (req, res) => {
  const faq = await FAQ.findById(req.params.id);
  if (!faq) return res.status(404).json(new apiResponse(404, null, 'FAQ not found'));

  const { category, question, answer, sortOrder, isActive } = req.body;
  if (category  !== undefined) faq.category  = category.trim();
  if (question  !== undefined) faq.question  = question.trim();
  if (answer    !== undefined) faq.answer    = answer.trim();
  if (sortOrder !== undefined) faq.sortOrder = Number(sortOrder);
  if (isActive  !== undefined) faq.isActive  = Boolean(isActive);
  await faq.save();

  res.json(new apiResponse(200, faq, 'FAQ updated'));
});

/* DELETE /api/faq/:id */
export const deleteFAQ = asyncHandler(async (req, res) => {
  const faq = await FAQ.findById(req.params.id);
  if (!faq) return res.status(404).json(new apiResponse(404, null, 'FAQ not found'));
  await faq.deleteOne();
  res.json(new apiResponse(200, null, 'FAQ deleted'));
});
