import { Router } from 'express';
import * as ctrl from '../controllers/integration.controller.js';

const router = Router();

router.use(ctrl.requireSuperMiddleware);

router.get('/',            ctrl.getIntegrations);
router.post('/',           ctrl.createIntegration);
router.patch('/:id',       ctrl.updateIntegration);
router.delete('/:id',      ctrl.deleteIntegration);
router.get('/:id/events',  ctrl.getIntegrationEvents);

export default router;
