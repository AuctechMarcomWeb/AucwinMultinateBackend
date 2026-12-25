import { Router } from 'express';
import * as ctrl from '../controllers/dataSource.controller.js';

const router = Router();

/**
 * GET /api/data-sources
 * Returns lead counts grouped by source and imported dataset
 * Admin only
 */
router.get('/', ctrl.getDataSources);

export default router;
