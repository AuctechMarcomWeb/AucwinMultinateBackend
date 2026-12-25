import { Router } from 'express';
import * as ctrl from '../controllers/lead.controller.js';

const router = Router();

router.get('/',              ctrl.getLeads);
router.get('/export',        ctrl.exportLeads);
router.post('/bulk-assign',  ctrl.bulkAssign);
router.post('/bulk-delete',  ctrl.bulkDeleteLeads);
router.post('/import',       ctrl.importLeads);
router.get('/:id',           ctrl.getLeadById);
router.post('/',             ctrl.createLead);
router.patch('/:id',         ctrl.updateLead);
router.delete('/:id',        ctrl.deleteLead);
router.post('/:id/convert',  ctrl.convertLead);
router.post('/:id/log-call', ctrl.logCall);

export default router;
