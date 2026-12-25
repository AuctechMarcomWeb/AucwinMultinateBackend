/**
 * platformDashboard.controller.js
 * GET /api/platform/dashboard
 * Returns CRM admin dashboard stats from main DB.
 */
import Workspace            from '../models/schemas/Workspace.js';
import CompanySubscription  from '../models/schemas/CompanySubscription.js';
import { asyncHandler }     from '../utils/asyncHandler.js';
import { apiResponse }      from '../utils/apiResponse.js';

/* ── month key helper ── */
const monthKey = (d) => {
  const dt = new Date(d)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`
}
const monthLabel = (d) => {
  return new Date(d).toLocaleString('en-IN', { month: 'short' })
}

export const getPlatformDashboard = asyncHandler(async (req, res) => {

  /* ── Company stats ── */
  const [totalCompanies, activeCompanies, recentCompanies] = await Promise.all([
    Workspace.countDocuments({}),
    Workspace.countDocuments({ is_active: true }),
    Workspace.find({}).sort({ createdAt: -1 }).limit(5).lean(),
  ]);
  const inactiveCompanies = totalCompanies - activeCompanies;

  /* ── Subscription stats ── */
  const allSubs = await CompanySubscription.find({})
    .populate('currentPlan.planId', 'name price billingCycle')
    .lean();

  const totalSubscriptions  = allSubs.length;
  const activeSubscriptions = allSubs.filter(s => s.status === 'ACTIVE').length;
  const totalRevenue        = allSubs.reduce((s, r) => s + (r.totalAmount || 0), 0);

  /* ── Current month billing ── */
  const now       = new Date()
  const thisMonth = monthKey(now)
  const thisMonthSubs = allSubs.filter(s => s.billingMonth === thisMonth)
  const thisMonthCollected  = thisMonthSubs.filter(s => s.paidStatus === 'PAID').reduce((s, r) => s + (r.totalAmount || 0), 0);
  const thisMonthPending    = thisMonthSubs.filter(s => s.paidStatus !== 'PAID').reduce((s, r) => s + (r.totalAmount || 0), 0);
  const thisMonthPaidCount  = thisMonthSubs.filter(s => s.paidStatus === 'PAID').length;
  const thisMonthUnpaidCount = thisMonthSubs.filter(s => s.paidStatus !== 'PAID').length;

  /* ── Overdue ── */
  const today       = new Date()
  const overdueSubs = allSubs.filter(s =>
    s.paidStatus !== 'PAID' && s.dueDate && new Date(s.dueDate) < today
  );
  const overdueAmount = overdueSubs.reduce((s, r) => s + (r.totalAmount || 0), 0);
  const overdueCount  = overdueSubs.length;

  /* ── Collection rate this month ── */
  const monthTotal       = thisMonthCollected + thisMonthPending;
  const collectionRate   = monthTotal > 0 ? Math.round((thisMonthCollected / monthTotal) * 100) : 0;

  /* ── Plan distribution ── */
  const planCounts = {};
  allSubs.forEach(s => {
    const name = s.currentPlan?.name || 'No Plan';
    planCounts[name] = (planCounts[name] || 0) + 1;
  });
  const planDistribution = Object.entries(planCounts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  /* ── Monthly revenue trend (last 6 months) ── */
  const revenueTrend = []
  for (let i = 5; i >= 0; i--) {
    const d    = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const mKey = monthKey(d)
    const mSubs = allSubs.filter(s => s.billingMonth === mKey)
    revenueTrend.push({
      month:     monthLabel(d),
      billed:    mSubs.reduce((s, r) => s + (r.totalAmount || 0), 0),
      collected: mSubs.filter(s => s.paidStatus === 'PAID').reduce((s, r) => s + (r.totalAmount || 0), 0),
      companies: mSubs.length,
    })
  }

  /* ── Recent companies ── */
  const recentList = recentCompanies.map(w => ({
    _id:       String(w._id),
    name:      w.name,
    subdomain: w.subdomain,
    software:  w.software || 'crm',
    is_active: w.is_active !== false,
    logo:      w.logo || null,
    createdAt: w.createdAt,
  }));

  res.json(new apiResponse(200, {
    companies: {
      total:    totalCompanies,
      active:   activeCompanies,
      inactive: inactiveCompanies,
    },
    subscriptions: {
      total:         totalSubscriptions,
      active:        activeSubscriptions,
      totalRevenue,
      thisMonthCollected,
      thisMonthPending,
      thisMonthPaidCount,
      thisMonthUnpaidCount,
      overdueAmount,
      overdueCount,
      collectionRate,
    },
    planDistribution,
    revenueTrend,
    recentCompanies: recentList,
  }, 'Dashboard data fetched'));
});
