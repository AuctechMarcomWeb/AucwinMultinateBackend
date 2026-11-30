import { Router } from 'express';
import * as ctrl from '../controllers/task.controller.js';

const router = Router();

router.get('/',       ctrl.getTasks);
router.post('/',      ctrl.createTask);
router.patch('/:id',  ctrl.updateTask);
router.delete('/:id', ctrl.deleteTask);

export default router;
