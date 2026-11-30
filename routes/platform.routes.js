import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireOwner, getCompanies, createCompany, updateCompany, deleteCompany, toggleCompanyStatus } from '../controllers/platform.controller.js';

const router = Router();

router.use(requireAuth);    // JWT verify + user load
router.use(requireOwner);   // is_owner check

router.get('/',                        getCompanies);    // GET /api/platform
router.get('/companies',               getCompanies);    // GET /api/platform/companies
router.post('/',                       createCompany);
router.post('/companies',              createCompany);   // POST /api/platform/companies
router.patch('/companies/toggle-status/:id', toggleCompanyStatus);
router.patch('/:id',                   updateCompany);
router.delete('/:id',                  deleteCompany);

export default router;
