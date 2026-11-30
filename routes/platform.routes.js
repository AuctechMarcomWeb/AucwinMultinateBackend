import { Router } from 'express';
import { requireMainAuth } from '../middleware/mainAuth.js';
import { requireOwner, getCompanies, createCompany, updateCompany, deleteCompany, toggleCompanyStatus, quickLogin } from '../controllers/platform.controller.js';

const router = Router();

router.use(requireMainAuth);   // JWT verify (works with or without workspace context)
router.use(requireOwner);      // is_owner check

router.get('/',                        getCompanies);
router.get('/companies',               getCompanies);
router.post('/',                       createCompany);
router.post('/companies',              createCompany);
router.patch('/companies/toggle-status/:id', toggleCompanyStatus);
router.patch('/:id',                   updateCompany);
router.delete('/:id',                  deleteCompany);
router.post('/companies/:id/quick-login', quickLogin);

export default router;
