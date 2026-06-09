export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',

  // AI配置
  ai: {
    provider: process.env.AI_PROVIDER || 'openai',
    apiKey: process.env.AI_API_KEY || '',
    model: process.env.AI_MODEL || 'gpt-4',
    baseUrl: process.env.AI_BASE_URL || 'https://api.openai.com/v1',
  },

  // GitHub配置
  github: {
    token: process.env.GITHUB_TOKEN || '',
  },

  // 工作目录
  workspace: {
    dir: process.env.WORKSPACE_DIR || '../workspaces',
  },
};
