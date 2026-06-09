# CodeShift - AI代码迁移助手

> AI驱动的智能代码迁移工具，帮助开发者将老项目自动迁移到新技术栈

核心闭环：**分析旧代码 → 生成迁移方案 → 自动改代码 → 测试验证**

---

## 功能特性

| 功能 | 说明 |
|------|------|
| 项目接入 | GitHub仓库连接，代码拉取 |
| 代码分析 | AST解析，依赖分析，代码结构理解 |
| 迁移方案 | AI生成迁移计划，风险评估 |
| 代码转换 | 自动转换JS→TS，框架替换等 |
| 迁移报告 | 迁移过程记录，变更统计 |

---

## 技术栈

- **前端**：React 18 + TypeScript + Vite 5 + TailwindCSS 3
- **后端**：Express 4 + TypeScript + ts-morph + Babel
- **AI**：OpenAI GPT-4 / Claude
- **任务队列**：BullMQ + Redis（规划中）

---

## 快速开始

### 环境要求

- Node.js >= 18
- npm 或 yarn

### 安装

```bash
# 克隆项目
git clone https://github.com/your-username/codeshift.git
cd codeshift

# 安装后端依赖
cd server
npm install

# 配置环境变量
cp ../.env.example .env
# 编辑 .env 填入你的 AI API Key

# 启动后端
npm run dev

# 新终端，安装前端依赖
cd ../client
npm install

# 启动前端
npm run dev
```

访问 http://localhost:5173

---

## 项目结构

```
codeshift/
├── client/                    # 前端 (React 18 + Vite 5)
│   └── src/
│       ├── pages/             # 3个页面
│       ├── components/        # 组件
│       └── services/          # API调用
├── server/                    # 后端 (Express 4 + TypeScript)
│   └── src/
│       ├── controllers/       # 路由控制器
│       ├── services/          # 业务逻辑
│       ├── core/              # 核心引擎（AST解析、代码转换）
│       └── routes/            # 路由定义
└── docs/                      # 文档
    ├── PRD.md
    └── ARCHITECTURE.md
```

---

## 支持的迁移场景

| 场景 | 说明 | 状态 |
|------|------|------|
| JavaScript → TypeScript | 文件转换 + 类型添加 | ✅ 已实现 |
| React Class → Function | 生命周期 → Hooks | 🔜 规划中 |
| Express → Fastify | 框架迁移 | 🔜 规划中 |
| Webpack → Vite | 构建工具迁移 | 🔜 规划中 |

---

## API文档

详见 [docs/PRD.md](docs/PRD.md)

---

## 版权声明

Copyright © 2026. 保留所有权利。
