/**
 * CRM Lead / Registration routes
 *
 * Public  : POST /api/crm-leads/register   — landing-page contact form
 * Owner   : all other routes               — platform owner only
 */
import { Router }           from 'express';
import { requireMainAuth }  from '../middleware/mainAuth.js';
import { requireOwner }     from '../controllers/platform.controller.js';
import * as ctrl            from '../controllers/crmLead.controller.js';

const router = Router();

/* ── Public (no auth) ───────────────────────────────── */
router.post('/register', ctrl.publicRegister);

/* ── Owner-only ─────────────────────────────────────── */
router.use(requireMainAuth);
router.use(requireOwner);

router.get('/stats',        ctrl.getLeadStats);
router.get('/',             ctrl.getLeads);
router.get('/:id',          ctrl.getLeadById);
router.patch('/:id',        ctrl.updateLead);
router.delete('/:id',       ctrl.deleteLead);
router.post('/:id/convert', ctrl.convertLead);

export default router;
