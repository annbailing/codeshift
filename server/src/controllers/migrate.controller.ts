import { Request, Response, NextFunction } from 'express';
import { migrateService } from '../services/migrate.service';

const errorResponse = (res: Response, status: number, message: string, code: string = 'UNKNOWN_ERROR') => {
  return res.status(status).json({
    success: false,
    error: { message, code },
  });
};

export const create = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { projectId, type } = req.body;

    if (!projectId || !type) {
      return errorResponse(res, 400, '项目ID和迁移类型不能为空', 'VALIDATION_ERROR');
    }

    // 校验迁移类型
    const validTypes = ['js-to-ts', 'jsx-to-tsx', 'commonjs-to-esm', 'ai-assisted'];
    if (!validTypes.includes(type)) {
      return errorResponse(res, 400, `无效的迁移类型，支持: ${validTypes.join(', ')}`, 'VALIDATION_ERROR');
    }

    const migration = await migrateService.create(projectId, type);
    res.json({ success: true, data: migration });
  } catch (error) {
    next(error);
  }
};

export const getById = async (req: Request, res: Response) => {
  const migration = migrateService.getById(req.params.id);
  if (!migration) {
    return errorResponse(res, 404, '迁移任务不存在', 'NOT_FOUND');
  }
  res.json({ success: true, data: migration });
};

export const start = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await migrateService.start(req.params.id);
    res.json({ success: true, data: { message: '迁移已完成' } });
  } catch (error) {
    next(error);
  }
};

export const rollback = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await migrateService.rollback(req.params.id);
    res.json({ success: true, data: { message: '回滚完成' } });
  } catch (error) {
    next(error);
  }
};

export const getReport = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const report = migrateService.getReport(req.params.id);
    res.json({ success: true, data: report });
  } catch (error) {
    next(error);
  }
};
