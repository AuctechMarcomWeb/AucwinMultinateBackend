import { Router } from 'express';
import * as ctrl from '../controllers/team.controller.js';

const router = Router();

// Departments
router.get('/departments',  ctrl.getDepartments);
router.post('/departments', ctrl.createDepartment);

// Profiles
router.get('/profiles',               ctrl.getProfiles);
router.post('/profiles',              ctrl.createProfile);
router.patch('/profiles/:id',         ctrl.updateProfile);
router.post('/profiles/:id/password', ctrl.setProfilePassword);
router.delete('/profiles/:id',        ctrl.deleteProfile);

// Reports
router.get('/reports/agent-outreach', ctrl.getAgentOutreach);
router.get('/reports/calls',          ctrl.getCallsReport);
router.get('/reports/my-calls',       ctrl.getMyCalls);        // ← User's own calls
router.get('/employee-performance',   ctrl.getEmployeePerformance);

export default router;
