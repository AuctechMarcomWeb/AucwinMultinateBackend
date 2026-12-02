import { Router } from 'express';
import { requireMainAuth } from '../middleware/mainAuth.js';
import {
  getAllInquiries,
  createInquiry,
  updateInquiry,
  deleteInquiry,
} from '../controllers/contact.controller.js';

const router = Router();

/* Public — website contact form submit */
router.post('/', createInquiry);

/* Protected — admin panel */
router.use(requireMainAuth);
router.get('/all',           getAllInquiries);
router.put('/update/:id',    updateInquiry);
router.delete('/delete/:id', deleteInquiry);

export default router;
