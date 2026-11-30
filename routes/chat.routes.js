import { Router } from 'express';
import * as ctrl from '../controllers/chat.controller.js';

const router = Router();

router.get('/channels',               ctrl.getChannels);
router.get('/people',                 ctrl.getPeople);
router.get('/channels/:id/messages',  ctrl.getMessages);
router.post('/channels/:id/messages', ctrl.sendMessage);
router.delete('/messages/:id',        ctrl.deleteMessage);
router.post('/channels/:id/read',     ctrl.markRead);
router.post('/direct',                ctrl.openDirect);
router.post('/groups',                ctrl.createGroup);

export default router;
