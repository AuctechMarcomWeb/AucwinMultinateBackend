import { Router } from 'express';
import * as ctrl from '../controllers/followup.controller.js';

const router = Router();

router.get('/',       ctrl.getFollowUps);
router.get('/:id',    ctrl.getFollowUpById);
router.post('/',      ctrl.createFollowUp);
router.patch('/:id',  ctrl.updateFollowUp);
router.delete('/:id', ctrl.deleteFollowUp);

export default router;
