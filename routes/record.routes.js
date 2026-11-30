import { Router } from 'express';
import * as ctrl from '../controllers/record.controller.js';

const router = Router();

// Activities
router.get('/activities',         ctrl.getActivities);
router.post('/activities',        ctrl.createActivity);
router.delete('/activities/:id',  ctrl.deleteActivity);

// Documents
router.get('/documents',          ctrl.getDocuments);
router.post('/documents',         ...ctrl.uploadDocumentMiddleware);
router.get('/documents/:id/url',  ctrl.getDocumentUrl);
router.delete('/documents/:id',   ctrl.deleteDocument);

// Payments
router.get('/payments',           ctrl.getPayments);
router.post('/payments',          ctrl.createPayment);
router.patch('/payments/:id',     ctrl.updatePayment);
router.delete('/payments/:id',    ctrl.deletePayment);

export default router;
