import { Router } from 'express';
import {
  getPackages, createPackage, getPackageById,
  updatePackage, togglePackage, setDefault, deletePackage,
} from '../controllers/freeTrialPackage.controller.js';
import { requireMainAuth } from '../middleware/mainAuth.js';

const router = Router();

router.use(requireMainAuth);

router.get('/',                  getPackages);
router.post('/',                 createPackage);
router.get('/:id',               getPackageById);
router.patch('/:id',             updatePackage);
router.patch('/:id/toggle',      togglePackage);
router.patch('/:id/set-default', setDefault);
router.delete('/:id',            deletePackage);

export default router;
