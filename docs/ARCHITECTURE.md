# CodeShift - 系统架构设计文档

> 版本：v1.0 | 日期：2026-06-04

---

## 一、系统架构概述

```
┌─────────────────────────────────────────────────────────────────┐
│                         用户界面层                               │
│                    React + TypeScript + Vite                     │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                         API 网关层                               │
│                Express + JWT鉴权 + 限流                           │
└─────────────────────────────────────────────────────────────────┘
                              │
          ┌───────────────────┼───────────────────┐
          ▼                   ▼                   ▼
┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
│   项目服务       │ │   分析服务       │ │   迁移服务       │
│ ProjectService  │ │ AnalysisService │ │ MigrationService│
└─────────────────┘ └─────────────────┘ └─────────────────┘
          │                   │                   │
          ▼                   ▼                   ▼
┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
│   Git 操作       │ │   AST 解析      │ │   AI 转换       │
│  simple-git     │ │ ts-morph/Babel  │ │   GPT-4/Claude  │
└─────────────────┘ └─────────────────┘ └─────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                         数据层                                   │
│           SQLite / PostgreSQL + Redis（任务队列）                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 二、核心模块设计

### 2.1 代码分析模块

```
输入：项目代码
    ↓
┌───────────────────────────────────────┐
│         1. 文件扫描                    │
│    遍历项目，识别JS/TS文件             │
└───────────────────────────────────────┘
    ↓
┌───────────────────────────────────────┐
│         2. AST 解析                    │
│    Babel解析JS → AST                   │
│    ts-morph解析TS → AST                │
└───────────────────────────────────────┘
    ↓
┌───────────────────────────────────────┐
│         3. 结构分析                    │
│    提取：函数、类、变量、导入导出        │
│    分析：依赖关系、调用链               │
└───────────────────────────────────────┘
    ↓
┌───────────────────────────────────────┐
│         4. AI 理解                     │
│    代码语义分析                        │
│    迁移难度评估                        │
│    风险点识别                          │
└───────────────────────────────────────┘
    ↓
输出：分析报告（JSON）
```

### 2.2 代码转换模块

```
输入：分析报告 + 迁移配置
    ↓
┌───────────────────────────────────────┐
│         1. 生成转换计划                │
│    AI生成每个文件的转换步骤            │
└───────────────────────────────────────┘
    ↓
┌───────────────────────────────────────┐
│         2. AST 操作                    │
│    ts-morph修改AST                     │
│    添加类型注解                        │
│    修改导入语句                        │
│    重命名标识符                        │
└───────────────────────────────────────┘
    ↓
┌───────────────────────────────────────┐
│         3. 代码生成                    │
│    AST → 新代码字符串                  │
│    格式化 + lint                       │
└───────────────────────────────────────┘
    ↓
输出：转换后的代码文件
```

### 2.3 任务调度模块

```
┌─────────────────────────────────────────┐
│              Task Queue                 │
│              (BullMQ + Redis)           │
└─────────────────────────────────────────┘
                    │
    ┌───────────────┼───────────────┐
    ▼               ▼               ▼
┌────────┐    ┌────────┐    ┌────────┐
│ 分析队列│    │ 转换队列│    │ 验证队列│
└────────┘    └────────┘    └────────┘
    │               │               │
    ▼               ▼               ▼
 Worker          Worker          Worker
```

---

## 三、数据模型设计

### 3.1 核心表

```sql
-- 项目表
CREATE TABLE Project (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(100) NOT NULL,
    repo_url VARCHAR(500) NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',  -- pending/analyzing/migrating/done
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 分析结果表
CREATE TABLE Analysis (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER REFERENCES Project(id),
    total_files INTEGER,
    js_files INTEGER,
    ts_files INTEGER,
    difficulty VARCHAR(20),  -- easy/medium/hard
    ai_summary TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 文件分析表
CREATE TABLE FileAnalysis (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    analysis_id INTEGER REFERENCES Analysis(id),
    file_path VARCHAR(500),
    file_type VARCHAR(20),  -- js/jsx/ts/tsx
    lines INTEGER,
    complexity INTEGER,
    needs_migration BOOLEAN,
    migration_type VARCHAR(50),
    ai_suggestion TEXT
);

-- 迁移任务表
CREATE TABLE Migration (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER REFERENCES Project(id),
    type VARCHAR(50),  -- js-to-ts/class-to-func/express-to-fastify
    status VARCHAR(20) DEFAULT 'pending',
    total_steps INTEGER,
    completed_steps INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    completed_at DATETIME
);

-- 迁移日志表
CREATE TABLE MigrationLog (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    migration_id INTEGER REFERENCES Migration(id),
    step VARCHAR(100),
    status VARCHAR(20),  -- success/failed/skipped
    message TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

---

## 四、技术选型理由

| 技术 | 选择理由 |
|------|----------|
| **ts-morph** | TypeScript官方AST操作库，类型安全，API友好 |
| **Babel** | JS解析标准，支持最新语法 |
| **BullMQ** | 成熟的Node.js任务队列，支持重试、延迟 |
| **Redis** | 任务队列后端，高性能 |
| **Express** | 轻量灵活，生态成熟 |
| **React** | 组件化，状态管理简单 |

---

## 五、安全设计

| 风险 | 措施 |
|------|------|
| 代码泄露 | 项目在临时目录处理，任务结束后清理 |
| 恶意代码 | AI分析时只读，转换在沙箱执行 |
| API滥用 | 限流 + 用户隔离 |
| Git凭证 | 只存token不存密码，使用环境变量 |

---

## 六、目录结构

```
codeshift/
├── client/                    # 前端
│   └── src/
│       ├── pages/             # 页面
│       │   ├── ProjectsPage.tsx
│       │   ├── AnalysisPage.tsx
│       │   ├── MigrationPage.tsx
│       │   └── ReportPage.tsx
│       ├── components/        # 组件
│       ├── services/          # API调用
│       └── stores/            # 状态管理
├── server/                    # 后端
│   └── src/
│       ├── controllers/       # 路由控制器
│       ├── services/          # 业务逻辑
│       │   ├── project.service.ts
│       │   ├── analysis.service.ts
│       │   ├── migration.service.ts
│       │   └── ai.service.ts
│       ├── core/              # 核心引擎
│       │   ├── ast-parser.ts  # AST解析
│       │   ├── code-transformer.ts  # 代码转换
│       │   └── git-service.ts # Git操作
│       ├── workers/           # 任务队列
│       └── routes/            # 路由定义
├── docs/                      # 文档
│   ├── PRD.md
│   └── ARCHITECTURE.md
└── package.json
```

---

## 七、开发路线图

### Phase 1：核心功能（第1-4周）

- [ ] 项目骨架搭建（前后端）
- [ ] GitHub仓库接入
- [ ] AST解析引擎
- [ ] JS → TS基础转换
- [ ] AI分析集成

### Phase 2：迁移能力（第5-8周）

- [ ] React Class → Function转换
- [ ] 批量文件处理
- [ ] 迁移方案生成
- [ ] 任务队列集成
- [ ] 回滚机制

### Phase 3：完善体验（第9-12周）

- [ ] 迁移报告
- [ ] 可视化Diff
- [ ] 测试验证
- [ ] 性能优化
- [ ] 文档完善
