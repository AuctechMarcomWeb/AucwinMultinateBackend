import { Router } from 'express';
import { requireOwner, getCompanies, createCompany, updateCompany, deleteCompany } from '../controllers/platform.controller.js';

const router = Router();

router.use(requireOwner);

router.get('/',        getCompanies);
router.post('/',       createCompany);
router.patch('/:id',   updateCompany);
router.delete('/:id',  deleteCompany);

export default router;
