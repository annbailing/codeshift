import { Request, Response, NextFunction } from 'express';
import { analyzeService } from '../services/analyze.service';

const errorResponse = (res: Response, status: number, message: string, code: string = 'UNKNOWN_ERROR') => {
  return res.status(status).json({
    success: false,
    error: { message, code },
  });
};

export const analyze = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { projectId } = req.body;

    if (!projectId) {
      return errorResponse(res, 400, '项目ID不能为空', 'VALIDATION_ERROR');
    }

    const analysis = await analyzeService.analyze(projectId);
    res.json({ success: true, data: analysis });
  } catch (error) {
    next(error);
  }
};

export const getById = async (req: Request, res: Response) => {
  const analysis = analyzeService.getById(req.params.id);
  if (!analysis) {
    return errorResponse(res, 404, '分析结果不存在', 'NOT_FOUND');
  }
  res.json({ success: true, data: analysis });
};

export const getFiles = async (req: Request, res: Response) => {
  const analysis = analyzeService.getById(req.params.id);
  if (!analysis) {
    return errorResponse(res, 404, '分析结果不存在', 'NOT_FOUND');
  }
  const files = analyzeService.getFiles(req.params.id);
  res.json({ success: true, data: files });
};
