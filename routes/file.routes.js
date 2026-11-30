import { Router } from 'express';
import { serveFile } from '../controllers/record.controller.js';

const router = Router();

router.get('/:id', serveFile);

export default router;
