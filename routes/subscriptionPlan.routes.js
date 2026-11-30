import { Router } from 'express';
import {
  getPlans, createPlan, getPlanById,
  updatePlan, togglePlan, deletePlan,
} from '../controllers/subscriptionPlan.controller.js';
import { requireMainAuth } from '../middleware/mainAuth.js';

const router = Router();

router.use(requireMainAuth);

router.get('/',              getPlans);
router.post('/',             createPlan);
router.get('/:id',           getPlanById);
router.patch('/:id',         updatePlan);
router.patch('/:id/toggle',  togglePlan);
router.delete('/:id',        deletePlan);

export default router;
