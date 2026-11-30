import { Router } from 'express';
import * as ctrl from '../controllers/workspace.controller.js';

const router = Router();

// Todos
router.get('/todos',        ctrl.getTodos);
router.post('/todos',       ctrl.createTodo);
router.patch('/todos/:id',  ctrl.updateTodo);
router.delete('/todos/:id', ctrl.deleteTodo);

// Notes
router.get('/notes',        ctrl.getNotes);
router.post('/notes',       ctrl.createNote);
router.patch('/notes/:id',  ctrl.updateNote);
router.delete('/notes/:id', ctrl.deleteNote);

// Calendar, Dashboard, Counts
router.get('/calendar',      ctrl.getCalendar);
router.get('/dashboard',     ctrl.getDashboard);
router.get('/module-counts', ctrl.getModuleCounts);

export default router;
