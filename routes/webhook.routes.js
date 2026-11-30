import { Router } from 'express';
import * as ctrl from '../controllers/webhook.controller.js';

const router = Router();

// Facebook Lead Ads
router.get('/meta',           ctrl.verifyFacebook);
router.post('/meta',          ...ctrl.receiveFacebook);

// Website form
router.options('/website-lead', ctrl.websiteCors);
router.post('/website-lead',    ...ctrl.receiveWebsiteLead);

export default router;
