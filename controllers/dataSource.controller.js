import { getLeadModel } from '../models/tenant/Lead.model.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { apiResponse } from '../utils/apiResponse.js';
import { apiError } from '../utils/apiError.js';

/**
 * GET /api/data-sources
 * Returns lead counts grouped by source and imported dataset
 */
export const getDataSources = asyncHandler(async (req, res) => {
  if (!req.db) return apiError(res, 400, false, 'Workspace context required');

  const Lead = getLeadModel(req.db);
  const { user } = req;

  // Build base filter for workspace and user access
  const baseFilter = { workspace_id: req.workspace._id };

  // If user is not admin, filter by department or assigned leads
  if (user.role !== 'admin' && user.role !== 'super_admin' && !user.is_owner) {
    baseFilter.$or = [
      { assigned_to: user._id },
      { shared_with: user._id },
      { department_id: user.department_id },
    ];
  }

  // Aggregate by source
  const bySource = await Lead.aggregate([
    { $match: baseFilter },
    {
      $group: {
        _id: '$source',
        total: { $sum: 1 },
        qualified: {
          $sum: {
            $cond: [{ $eq: ['$status', 'qualified'] }, 1, 0],
          },
        },
        converted: {
          $sum: {
            $cond: [{ $ne: ['$converted_client_id', null] }, 1, 0],
          },
        },
        unassigned: {
          $sum: {
            $cond: [{ $eq: ['$assigned_to', null] }, 1, 0],
          },
        },
      },
    },
    { $sort: { total: -1 } },
  ]);

  // Aggregate by imported dataset
  const byDataset = await Lead.aggregate([
    {
      $match: {
        ...baseFilter,
        source_dataset: { $nin: [null, ''] },
      },
    },
    {
      $group: {
        _id: {
          source: '$source',
          dataset: '$source_dataset',
        },
        total: { $sum: 1 },
        qualified: {
          $sum: {
            $cond: [{ $eq: ['$status', 'qualified'] }, 1, 0],
          },
        },
        converted: {
          $sum: {
            $cond: [{ $ne: ['$converted_client_id', null] }, 1, 0],
          },
        },
        unassigned: {
          $sum: {
            $cond: [{ $eq: ['$assigned_to', null] }, 1, 0],
          },
        },
        last_imported_at: { $max: '$created_at' },
      },
    },
    { $sort: { last_imported_at: -1 } },
  ]);

  // Format response
  const sources = bySource.map((row) => ({
    source: row._id || 'other',
    total: row.total,
    qualified: row.qualified,
    converted: row.converted,
    unassigned: row.unassigned,
  }));

  const datasets = byDataset.map((row) => ({
    source: row._id.source || 'other',
    dataset_name: row._id.dataset,
    total: row.total,
    qualified: row.qualified,
    converted: row.converted,
    unassigned: row.unassigned,
    last_imported_at: row.last_imported_at,
  }));

  const totalLeads = sources.reduce((sum, row) => sum + row.total, 0);

  res.json(
    new apiResponse(200, {
      sources,
      datasets,
      total_leads: totalLeads,
    }),
  );
});
