import { Router } from 'express';
import { professionalizeText } from '../controllers/ai.controller.js';

const router = Router();

/**
 * AI-powered text professionalization
 * POST /api/ai/professionalize
 * 
 * Request body:
 * {
 *   "text": "gonna call client tmrw about the deal"
 * }
 * 
 * Response:
 * {
 *   "status": 200,
 *   "data": {
 *     "professional_text": "I will contact the client tomorrow to discuss the business proposal.",
 *     "original_text": "gonna call client tmrw about the deal"
 *   },
 *   "message": null
 * }
 */
router.post('/professionalize', professionalizeText);

export default router;
