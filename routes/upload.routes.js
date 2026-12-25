import { Router }    from 'express';
import upload        from '../config/multerConfig.js';
import { uploadImage } from '../controllers/upload.controller.js';

const router = Router();

// POST /api/upload/uploadImage   — no auth required (logo upload during registration)
router.post('/uploadImage', upload.single('file'), uploadImage);

export default router;
