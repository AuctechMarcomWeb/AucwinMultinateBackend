/**
 * subscription.controller.js
 * CRM platform-level subscription management.
 *
 * Maps "school" → "workspace/company" for the CRM Super Admin panel.
 * Frontend hits: /api/subscription  (same URL pattern as SAAS backend)
 */
import mongoose            from 'mongoose';
import CompanySubscription from '../models/schemas/CompanySubscription.js';
import SubscriptionPlan    from '../models/schemas/SubscriptionPlan.js';
import Workspace           from '../models/schemas/Workspace.js';
import { asyncHandler }    from '../utils/asyncHandler.js';
import { apiResponse }     from '../utils/apiResponse.js';
import { idParam }         from '../utils/http.js';

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

/* ── addon price helper (billing cycle mismatch) ─── */
const effectiveAddonPrice = (price, addonCycle, planCycle, qty = 1) => {
  const unit = (price || 0) * (qty || 1);
  const ac   = addonCycle || 'Monthly';
  const pc   = planCycle  || 'Monthly';
  if (ac === pc) return unit;
  if (pc === 'Yearly'  && ac === 'Monthly') return unit * 12;
  if (pc === 'Monthly' && ac === 'Yearly')  return Math.round(unit / 12);
  return unit;
};

/* ════════════════════════════════════════════════
   GET /api/subscription
   List all company subscriptions (paginated + filtered)
   Query: tenantId, status, paidStatus, billingCycle, planType, search, page, limit
════════════════════════════════════════════════ */
export const getSubscriptions = asyncHandler(async (req, res) => {
  const {
    tenantId,
    page         = 1,
    limit        = 10,
    isPagination = 'true',
    status,
    billingCycle,
    planType,
    paidStatus,
    search       = '',
  } = req.query;

  const match = {};
  if (tenantId && isValidId(tenantId))
    match.workspaceId = new mongoose.Types.ObjectId(tenantId);
  if (status)     match.status     = status;
  if (paidStatus) match.paidStatus = paidStatus;
  if (search.trim())
    match['currentPlan.name'] = { $regex: search.trim(), $options: 'i' };

  const pipeline = [
    { $match: match },

    /* workspace (company) lookup — acts like "tenantDetails" for the frontend */
    {
      $lookup: {
        from:         'workspaces',
        localField:   'workspaceId',
        foreignField: '_id',
        as:           'tenantDetails',
      },
    },
    { $unwind: { path: '$tenantDetails', preserveNullAndEmptyArrays: true } },

    /* plan lookup */
    {
      $lookup: {
        from:         'subscriptionplans',
        localField:   'currentPlan.planId',
        foreignField: '_id',
        as:           'planDetails',
      },
    },
    { $unwind: { path: '$planDetails', preserveNullAndEmptyArrays: true } },

    {
      $addFields: {
        currentPlanDetails: '$planDetails',
        /* frontend expects tenantDetails.schoolName — map from workspace.name */
        'tenantDetails.schoolName': '$tenantDetails.name',
        'tenantDetails.subdomain':  '$tenantDetails.subdomain',
      },
    },
  ];

  /* post-lookup filters */
  const postMatch = {};
  if (billingCycle) postMatch['currentPlanDetails.billingCycle'] = billingCycle;
  if (planType)     postMatch['currentPlanDetails.planType']     = planType;
  if (Object.keys(postMatch).length) pipeline.push({ $match: postMatch });

  if (search.trim()) {
    pipeline.push({
      $match: {
        $or: [
          { 'currentPlan.name':     { $regex: search.trim(), $options: 'i' } },
          { 'tenantDetails.name':   { $regex: search.trim(), $options: 'i' } },
        ],
      },
    });
  }

  pipeline.push({ $sort: { createdAt: -1 } });

  const countResult = await CompanySubscription.aggregate([...pipeline, { $count: 'count' }]);
  const total       = countResult[0]?.count || 0;

  if (isPagination === 'true') {
    pipeline.push(
      { $skip: (Number(page) - 1) * Number(limit) },
      { $limit: Number(limit) }
    );
  }

  const subscriptions = await CompanySubscription.aggregate(pipeline);

  res.json(new apiResponse(200, {
    subscriptions,
    total,
    totalPages:  isPagination === 'true' ? Math.ceil(total / Number(limit)) : 1,
    currentPage: isPagination === 'true' ? Number(page) : null,
  }, 'Subscriptions fetched'));
});

/* ════════════════════════════════════════════════
   POST /api/subscription/admin-assign
   Body: { tenantId (workspaceId), planId, paidStatus?, billingMonth?, dueDate?, paymentRef? }
════════════════════════════════════════════════ */
export const adminAssignPlan = asyncHandler(async (req, res) => {
  let {
    tenantId,
    planId,
    paidStatus    = 'PENDING',
    billingMonth,
    dueDate,
    paymentRef,
  } = req.body;

  if (!tenantId || !isValidId(tenantId))
    return res.status(400).json(new apiResponse(400, null, 'Valid tenantId (workspaceId) required'));
  if (!planId || !isValidId(planId))
    return res.status(400).json(new apiResponse(400, null, 'Valid planId required'));
  if (!['PAID', 'UNPAID', 'PENDING'].includes(paidStatus))
    return res.status(400).json(new apiResponse(400, null, 'paidStatus must be PAID | UNPAID | PENDING'));

  const plan = await SubscriptionPlan.findById(planId);
  if (!plan)         return res.status(404).json(new apiResponse(404, null, 'Plan not found'));
  if (!plan.isActive) return res.status(400).json(new apiResponse(400, null, 'Plan is inactive'));

  const workspace = await Workspace.findById(tenantId);
  if (!workspace)   return res.status(404).json(new apiResponse(404, null, 'Company not found'));

  const startDate = new Date();
  const endDate   = new Date();
  if (plan.billingCycle === 'Yearly') endDate.setFullYear(endDate.getFullYear() + 1);
  else                                endDate.setMonth(endDate.getMonth() + 1);

  const existing       = await CompanySubscription.findOne({ workspaceId: tenantId }).lean();
  const preservedAddons = existing?.currentAddons || [];

  const addonStudentLimit = preservedAddons.reduce(
    (s, a) => s + (a.studentLimit || 0) * (a.quantity || 1), 0
  );
  const addonTotalPrice = preservedAddons.reduce(
    (s, a) => s + effectiveAddonPrice(a.price, a.billingCycle, plan.billingCycle, a.quantity || 1), 0
  );

  const finalStudentLimit = plan.studentLimit + addonStudentLimit;
  const finalAmount       = plan.price + addonTotalPrice;

  /* yearly installments */
  let installments = [];
  if (plan.billingCycle === 'Yearly' && finalAmount > 0) {
    const monthlyAmt = Math.round(finalAmount / 12);
    const startMonth = billingMonth
      ? new Date(billingMonth + '-01')
      : new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    const instStatus   = paidStatus === 'PAID' ? 'PAID' : 'PENDING';
    const instPaidDate = paidStatus === 'PAID' ? new Date() : undefined;
    for (let i = 0; i < 12; i++) {
      const d   = new Date(startMonth.getFullYear(), startMonth.getMonth() + i, 1);
      const ym  = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const due = new Date(d.getFullYear(), d.getMonth(), 7);
      const inst = {
        installmentNo: i + 1, billingMonth: ym, dueDate: due,
        amount: i === 11 ? finalAmount - monthlyAmt * 11 : monthlyAmt,
        status: instStatus,
      };
      if (instPaidDate) inst.paidDate = instPaidDate;
      installments.push(inst);
    }
  }

  const updatePayload = {
    currentPlan: {
      planId: plan._id, name: plan.name, price: plan.price,
      studentLimit: plan.studentLimit, billingCycle: plan.billingCycle,
      startDate, endDate,
    },
    totalStudentLimit: finalStudentLimit,
    totalAmount:       finalAmount,
    status:            'ACTIVE',
    paidStatus,
    billingMonth:      billingMonth || null,
    dueDate:           dueDate ? new Date(dueDate) : null,
    paymentRef:        paymentRef || null,
    installments,
    isTrial:           false,
  };
  if (paidStatus === 'PAID') updatePayload.paidDate = new Date();

  const subscription = await CompanySubscription.findOneAndUpdate(
    { workspaceId: new mongoose.Types.ObjectId(tenantId) },
    {
      $set:  updatePayload,
      $push: {
        history: {
          type: 'PLAN_PURCHASE', planId: plan._id, name: plan.name,
          price: plan.price, studentLimit: plan.studentLimit, startDate, endDate,
        },
      },
    },
    { upsert: true, new: true }
  );

  res.json(new apiResponse(200, subscription, 'Subscription assigned successfully'));
});

/* ════════════════════════════════════════════════
   PATCH /api/subscription/:id/mark-paid
════════════════════════════════════════════════ */
export const markSubscriptionPaid = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { paidDate, paymentRef } = req.body;

  if (!isValidId(id))
    return res.status(400).json(new apiResponse(400, null, 'Invalid subscription ID'));

  const sub = await CompanySubscription.findById(id);
  if (!sub) return res.status(404).json(new apiResponse(404, null, 'Subscription not found'));

  sub.paidStatus = 'PAID';
  sub.paidDate   = paidDate ? new Date(paidDate) : new Date();
  if (paymentRef) sub.paymentRef = paymentRef;
  await sub.save();

  res.json(new apiResponse(200, sub, 'Marked as paid'));
});

/* ════════════════════════════════════════════════
   GET /api/platform/companies   (companies list for subscription dropdown)
   Query: isPagination, page, limit, search, isActive
   Frontend calls: platform/companies?isPagination=false
════════════════════════════════════════════════ */
export const getCompaniesForDropdown = asyncHandler(async (req, res) => {
  const {
    page         = 1,
    limit        = 50,
    isPagination = 'false',
    search       = '',
    isActive,
  } = req.query;

  const filter = {};
  if (search.trim()) filter.name = { $regex: search.trim(), $options: 'i' };
  if (isActive !== undefined && isActive !== '')
    filter.is_active = isActive === 'true';

  const usePaging = isPagination === 'true';
  const pageNum   = Math.max(1, parseInt(page)  || 1);
  const limitNum  = Math.max(1, parseInt(limit) || 50);

  const [workspaces, total] = usePaging
    ? await Promise.all([
        Workspace.find(filter).sort({ created_at: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum).lean(),
        Workspace.countDocuments(filter),
      ])
    : [await Workspace.find(filter).sort({ created_at: -1 }).lean(), 0];

  /* Map workspace fields to what the frontend expects (schoolName, subdomain) */
  const tenants = workspaces.map((w) => ({
    _id:        String(w._id),
    schoolName: w.name,
    name:       w.name,
    subdomain:  w.subdomain,
    is_active:  w.is_active !== false,
    isActive:   w.is_active !== false,
    software:   w.software || 'crm',
    logo:       w.logo || null,
    created_at: w.created_at,
  }));

  res.json(new apiResponse(200, {
    tenants,
    total: usePaging ? total : tenants.length,
    totalPages: usePaging ? Math.ceil(total / limitNum) : 1,
    currentPage: usePaging ? pageNum : null,
  }, 'Companies fetched'));
});

/* ════════════════════════════════════════════════
   GET /api/platform/companies/:id   (single company + stats)
════════════════════════════════════════════════ */
export const getCompanyForDropdown = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidId(id))
    return res.status(400).json(new apiResponse(400, null, 'Invalid company ID'));

  const workspace = await Workspace.findById(id).lean();
  if (!workspace) return res.status(404).json(new apiResponse(404, null, 'Company not found'));

  const sub = await CompanySubscription.findOne({ workspaceId: id })
    .populate('currentPlan.planId')
    .lean();

  res.json(new apiResponse(200, {
    _id:        String(workspace._id),
    schoolName: workspace.name,
    name:       workspace.name,
    subdomain:  workspace.subdomain,
    software:   workspace.software || 'crm',
    is_active:  workspace.is_active !== false,
    logo:       workspace.logo || null,
    subscription: sub || null,
    stats: {
      totalStudents: sub?.usedStudents || 0,
    },
  }, 'Company fetched'));
});

/* ════════════════════════════════════════════════
   POST /api/subscription/:tenantId/addon
════════════════════════════════════════════════ */
export const addAddon = asyncHandler(async (req, res) => {
  const { tenantId } = req.params;
  const { addonId, quantity = 1 } = req.body;

  if (!isValidId(tenantId))
    return res.status(400).json(new apiResponse(400, null, 'Invalid tenantId'));
  if (!addonId || !isValidId(addonId))
    return res.status(400).json(new apiResponse(400, null, 'Valid addonId required'));

  const addon = await SubscriptionPlan.findById(addonId);
  if (!addon)          return res.status(404).json(new apiResponse(404, null, 'Addon not found'));
  if (!addon.isActive) return res.status(400).json(new apiResponse(400, null, 'Addon is inactive'));
  if (addon.planType !== 'Addon')
    return res.status(400).json(new apiResponse(400, null, 'Provided plan is not an Addon type'));

  let sub = await CompanySubscription.findOne({ workspaceId: tenantId });
  if (!sub)
    return res.status(404).json(new apiResponse(404, null, 'No subscription found for this company'));

  const existing = sub.currentAddons.find((a) => a.addonId.toString() === addonId);
  if (existing) {
    existing.quantity = (existing.quantity || 1) + Number(quantity);
  } else {
    sub.currentAddons.push({
      addonId: addon._id, name: addon.name, price: addon.price,
      studentLimit: addon.studentLimit,
      billingCycle: addon.billingCycle || 'Monthly',
      quantity: Number(quantity),
    });
  }

  const planCycle = sub.currentPlan?.billingCycle || 'Monthly';
  const addonStudentLimit = sub.currentAddons.reduce(
    (s, a) => s + (a.studentLimit || 0) * (a.quantity || 1), 0
  );
  const addonTotalPrice = sub.currentAddons.reduce(
    (s, a) => s + effectiveAddonPrice(a.price, a.billingCycle, planCycle, a.quantity || 1), 0
  );
  sub.totalStudentLimit = (sub.currentPlan?.studentLimit || 0) + addonStudentLimit;
  sub.totalAmount       = (sub.currentPlan?.price || 0) + addonTotalPrice;

  sub.history.push({
    type: 'ADDON_PURCHASE', planId: addon._id, name: addon.name,
    price: addon.price * Number(quantity), studentLimit: addon.studentLimit * Number(quantity),
    quantity: Number(quantity),
  });

  await sub.save();
  res.json(new apiResponse(200, {
    currentAddons:     sub.currentAddons,
    totalStudentLimit: sub.totalStudentLimit,
    totalAmount:       sub.totalAmount,
  }, 'Addon added successfully'));
});

/* ════════════════════════════════════════════════
   PATCH /api/subscription/:tenantId/cancel
════════════════════════════════════════════════ */
export const cancelSubscription = asyncHandler(async (req, res) => {
  const { tenantId } = req.params;
  if (!isValidId(tenantId))
    return res.status(400).json(new apiResponse(400, null, 'Invalid tenantId'));

  const sub = await CompanySubscription.findOne({ workspaceId: tenantId });
  if (!sub) return res.status(404).json(new apiResponse(404, null, 'Subscription not found'));

  sub.status = 'CANCELLED';
  await sub.save();
  res.json(new apiResponse(200, { status: sub.status }, 'Subscription cancelled'));
});

/* ════════════════════════════════════════════════
   GET /api/subscription/:tenantId/installments
════════════════════════════════════════════════ */
export const getInstallments = asyncHandler(async (req, res) => {
  const { tenantId } = req.params;
  if (!isValidId(tenantId))
    return res.status(400).json(new apiResponse(400, null, 'Invalid tenantId'));

  const sub = await CompanySubscription.findOne({ workspaceId: tenantId });
  if (!sub) return res.status(404).json(new apiResponse(404, null, 'Subscription not found'));

  if (sub.currentPlan?.billingCycle !== 'Yearly') {
    return res.json(new apiResponse(200, {
      installments: [], billingCycle: sub.currentPlan?.billingCycle,
    }, 'Not a yearly plan'));
  }

  const now = new Date();
  let changed = false;
  sub.installments.forEach((inst) => {
    if (inst.status === 'PENDING' && inst.dueDate && new Date(inst.dueDate) < now) {
      inst.status = 'OVERDUE'; changed = true;
    }
  });
  if (changed) await sub.save();

  const paid   = sub.installments.filter((i) => i.status === 'PAID').length;
  const pending = sub.installments.filter((i) => i.status === 'PENDING').length;
  const overdue = sub.installments.filter((i) => i.status === 'OVERDUE').length;
  const totalPaidAmount = sub.installments.filter((i) => i.status === 'PAID')
    .reduce((s, i) => s + (i.amount || 0), 0);

  res.json(new apiResponse(200, {
    tenantId,
    billingCycle: sub.currentPlan?.billingCycle,
    planName:     sub.currentPlan?.name,
    totalAmount:  sub.totalAmount,
    startDate:    sub.currentPlan?.startDate,
    endDate:      sub.currentPlan?.endDate,
    installments: sub.installments,
    summary: { paid, pending, overdue, totalPaidAmount, remaining: sub.totalAmount - totalPaidAmount },
  }, 'Installments fetched'));
});

/* ════════════════════════════════════════════════
   PATCH /api/subscription/:tenantId/installments/:installmentNo/mark-paid
════════════════════════════════════════════════ */
export const markInstallmentPaid = asyncHandler(async (req, res) => {
  const { tenantId, installmentNo } = req.params;
  const { paidDate, paymentRef, remarks } = req.body;

  if (!isValidId(tenantId))
    return res.status(400).json(new apiResponse(400, null, 'Invalid tenantId'));

  const sub = await CompanySubscription.findOne({ workspaceId: tenantId });
  if (!sub) return res.status(404).json(new apiResponse(404, null, 'Subscription not found'));

  const idx = sub.installments.findIndex((i) => i.installmentNo === Number(installmentNo));
  if (idx === -1)
    return res.status(404).json(new apiResponse(404, null, `Installment #${installmentNo} not found`));

  const inst = sub.installments[idx];
  if (inst.status === 'PAID')
    return res.status(400).json(new apiResponse(400, null, 'Already paid'));

  inst.status   = 'PAID';
  inst.paidDate = paidDate ? new Date(paidDate) : new Date();
  if (paymentRef) inst.paymentRef = paymentRef;
  if (remarks)    inst.remarks    = remarks;
  await sub.save();

  res.json(new apiResponse(200, sub.installments[idx], `Installment #${installmentNo} marked as paid`));
});
