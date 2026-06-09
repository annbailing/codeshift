import OpenAI from 'openai';
import { config } from '../config';

export interface AnalysisResult {
  summary: string;
  difficulty: 'easy' | 'medium' | 'hard';
  suggestions: string[];
  risks: string[];
  estimatedTime: string;
}

export interface MigrationPlan {
  steps: MigrationStep[];
  totalEstimatedTime: string;
  risks: string[];
}

export interface MigrationStep {
  order: number;
  description: string;
  files: string[];
  type: 'rename' | 'add-type' | 'convert-syntax' | 'update-import' | 'other';
}

/**
 * AI服务 - 代码分析和迁移建议
 */
export class AIService {
  private client: OpenAI;

  constructor() {
    this.client = new OpenAI({
      apiKey: config.ai.apiKey,
      baseURL: config.ai.baseUrl,
    });
  }

  /**
   * 分析代码库
   */
  async analyzeCode(codeSummary: string): Promise<AnalysisResult> {
    const prompt = `分析以下JavaScript代码库，评估迁移到TypeScript的难度和建议：

代码概要：
${codeSummary}

请返回JSON格式的分析结果：
{
  "summary": "代码库概述",
  "difficulty": "easy/medium/hard",
  "suggestions": ["建议1", "建议2"],
  "risks": ["风险1", "风险2"],
  "estimatedTime": "预计时间"
}`;

    const response = await this.client.chat.completions.create({
      model: config.ai.model,
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
    });

    const content = response.choices[0]?.message?.content || '{}';
    const parsed = JSON.parse(content);

    // 校验difficulty字段
    const validDifficulties = ['easy', 'medium', 'hard'];
    if (!validDifficulties.includes(parsed.difficulty)) {
      parsed.difficulty = 'medium'; // 默认值
    }

    // 确保数组字段存在
    parsed.suggestions = Array.isArray(parsed.suggestions) ? parsed.suggestions : [];
    parsed.risks = Array.isArray(parsed.risks) ? parsed.risks : [];

    return parsed as AnalysisResult;
  }

  /**
   * 生成迁移计划
   */
  async generateMigrationPlan(
    analysis: AnalysisResult,
    fileInfo: string
  ): Promise<MigrationPlan> {
    const prompt = `基于以下分析结果，生成详细的JavaScript到TypeScript迁移计划：

分析结果：
- 难度：${analysis.difficulty}
- 建议：${analysis.suggestions.join(', ')}
- 风险：${analysis.risks.join(', ')}

文件信息：
${fileInfo}

请返回JSON格式的迁移计划：
{
  "steps": [
    {
      "order": 1,
      "description": "步骤描述",
      "files": ["文件路径"],
      "type": "rename/add-type/convert-syntax/update-import/other"
    }
  ],
  "totalEstimatedTime": "总预计时间",
  "risks": ["迁移风险"]
}`;

    const response = await this.client.chat.completions.create({
      model: config.ai.model,
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
    });

    const content = response.choices[0]?.message?.content || '{}';
    const parsed = JSON.parse(content);

    // 校验返回值结构
    parsed.steps = Array.isArray(parsed.steps) ? parsed.steps.map((step: any) => ({
      order: step.order || 0,
      description: step.description || '',
      files: Array.isArray(step.files) ? step.files : [],
      type: ['rename', 'add-type', 'convert-syntax', 'update-import', 'other'].includes(step.type)
        ? step.type
        : 'other',
    })) : [];

    parsed.risks = Array.isArray(parsed.risks) ? parsed.risks : [];

    return parsed as MigrationPlan;
  }

  /**
   * AI辅助代码转换
   */
  async transformCode(
    code: string,
    transformationType: string
  ): Promise<string> {
    // 限制代码大小（最大50KB）
    const MAX_CODE_SIZE = 50 * 1024;
    if (code.length > MAX_CODE_SIZE) {
      throw new Error('代码文件过大，请手动处理');
    }

    const prompt = `将以下JavaScript代码转换为TypeScript，要求：
1. 添加必要的类型注解
2. 保持代码逻辑不变
3. 使用现代TypeScript语法

转换类型：${transformationType}

原始代码：
\`\`\`javascript
${code}
\`\`\`

请直接返回转换后的TypeScript代码，不需要解释：`;

    const response = await this.client.chat.completions.create({
      model: config.ai.model,
      messages: [{ role: 'user', content: prompt }],
    });

    const content = response.choices[0]?.message?.content || code;
    // 提取代码块
    const codeMatch = content.match(/```(?:typescript|ts)?\n([\s\S]*?)```/);
    return codeMatch ? codeMatch[1].trim() : content;
  }
}

export const aiService = new AIService();
