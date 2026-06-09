import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import fs from 'fs';

import { errorHandler } from './middlewares/errorHandler';
import { apiLimiter } from './middlewares/rateLimiter';

import projectRoutes from './routes/project.routes';
import analyzeRoutes from './routes/analyze.routes';
import migrateRoutes from './routes/migrate.routes';

const app = express();

// 安全头
app.use(helmet());

// CORS
const corsOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',')
  : ['http://localhost:5173', 'http://127.0.0.1:5173'];

app.use(cors({
  origin: corsOrigins,
  credentials: true,
}));

// 请求体解析
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 创建临时工作目录
const workDir = path.resolve(__dirname, '../workspaces');
if (!fs.existsSync(workDir)) {
  fs.mkdirSync(workDir, { recursive: true });
}

// 限流
app.use('/api', apiLimiter);

// 路由
app.use('/api/projects', projectRoutes);
app.use('/api/analyze', analyzeRoutes);
app.use('/api/migrate', migrateRoutes);

// 健康检查
app.get('/api/health', (_req, res) => {
  res.json({ success: true, data: { status: 'ok', version: '1.0.0' } });
});

// 404 兜底路由
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: { message: '接口不存在' },
  });
});

// 错误处理
app.use(errorHandler);

export default app;
