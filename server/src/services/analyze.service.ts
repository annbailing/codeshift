import { parser, FileInfo } from '../core/ast-parser';
import { projectService } from './project.service';
import { aiService, AnalysisResult } from './ai.service';
import { randomUUID } from 'crypto';

export interface AnalysisData {
  id: string;
  projectId: string;
  status: 'pending' | 'analyzing' | 'completed' | 'error';
  totalFiles: number;
  jsFiles: number;
  tsFiles: number;
  difficulty?: string;
  aiSummary?: string;
  suggestions?: string[];
  risks?: string[];
  estimatedTime?: string;
  files: FileInfo[];
  createdAt: string;
}

// 临时存储（最多保留100条，超出后清理最旧的）
const MAX_ANALYSES = 100;
const analyses: Map<string, AnalysisData> = new Map();

export class AnalyzeService {
  /**
   * 清理过期的分析记录
   */
  private cleanup(): void {
    if (analyses.size >= MAX_ANALYSES) {
      // 按创建时间排序，删除最旧的1/4
      const entries = Array.from(analyses.entries())
        .sort((a, b) => a[1].createdAt.localeCompare(b[1].createdAt));
      const toDelete = Math.ceil(entries.length / 4);
      for (let i = 0; i < toDelete; i++) {
        analyses.delete(entries[i][0]);
      }
    }
  }

  /**
   * 分析项目
   */
  async analyze(projectId: string): Promise<AnalysisData> {
    const project = projectService.getById(projectId);
    if (!project) {
      const err: any = new Error('项目不存在');
      err.statusCode = 404;
      throw err;
    }

    // 清理过期记录
    this.cleanup();

    const id = randomUUID().slice(0, 8);
    const analysis: AnalysisData = {
      id,
      projectId,
      status: 'analyzing',
      totalFiles: 0,
      jsFiles: 0,
      tsFiles: 0,
      files: [],
      createdAt: new Date().toISOString(),
    };

    analyses.set(id, analysis);

    try {
      // 获取项目文件
      const filePaths = projectService.getFiles(projectId);
      analysis.totalFiles = filePaths.length;

      // 解析每个文件
      const fileInfos: FileInfo[] = [];
      let jsCount = 0;
      let tsCount = 0;

      for (const filePath of filePaths) {
        const content = projectService.readFile(projectId, filePath);
        if (!content) continue;

        try {
          const info = parser.parseFile(filePath, content);
          fileInfos.push(info);

          if (info.type === 'js' || info.type === 'jsx') {
            jsCount++;
          } else {
            tsCount++;
          }
        } catch (error) {
          console.error(`解析文件失败: ${filePath}`, error);
        }
      }

      analysis.files = fileInfos;
      analysis.jsFiles = jsCount;
      analysis.tsFiles = tsCount;

      // AI分析
      try {
        const summary = this.generateCodeSummary(fileInfos);
        const aiResult = await aiService.analyzeCode(summary);
        analysis.difficulty = aiResult.difficulty;
        analysis.aiSummary = aiResult.summary;
        analysis.suggestions = Array.isArray(aiResult.suggestions) ? aiResult.suggestions : [];
        analysis.risks = Array.isArray(aiResult.risks) ? aiResult.risks : [];
        analysis.estimatedTime = aiResult.estimatedTime || '';
      } catch (aiError) {
        console.error('AI分析失败，跳过:', aiError);
        if (jsCount > 0) {
          analysis.difficulty = jsCount > 20 ? 'hard' : jsCount > 5 ? 'medium' : 'easy';
          analysis.aiSummary = `AI分析暂不可用。检测到 ${jsCount} 个JS文件需要迁移。`;
        } else {
          analysis.difficulty = 'none';
          analysis.aiSummary = '项目已经是TypeScript，无需迁移';
        }
      }

      analysis.status = 'completed';
      return analysis;
    } catch (error) {
      analysis.status = 'error';
      throw error;
    }
  }

  /**
   * 获取分析结果
   */
  getById(id: string): AnalysisData | undefined {
    return analyses.get(id);
  }

  /**
   * 获取文件分析列表
   */
  getFiles(analysisId: string): FileInfo[] {
    const analysis = analyses.get(analysisId);
    return analysis?.files || [];
  }

  /**
   * 生成代码摘要
   */
  private generateCodeSummary(files: FileInfo[]): string {
    const summary: string[] = [];

    summary.push(`文件总数: ${files.length}`);
    summary.push(`JS文件: ${files.filter(f => f.type === 'js' || f.type === 'jsx').length}`);
    summary.push(`TS文件: ${files.filter(f => f.type === 'ts' || f.type === 'tsx').length}`);

    // 统计代码行数
    const totalLines = files.reduce((sum, f) => sum + f.lines, 0);
    summary.push(`总代码行数: ${totalLines}`);

    // AST结构信息
    const totalFunctions = files.reduce((sum, f) => sum + f.functions.length, 0);
    const asyncFunctions = files.reduce((sum, f) => sum + f.functions.filter(fn => fn.isAsync).length, 0);
    const totalClasses = files.reduce((sum, f) => sum + f.classes.length, 0);
    const totalVariables = files.reduce((sum, f) => sum + f.variables.length, 0);
    const exportedCount = files.reduce((sum, f) => sum + f.functions.filter(fn => fn.isExported).length + f.classes.filter(c => c.isExported).length + f.variables.filter(v => v.isExported).length, 0);

    summary.push(`\nAST结构:`);
    summary.push(`函数总数: ${totalFunctions} (async: ${asyncFunctions})`);
    summary.push(`类总数: ${totalClasses}`);
    summary.push(`变量总数: ${totalVariables}`);
    summary.push(`导出数量: ${exportedCount}`);

    // 列出主要文件
    summary.push('\n主要文件:');
    files.slice(0, 20).forEach(f => {
      summary.push(`- ${f.path} (${f.lines}行, ${f.type}, ${f.functions.length}函数, ${f.classes.length}类)`);
    });

    // 统计导入依赖
    const allImports = files.flatMap(f => f.imports);
    const uniqueImports = [...new Set(allImports.map(i => i.module))];
    summary.push('\n主要依赖:');
    uniqueImports.slice(0, 15).forEach(dep => {
      summary.push(`- ${dep}`);
    });

    return summary.join('\n');
  }
}

export const analyzeService = new AnalyzeService();
