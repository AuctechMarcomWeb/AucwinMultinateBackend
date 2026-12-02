/**
 * subscriptionPlan.controller.js
 * CRUD for CRM subscription plans & add-ons.
 * Routes: GET/POST /api/subscriptionPlan   PATCH/DELETE /api/subscriptionPlan/:id
 */
import SubscriptionPlan from '../models/schemas/SubscriptionPlan.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { apiResponse }  from '../utils/apiResponse.js';
import { idParam }      from '../utils/http.js';

/* ── GET /api/subscriptionPlan ─── */
export const getPlans = asyncHandler(async (req, res) => {
  const {
    page         = 1,
    limit        = 10,
    isPagination = 'false',
    planType,
    billingCycle,
    isActive,
    software,
    search       = '',
  } = req.query;

  const filter = {};
  if (planType)    filter.planType    = planType;
  if (billingCycle) filter.billingCycle = billingCycle;
  if (isActive !== undefined && isActive !== '')
    filter.isActive = isActive === 'true';
  if (software)
    filter.$or = [
      { software },
      { software: 'all' },
      { software: { $exists: false } },
      { software: null },
    ];
  if (search.trim())
    filter.name = { $regex: search.trim(), $options: 'i' };

  const usePaging = isPagination === 'true';
  const pageNum   = Math.max(1, parseInt(page)  || 1);
  const limitNum  = Math.max(1, parseInt(limit) || 10);

  const [plans, total] = usePaging
    ? await Promise.all([
        SubscriptionPlan.find(filter).sort({ sortOrder: 1, createdAt: -1 })
          .skip((pageNum - 1) * limitNum).limit(limitNum).lean(),
        SubscriptionPlan.countDocuments(filter),
      ])
    : [await SubscriptionPlan.find(filter).sort({ sortOrder: 1, createdAt: -1 }).lean(), 0];

  res.json(new apiResponse(200, {
    plans,
    total: usePaging ? total : plans.length,
    totalPages: usePaging ? Math.ceil(total / limitNum) : 1,
    currentPage: usePaging ? pageNum : null,
  }, 'Plans fetched'));
});

/* ── POST /api/subscriptionPlan ─── */
export const createPlan = asyncHandler(async (req, res) => {
  const {
    name, planType = 'Plan', description, price = 0,
    billingCycle = 'Monthly', studentLimit = 0,
    software = 'all',
    targetSchoolSize = 'Any', setupFee = 0, trialDays = 0,
    yearlyDiscountPercent = 0, features = [], isPopular = false,
    sortOrder = 0, isActive = true,
  } = req.body;

  if (!name || !name.trim())
    return res.status(400).json(new apiResponse(400, null, 'Plan name is required'));

  const plan = await SubscriptionPlan.create({
    name: name.trim(), planType, description, price: Number(price),
    billingCycle, studentLimit: Number(studentLimit),
    software,
    targetSchoolSize, setupFee: Number(setupFee),
    trialDays: Number(trialDays),
    yearlyDiscountPercent: Number(yearlyDiscountPercent),
    features: Array.isArray(features) ? features : [],
    isPopular: Boolean(isPopular),
    sortOrder: Number(sortOrder),
    isActive: Boolean(isActive),
  });

  res.status(201).json(new apiResponse(201, plan, 'Plan created'));
});

/* ── GET /api/subscriptionPlan/:id ─── */
export const getPlanById = asyncHandler(async (req, res) => {
  const plan = await SubscriptionPlan.findById(idParam(req.params.id)).lean();
  if (!plan) return res.status(404).json(new apiResponse(404, null, 'Plan not found'));
  res.json(new apiResponse(200, plan));
});

/* ── PATCH /api/subscriptionPlan/:id ─── */
export const updatePlan = asyncHandler(async (req, res) => {
  const plan = await SubscriptionPlan.findById(idParam(req.params.id));
  if (!plan) return res.status(404).json(new apiResponse(404, null, 'Plan not found'));

  const ALLOWED = [
    'name', 'planType', 'description', 'price', 'billingCycle',
    'studentLimit', 'software', 'targetSchoolSize', 'setupFee', 'trialDays',
    'yearlyDiscountPercent', 'features', 'isPopular', 'sortOrder', 'isActive',
  ];
  ALLOWED.forEach((k) => { if (req.body[k] !== undefined) plan[k] = req.body[k]; });
  await plan.save();

  res.json(new apiResponse(200, plan, 'Plan updated'));
});

/* ── PATCH /api/subscriptionPlan/:id/toggle ─── */
export const togglePlan = asyncHandler(async (req, res) => {
  const plan = await SubscriptionPlan.findById(idParam(req.params.id));
  if (!plan) return res.status(404).json(new apiResponse(404, null, 'Plan not found'));
  plan.isActive = !plan.isActive;
  await plan.save();
  res.json(new apiResponse(200, { isActive: plan.isActive }, `Plan ${plan.isActive ? 'activated' : 'deactivated'}`));
});

/* ── DELETE /api/subscriptionPlan/:id ─── */
export const deletePlan = asyncHandler(async (req, res) => {
  const plan = await SubscriptionPlan.findById(idParam(req.params.id));
  if (!plan) return res.status(404).json(new apiResponse(404, null, 'Plan not found'));
  await plan.deleteOne();
  res.json(new apiResponse(200, null, 'Plan deleted'));
});
