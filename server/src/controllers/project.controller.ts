import { Request, Response, NextFunction } from 'express';
import { projectService } from '../services/project.service';

const errorResponse = (res: Response, status: number, message: string, code: string = 'UNKNOWN_ERROR') => {
  return res.status(status).json({
    success: false,
    error: { message, code },
  });
};

export const create = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, repoUrl } = req.body;

    if (!name || !repoUrl) {
      return errorResponse(res, 400, '项目名称和仓库地址不能为空', 'VALIDATION_ERROR');
    }

    // 校验名称长度和字符
    if (name.length > 100) {
      return errorResponse(res, 400, '项目名称过长', 'VALIDATION_ERROR');
    }
    if (!/^[\w一-龥\-\.]+$/.test(name)) {
      return errorResponse(res, 400, '项目名称包含非法字符', 'VALIDATION_ERROR');
    }

    const project = await projectService.create(name, repoUrl);

    // 异步克隆项目
    projectService.clone(project.id).catch(err => {
      console.error('克隆项目失败:', err);
    });

    res.status(201).json({ success: true, data: project });
  } catch (error) {
    next(error);
  }
};

export const getList = async (_req: Request, res: Response) => {
  const list = projectService.getList();
  res.json({ success: true, data: list });
};

export const getById = async (req: Request, res: Response) => {
  const project = projectService.getById(req.params.id);
  if (!project) {
    return errorResponse(res, 404, '项目不存在', 'NOT_FOUND');
  }
  res.json({ success: true, data: project });
};

export const remove = async (req: Request, res: Response) => {
  const success = projectService.remove(req.params.id);
  if (!success) {
    return errorResponse(res, 404, '项目不存在', 'NOT_FOUND');
  }
  res.json({ success: true, data: { message: '删除成功' } });
};
