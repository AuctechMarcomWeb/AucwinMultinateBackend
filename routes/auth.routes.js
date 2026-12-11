import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as ctrl from '../controllers/auth.controller.js';

const router = Router();

router.post('/login',         ctrl.login);
router.post('/forgot',        ctrl.forgotPassword);
router.post('/reset',         ctrl.resetPassword);
router.get('/me',             requireAuth, ctrl.getMe);
router.post('/impersonate',   requireAuth, ctrl.impersonate);
router.post('/password',      requireAuth, ctrl.changePassword);
router.post('/push-token',    requireAuth, ctrl.addPushToken);
router.delete('/push-token',  requireAuth, ctrl.removePushToken);

export default router;
