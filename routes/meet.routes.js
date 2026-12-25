import express from 'express';
import { generateMeetLink } from '../controllers/meet.controller.js';

const router = express.Router();

/**
 * @route   POST /api/meetings/generate-meet-link
 * @desc    Generate Google Meet link for a meeting
 * @access  Private (requires authentication)
 */
router.post('/generate-meet-link', generateMeetLink);

export default router;
