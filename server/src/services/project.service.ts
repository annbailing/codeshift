import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import simpleGit, { SimpleGit } from 'simple-git';
import { config } from '../config';

export interface ProjectData {
  id: string;
  name: string;
  repoUrl: string;
  type: 'github' | 'local';
  status: 'pending' | 'cloning' | 'ready' | 'error';
  localPath?: string;
  createdAt: string;
  error?: string;
}

// 数据持久化文件
const DATA_FILE = path.resolve(__dirname, '../../data/projects.json');

// 临时存储
const projects: Map<string, ProjectData> = new Map();

export class ProjectService {
  private workspaceDir: string;

  constructor() {
    this.workspaceDir = path.resolve(__dirname, config.workspace.dir);
    if (!fs.existsSync(this.workspaceDir)) {
      fs.mkdirSync(this.workspaceDir, { recursive: true });
    }

    // 加载已保存的数据
    this.loadData();
  }

  /**
   * 加载数据
   */
  private loadData(): void {
    try {
      if (fs.existsSync(DATA_FILE)) {
        const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
        data.forEach((p: ProjectData) => {
          // 验证本地路径是否还存在
          if (p.type === 'local' && p.localPath) {
            if (fs.existsSync(p.localPath)) {
              p.status = 'ready';
            } else {
              p.status = 'error';
              p.error = '本地路径不存在';
            }
          }
          projects.set(p.id, p);
        });
        console.log(`加载了 ${projects.size} 个项目`);
      }
    } catch (error) {
      console.error('加载项目数据失败:', error);
    }
  }

  /**
   * 保存数据
   */
  private saveData(): void {
    try {
      const dir = path.dirname(DATA_FILE);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const data = Array.from(projects.values());
      fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
    } catch (error) {
      console.error('保存项目数据失败:', error);
    }
  }

  /**
   * 创建项目
   */
  async create(name: string, repoUrl: string): Promise<ProjectData> {
    // 校验name长度
    if (name.length > 100) {
      const err: any = new Error('项目名称过长');
      err.statusCode = 400;
      throw err;
    }

    const id = randomUUID().slice(0, 8);
    const isLocal = !repoUrl.startsWith('http');

    const project: ProjectData = {
      id,
      name,
      repoUrl,
      type: isLocal ? 'local' : 'github',
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    // 本地路径：只允许 workspaces 目录下的路径
    if (isLocal) {
      const resolvedPath = path.resolve(repoUrl);
      const workspacesPath = path.resolve(this.workspaceDir);

      // 安全检查：必须在 workspaces 目录下
      if (!resolvedPath.startsWith(workspacesPath + path.sep) && resolvedPath !== workspacesPath) {
        const err: any = new Error('本地路径必须在 workspaces 目录下');
        err.statusCode = 400;
        throw err;
      }

      if (fs.existsSync(repoUrl)) {
        project.localPath = repoUrl;
        project.status = 'ready';
      } else {
        project.status = 'error';
        project.error = '本地路径不存在';
      }
    }

    projects.set(id, project);
    this.saveData();
    return project;
  }

  /**
   * 克隆项目
   */
  async clone(projectId: string): Promise<void> {
    const project = projects.get(projectId);
    if (!project) {
      const err: any = new Error('项目不存在');
      err.statusCode = 404;
      throw err;
    }

    project.status = 'cloning';

    try {
      const projectDir = path.join(this.workspaceDir, project.id);

      if (fs.existsSync(projectDir)) {
        fs.rmSync(projectDir, { recursive: true, force: true });
      }

      const git: SimpleGit = simpleGit();
      await git.clone(project.repoUrl, projectDir);

      project.localPath = projectDir;
      project.status = 'ready';
      this.saveData();
    } catch (error) {
      project.status = 'error';
      project.error = error instanceof Error ? error.message : '克隆失败';
      this.saveData();
      throw error;
    }
  }

  /**
   * 获取项目列表
   */
  getList(): ProjectData[] {
    return Array.from(projects.values());
  }

  /**
   * 获取项目详情
   */
  getById(id: string): ProjectData | undefined {
    return projects.get(id);
  }

  /**
   * 删除项目
   */
  remove(id: string): boolean {
    const project = projects.get(id);
    if (!project) return false;

    // 操作中的项目不可删除
    if (project.status === 'cloning') {
      const err: any = new Error('项目正在克隆中，无法删除');
      err.statusCode = 400;
      throw err;
    }

    // 检查是否有进行中的迁移任务（延迟导入避免循环依赖）
    const { migrateService } = require('./migrate.service');
    const activeMigration = migrateService.getActiveByProjectId(id);
    if (activeMigration) {
      const err: any = new Error('项目有正在进行的迁移任务，无法删除');
      err.statusCode = 400;
      throw err;
    }

    // 清理本地文件
    if (project.localPath && fs.existsSync(project.localPath)) {
      fs.rmSync(project.localPath, { recursive: true, force: true });
    }

    projects.delete(id);
    this.saveData();
    return true;
  }

  /**
   * 获取项目文件列表
   */
  getFiles(projectId: string): string[] {
    const project = projects.get(projectId);
    if (!project?.localPath) return [];

    const files = this.walkDir(project.localPath).filter(
      f => f.endsWith('.js') || f.endsWith('.jsx') || f.endsWith('.ts') || f.endsWith('.tsx')
    );

    // 返回相对于项目根目录的路径
    return files.map(f => path.relative(project.localPath!, f));
  }

  /**
   * 读取文件内容
   */
  readFile(projectId: string, filePath: string): string | null {
    const project = projects.get(projectId);
    if (!project?.localPath) return null;

    // 支持绝对路径和相对路径
    const fullPath = path.isAbsolute(filePath) ? filePath : path.join(project.localPath, filePath);

    // 安全检查：防止路径穿越
    const resolvedPath = path.resolve(fullPath);
    const projectPath = path.resolve(project.localPath);
    if (!resolvedPath.startsWith(projectPath + path.sep) && resolvedPath !== projectPath) {
      console.error('路径穿越攻击尝试:', filePath);
      return null;
    }

    if (!fs.existsSync(fullPath)) return null;

    return fs.readFileSync(fullPath, 'utf-8');
  }

  /**
   * 递归遍历目录
   */
  private walkDir(dir: string, depth: number = 0): string[] {
    const MAX_DEPTH = 10;
    if (depth > MAX_DEPTH) return [];

    const results: string[] = [];
    const list = fs.readdirSync(dir);

    list.forEach(file => {
      const filePath = path.join(dir, file);
      try {
        const stat = fs.statSync(filePath);

        // 跳过隐藏目录、node_modules、符号链接
        if (stat.isDirectory() && !file.startsWith('.') && file !== 'node_modules' && !stat.isSymbolicLink()) {
          results.push(...this.walkDir(filePath, depth + 1));
        } else if (stat.isFile()) {
          results.push(filePath);
        }
      } catch (e) {
        // 文件在遍历过程中被删除，跳过
      }
    });

    return results;
  }
}

export const projectService = new ProjectService();
