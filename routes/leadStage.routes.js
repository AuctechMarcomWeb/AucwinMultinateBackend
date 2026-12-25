import { Router } from 'express';
import * as ctrl from '../controllers/leadStage.controller.js';

const router = Router();

router.get('/lead-stages',           ctrl.getLeadStages);
router.post('/lead-stages',          ctrl.createLeadStage);
router.post('/lead-stages/reorder',  ctrl.reorderLeadStages);
router.patch('/lead-stages/:id',     ctrl.updateLeadStage);
router.delete('/lead-stages/:id',    ctrl.deleteLeadStage);

export default router;
