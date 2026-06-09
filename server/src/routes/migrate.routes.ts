import { Router } from 'express';
import * as migrateController from '../controllers/migrate.controller';

const router = Router();

// 迁移任务
router.post('/', migrateController.create);
router.get('/:id', migrateController.getById);
router.post('/:id/start', migrateController.start);
router.post('/:id/rollback', migrateController.rollback);
router.get('/:id/report', migrateController.getReport);

export default router;
