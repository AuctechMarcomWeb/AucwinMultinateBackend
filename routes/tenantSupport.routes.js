import { Router } from 'express';
import upload from '../config/multerConfig.js';
import {
  getMyTickets,
  createTicket,
  getTicketById,
} from '../controllers/tenantSupport.controller.js';

const router = Router();

// All routes require workspace auth (applied in index.js via requireAuth)
router.get('/',          getMyTickets);         // GET  /api/my-support
router.post('/', upload.single('attachment'), createTicket);   // POST /api/my-support
router.get('/:id',       getTicketById);        // GET  /api/my-support/:id

export default router;
