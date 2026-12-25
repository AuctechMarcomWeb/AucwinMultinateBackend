import { Router } from 'express';
import { requireMainAuth } from '../middleware/mainAuth.js';
import {
  getAllSupports,
  createSupport,
  getSupportById,
  updateSupport,
  deleteSupport,
} from '../controllers/support.controller.js';

const router = Router();

/* All support routes require platform-level auth */
router.use(requireMainAuth);

router.get('/all',           getAllSupports);   // GET  /api/support/all
router.post('/create',       createSupport);   // POST /api/support/create
router.get('/:id',           getSupportById);  // GET  /api/support/:id
router.put('/update/:id',    updateSupport);   // PUT  /api/support/update/:id
router.delete('/delete/:id', deleteSupport);   // DELETE /api/support/delete/:id

export default router;
