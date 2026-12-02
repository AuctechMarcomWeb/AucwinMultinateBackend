import { Router } from 'express';
import {
  getSubscriptions,
  adminAssignPlan,
  markSubscriptionPaid,
  cancelSubscription,
  getInstallments,
  markInstallmentPaid,
} from '../controllers/subscription.controller.js';
import { requireMainAuth } from '../middleware/mainAuth.js';

const router = Router();

router.use(requireMainAuth);

router.get('/',                    getSubscriptions);
router.post('/admin-assign',       adminAssignPlan);
router.patch('/:id/mark-paid',     markSubscriptionPaid);
router.patch('/:tenantId/cancel',  cancelSubscription);
router.get('/:tenantId/installments',                            getInstallments);
router.patch('/:tenantId/installments/:installmentNo/mark-paid', markInstallmentPaid);

export default router;
