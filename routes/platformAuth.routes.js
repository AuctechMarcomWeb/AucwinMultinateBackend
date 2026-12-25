import { Router } from 'express';
import { requireMainAuth } from '../middleware/mainAuth.js';
import * as ctrl from '../controllers/platformAuth.controller.js';

const router = Router();

// Platform admin login (no workspace needed)
router.post('/login', ctrl.platformLogin);

// Platform admin profile
router.get('/me', requireMainAuth, ctrl.getPlatformMe);

// Platform admin password change
router.post('/password', requireMainAuth, ctrl.changePlatformPassword);

export default router;
