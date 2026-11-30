import { Router } from 'express';
import * as ctrl from '../controllers/client.controller.js';

const router = Router();

router.get('/',              ctrl.getClients);
router.get('/:id',           ctrl.getClientById);
router.post('/',             ctrl.createClient);
router.patch('/:id',         ctrl.updateClient);
router.delete('/:id',        ctrl.deleteClient);
router.post('/:id/log-call', ctrl.logCall);

export default router;
