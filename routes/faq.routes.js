import { Router } from 'express';
import { requireMainAuth } from '../middleware/mainAuth.js';
import { getFAQs, createFAQ, getFAQById, updateFAQ, deleteFAQ } from '../controllers/faq.controller.js';

const router = Router();

router.use(requireMainAuth);

router.get('/',     getFAQs);
router.post('/',    createFAQ);
router.get('/:id',  getFAQById);
router.put('/:id',  updateFAQ);
router.delete('/:id', deleteFAQ);

export default router;
