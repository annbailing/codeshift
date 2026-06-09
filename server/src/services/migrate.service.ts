import * as fs from 'fs';
import * as path from 'path';
import { transformer, TransformResult } from '../core/code-transformer';
import { projectService } from './project.service';
import { aiService } from './ai.service';
import { randomUUID } from 'crypto';

export interface MigrationData {
  id: string;
  projectId: string;
  type: string;
  status: 'pending' | 'running' | 'completed' | 'error' | 'rolledback';
  totalSteps: number;
  completedSteps: number;
  results: MigrationResult[];
  createdAt: string;
  completedAt?: string;
}

export interface MigrationResult {
  filePath: string;
  status: 'success' | 'failed' | 'skipped';
  originalCode?: string;
  transformedCode?: string;
  changes: any[];
  errors: string[];
  stats?: {
    functionsConverted: number;
    variablesTyped: number;
    interfacesGenerated: number;
    importsConverted: number;
  };
}

// 临时存储（最多保留50条，超出后清理最旧的）
const MAX_MIGRATIONS = 50;
const migrations: Map<string, MigrationData> = new Map();

// 项目级迁移锁：同一项目同时只能有一个迁移任务运行
const projectLocks: Set<string> = new Set();

export class MigrateService {
  /**
   * 清理过期的迁移记录
   */
  private cleanup(): void {
    if (migrations.size >= MAX_MIGRATIONS) {
      // 按创建时间排序，删除最旧的1/4
      const entries = Array.from(migrations.entries())
        .sort((a, b) => a[1].createdAt.localeCompare(b[1].createdAt));
      const toDelete = Math.ceil(entries.length / 4);
      for (let i = 0; i < toDelete; i++) {
        migrations.delete(entries[i][0]);
      }
    }
  }

  /**
   * 创建迁移任务
   */
  async create(projectId: string, type: string): Promise<MigrationData> {
    const project = projectService.getById(projectId);
    if (!project) {
      const err: any = new Error('项目不存在');
      err.statusCode = 404;
      throw err;
    }

    // 清理过期记录
    this.cleanup();

    const id = randomUUID().slice(0, 8);
    const migration: MigrationData = {
      id,
      projectId,
      type,
      status: 'pending',
      totalSteps: 0,
      completedSteps: 0,
      results: [],
      createdAt: new Date().toISOString(),
    };

    migrations.set(id, migration);
    return migration;
  }

  /**
   * 开始迁移
   */
  async start(migrationId: string): Promise<void> {
    const migration = migrations.get(migrationId);
    if (!migration) {
      const err: any = new Error('迁移任务不存在');
      err.statusCode = 404;
      throw err;
    }

    // 检查状态：只有pending状态可以开始
    if (migration.status !== 'pending') {
      const err: any = new Error(`迁移任务状态为 ${migration.status}，无法开始`);
      err.statusCode = 400;
      throw err;
    }

    // 检查项目级锁
    if (projectLocks.has(migration.projectId)) {
      const err: any = new Error('该项目已有迁移任务正在执行，请等待完成后再试');
      err.statusCode = 409;
      throw err;
    }

    projectLocks.add(migration.projectId);
    migration.status = 'running';

    try {
      // 获取需要迁移的文件
      const filePaths = projectService.getFiles(migration.projectId);
      const jsFiles = filePaths.filter(f => f.endsWith('.js') || f.endsWith('.jsx'));

      migration.totalSteps = jsFiles.length;

      // 逐个文件迁移
      for (const filePath of jsFiles) {
        try {
          const result = await this.migrateFile(migration.projectId, filePath, migration.type);
          migration.results.push(result);
          migration.completedSteps++;
        } catch (error) {
          migration.results.push({
            filePath,
            status: 'failed',
            errors: [error instanceof Error ? error.message : '迁移失败'],
            changes: [],
          });
          migration.completedSteps++;
        }
      }

      migration.status = 'completed';
      migration.completedAt = new Date().toISOString();
    } catch (error) {
      migration.status = 'error';
      throw error;
    } finally {
      projectLocks.delete(migration.projectId);
    }
  }

  /**
   * 迁移单个文件
   */
  private async migrateFile(
    projectId: string,
    filePath: string,
    type: string
  ): Promise<MigrationResult> {
    const content = projectService.readFile(projectId, filePath);
    if (!content) {
      return {
        filePath,
        status: 'skipped',
        errors: ['文件不存在或无法读取'],
        changes: [],
        stats: {
          functionsConverted: 0,
          variablesTyped: 0,
          interfacesGenerated: 0,
          importsConverted: 0,
        },
      };
    }

    let result: TransformResult;
    let newFilePath: string;

    switch (type) {
      case 'js-to-ts':
        // 完整的JS→TS转换
        result = await transformer.transformJSToTS(content, filePath);
        newFilePath = filePath.replace(/\.jsx?$/, '.tsx');
        break;
      case 'jsx-to-tsx':
        // 只做JSX→TSX转换（添加类型但不做模块转换）
        result = await transformer.transformJSToTS(content, filePath, false);
        newFilePath = filePath.replace(/\.jsx?$/, '.tsx');
        break;
      case 'commonjs-to-esm':
        // 只做CommonJS→ESM转换，保持原扩展名
        result = await transformer.transformCommonJSToESMOnly(content, filePath);
        newFilePath = filePath; // 保持原扩展名（.js 或 .jsx）
        break;
      case 'ai-assisted':
        // AI辅助迁移：使用AI生成的迁移计划
        try {
          const aiResult = await aiService.transformCode(content, 'js-to-ts');
          // 尝试解析AI返回的JSON结果
          let parsed: any;
          try {
            // 提取JSON部分
            const jsonMatch = aiResult.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
              parsed = JSON.parse(jsonMatch[0]);
            }
          } catch (e) {
            // JSON解析失败，使用原始结果
          }

          result = {
            success: true,
            originalCode: content,
            transformedCode: parsed?.transformedCode || aiResult,
            changes: Array.isArray(parsed?.changes) ? parsed.changes.map((c: any) => ({
              type: 'other' as const,
              description: c.description || c,
              line: c.line,
            })) : [{ type: 'other' as const, description: 'AI辅助转换' }],
            errors: [],
            stats: {
              functionsConverted: parsed?.changes?.filter((c: any) => c.type === 'add-type')?.length || 0,
              variablesTyped: 0,
              interfacesGenerated: 0,
              importsConverted: parsed?.changes?.filter((c: any) => c.type === 'convert-import')?.length || 0,
            },
          };
        } catch (aiError) {
          // AI失败，回退到标准转换
          result = await transformer.transformJSToTS(content, filePath);
        }
        newFilePath = filePath.replace(/\.jsx?$/, '.tsx');
        break;
      default:
        result = await transformer.transformJSToTS(content, filePath);
        newFilePath = filePath.replace(/\.jsx?$/, '.tsx');
    }

    // 保存转换后的文件
    if (result.success && result.transformedCode) {
      const project = projectService.getById(projectId);
      if (project?.localPath) {
        const fullPath = path.join(project.localPath, newFilePath);
        const dir = path.dirname(fullPath);
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
        fs.writeFileSync(fullPath, result.transformedCode, 'utf-8');

        // 扩展名改变时删除原文件（如 .js→.tsx），避免重复
        const oldFullPath = path.join(project.localPath, filePath);
        if (fullPath !== oldFullPath && fs.existsSync(oldFullPath)) {
          fs.unlinkSync(oldFullPath);
        }
      }
    }

    return {
      filePath,
      status: result.success ? 'success' : 'failed',
      originalCode: result.originalCode,
      transformedCode: result.transformedCode,
      changes: result.changes,
      errors: result.errors,
      stats: result.stats,
    };
  }

  /**
   * 获取迁移任务详情
   */
  getById(id: string): MigrationData | undefined {
    return migrations.get(id);
  }

  /**
   * 获取项目正在进行中的迁移任务
   */
  getActiveByProjectId(projectId: string): MigrationData | undefined {
    for (const migration of migrations.values()) {
      if (migration.projectId === projectId && (migration.status === 'running' || migration.status === 'pending')) {
        return migration;
      }
    }
    return undefined;
  }

  /**
   * 回滚迁移
   */
  async rollback(migrationId: string): Promise<void> {
    const migration = migrations.get(migrationId);
    if (!migration) {
      const err: any = new Error('迁移任务不存在');
      err.statusCode = 404;
      throw err;
    }

    // 检查状态：只有completed状态可以回滚
    if (migration.status !== 'completed') {
      const err: any = new Error(`迁移任务状态为 ${migration.status}，无法回滚`);
      err.statusCode = 400;
      throw err;
    }

    // 回滚：恢复原始文件
    const project = projectService.getById(migration.projectId);
    if (project?.localPath) {
      for (const result of migration.results) {
        if (result.status === 'success' && result.originalCode) {
          // commonjs-to-esm：新文件和原文件同名，用原始内容覆盖
          // js-to-ts / jsx-to-tsx：新文件是 .tsx，需要删除并恢复原文件
          if (migration.type === 'commonjs-to-esm') {
            const fullPath = path.join(project.localPath, result.filePath);
            fs.writeFileSync(fullPath, result.originalCode, 'utf-8');
          } else {
            // 删除 .tsx 新文件
            const newFilePath = result.filePath.replace(/\.jsx?$/, '.tsx');
            const newFullPath = path.join(project.localPath, newFilePath);
            if (fs.existsSync(newFullPath)) {
              fs.unlinkSync(newFullPath);
            }
            // 恢复原文件（迁移时已删除）
            const oldFullPath = path.join(project.localPath, result.filePath);
            if (!fs.existsSync(oldFullPath) && result.originalCode) {
              fs.writeFileSync(oldFullPath, result.originalCode, 'utf-8');
            }
          }
        }
      }
    }

    migration.status = 'rolledback';
  }

  /**
   * 获取迁移报告
   */
  getReport(migrationId: string): any {
    const migration = migrations.get(migrationId);
    if (!migration) {
      const err: any = new Error('迁移任务不存在');
      err.statusCode = 404;
      throw err;
    }

    // pending/running状态时返回进度信息而非空结果
    if (migration.status === 'pending' || migration.status === 'running') {
      return {
        id: migration.id,
        type: migration.type,
        status: migration.status,
        progress: {
          total: migration.totalSteps,
          completed: migration.completedSteps,
          percentage: migration.totalSteps > 0 ? Math.round((migration.completedSteps / migration.totalSteps) * 100) : 0,
        },
        message: migration.status === 'pending' ? '迁移任务等待执行' : `迁移进行中 (${migration.completedSteps}/${migration.totalSteps})`,
        createdAt: migration.createdAt,
      };
    }

    const successCount = migration.results.filter(r => r.status === 'success').length;
    const failedCount = migration.results.filter(r => r.status === 'failed').length;
    const skippedCount = migration.results.filter(r => r.status === 'skipped').length;

    return {
      id: migration.id,
      type: migration.type,
      status: migration.status,
      summary: {
        total: migration.totalSteps,
        success: successCount,
        failed: failedCount,
        skipped: skippedCount,
      },
      results: migration.results,
      createdAt: migration.createdAt,
      completedAt: migration.completedAt,
    };
  }
}

export const migrateService = new MigrateService();
