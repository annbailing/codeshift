import { Router } from 'express';
import * as analyzeController from '../controllers/analyze.controller';
import { aiLimiter } from '../middlewares/rateLimiter';

const router = Router();

// 代码分析（需要AI，加限流）
router.post('/', aiLimiter, analyzeController.analyze);
router.get('/:id', analyzeController.getById);
router.get('/:id/files', analyzeController.getFiles);

export default router;
