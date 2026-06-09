import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import app from './app';
import { config } from './config';

// 反向代理信任（Nginx等）
if (process.env.TRUST_PROXY === '1') {
  app.set('trust proxy', 1);
}

const PORT = config.port || 3001;

// 未捕获异常处理
process.on('uncaughtException', (err) => {
  console.error('未捕获异常:', err);
  // 不立即退出，等待当前请求处理完
});

process.on('unhandledRejection', (reason) => {
  console.error('未处理的Promise拒绝:', reason);
});

app.listen(PORT, () => {
  console.log(`🚀 CodeShift server running on http://localhost:${PORT}`);
  console.log(`📝 Environment: ${config.nodeEnv}`);
});
