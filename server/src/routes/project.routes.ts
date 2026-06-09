import { Router, Request, Response } from 'express';
import * as projectController from '../controllers/project.controller';

const router = Router();

// 项目管理
router.post('/', projectController.create);
router.get('/', projectController.getList);
router.get('/:id', projectController.getById);
router.delete('/:id', projectController.remove);

export default router;
