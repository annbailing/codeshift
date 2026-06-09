import rateLimit from 'express-rate-limit';

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15分钟
  max: 100, // 最多100次请求
  message: {
    success: false,
    error: { message: '请求过于频繁，请稍后再试', code: 'RATE_LIMIT_EXCEEDED' },
  },
  standardHeaders: true,
  legacyHeaders: false,
});

export const aiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1分钟
  max: 10, // 最多10次AI请求
  message: {
    success: false,
    error: { message: 'AI请求过于频繁，请稍后再试', code: 'AI_RATE_LIMIT_EXCEEDED' },
  },
});
