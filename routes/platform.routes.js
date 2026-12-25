import { Router } from 'express';
import { requireMainAuth } from '../middleware/mainAuth.js';
import {
  requireOwner,
  getCompanies,
  getCompanyById,
  createCompany,
  updateCompany,
  deleteCompany,
  toggleCompanyStatus,
  checkSubdomain,
  checkEmailGlobal,
  quickLogin,
  getWorkspaceUsers,
} from '../controllers/platform.controller.js';
import { getPlatformDashboard } from '../controllers/platformDashboard.controller.js';

const router = Router();

/* ── quick-login & users: auth only, NOT owner-only ── */
router.post('/companies/:id/quick-login', requireMainAuth, quickLogin);
router.get('/companies/:id/users',        requireMainAuth, getWorkspaceUsers);

/* ── All other routes require auth + owner ── */
router.use(requireMainAuth);
router.use(requireOwner);

router.get('/dashboard',                     getPlatformDashboard);
router.get('/',                              getCompanies);
router.get('/companies',                     getCompanies);
router.post('/companies',                    createCompany);
router.post('/',                             createCompany);

/* check routes — before /:id so they aren't treated as an id */
router.post('/check-subdomain',              checkSubdomain);
router.post('/check-email',                  checkEmailGlobal);

router.get('/companies/:id',                 getCompanyById);
router.patch('/companies/toggle-status/:id', toggleCompanyStatus);
router.patch('/companies/:id',               updateCompany);
router.delete('/companies/:id',              deleteCompany);

/* Legacy short-form routes */
router.get('/:id',    getCompanyById);
router.patch('/:id',  updateCompany);
router.delete('/:id', deleteCompany);

export default router;
