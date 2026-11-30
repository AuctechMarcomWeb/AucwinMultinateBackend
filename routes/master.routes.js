import { Router } from 'express';
import * as ctrl from '../controllers/master.controller.js';

const router = Router();

router.get('/masters',           ctrl.getMasters);
router.post('/masters',          ctrl.createMaster);
router.post('/masters/reorder',  ctrl.reorderMasters);
router.patch('/masters/:id',     ctrl.updateMaster);
router.delete('/masters/:id',    ctrl.deleteMaster);

export default router;
