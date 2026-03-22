# Miniclaw

一个轻量级个人 AI 助手框架，使用 TypeScript 编写。

## 功能特性

- 🤖 **Agent Loop** - 核心处理引擎，支持工具调用
- 🔧 **工具系统** - 文件操作、Shell 执行、网络搜索、消息发送、子代理生成
- 🧠 **LLM 提供者** - OpenAI 兼容接口，支持多提供者（OpenRouter、Anthropic、DeepSeek、Groq 等）
- 📡 **通道系统** - 通过 grammy 实现 Telegram 集成，可扩展架构
- 💾 **会话与记忆** - 持久化会话和长期/每日记忆
- ⏰ **定时任务与心跳** - 定时任务和周期性唤醒服务
- 🎯 **技能系统** - 基于 Markdown 的技能加载，支持元数据

## 安装

```bash
npm install
npm run build
```

## 快速开始

```bash
# 初始化配置
node dist/cli.js onboard

# 设置 API 密钥
export OPENROUTER_API_KEY=your-key

# 单条消息模式
node dist/cli.js agent -m "你好！"

# 交互模式
node dist/cli.js agent

# 启动完整网关服务
node dist/cli.js gateway
```

## CLI 命令

| 命令 | 描述 |
|------|------|
| `onboard` | 初始化配置和工作空间 |
| `agent -m "消息"` | 单条消息运行代理 |
| `agent` | 交互模式运行代理 |
| `gateway` | 启动网关服务（代理 + 通道 + 定时任务 + 心跳） |
| `status` | 显示当前配置 |
| `cron list` | 列出定时任务 |
| `cron add <名称> <表达式> <消息>` | 添加定时任务 |
| `cron remove <id>` | 删除定时任务 |

## 项目结构

```
miniclaw/
├── src/
│   ├── index.ts              # 主导出
│   ├── cli.ts                # CLI 命令
│   ├── agent/
│   │   ├── loop.ts           # 代理主循环
│   │   ├── context.ts        # 上下文构建器和技能加载器
│   │   ├── memory.ts         # 记忆存储
│   │   ├── subagent.ts       # 子代理管理器
│   │   └── tools/            # 工具实现
│   │       ├── base.ts       # 工具基类
│   │       ├── registry.ts   # 工具注册表
│   │       ├── filesystem.ts # 文件工具
│   │       ├── shell.ts      # Shell 执行
│   │       ├── web.ts        # 网络搜索/获取
│   │       ├── message.ts    # 通道消息
│   │       └── spawn.ts      # 子代理生成
│   ├── providers/
│   │   ├── base.ts           # LLM 提供者基类
│   │   └── openai.ts         # OpenAI 兼容提供者
│   ├── bus/
│   │   ├── events.ts         # 消息类型
│   │   └── queue.ts          # 消息总线
│   ├── channels/
│   │   ├── base.ts           # 通道基类
│   │   ├── manager.ts        # 通道管理器
│   │   └── telegram.ts       # Telegram 通道
│   ├── session/
│   │   └── manager.ts        # 会话持久化
│   ├── config/
│   │   ├── schema.ts         # Zod 配置模式
│   │   └── loader.ts         # 配置加载
│   ├── cron/
│   │   ├── types.ts          # 定时任务类型
│   │   └── service.ts        # 定时任务服务
│   ├── heartbeat/
│   │   └── service.ts        # 心跳服务
│   └── utils/
│       └── helpers.ts        # 工具函数
└── skills/                   # 内置技能
    └── weather/SKILL.md
```

## 配置

配置存储在 `~/.miniclaw/config.json`：

```json
{
  "agents": {
    "workspace": "~/miniclaw-workspace",
    "defaults": {
      "model": "openrouter/anthropic/claude-3.5-sonnet",
      "maxTokens": 4096,
      "temperature": 0.7
    }
  },
  "channels": {
    "telegram": {
      "enabled": true,
      "token": "your-bot-token",
      "allowedUsers": ["user-id"]
    }
  },
  "providers": {
    "openrouter": {
      "apiKey": "your-api-key"
    }
  }
}
```

### 环境变量

也可以通过环境变量设置配置：

```bash
export MINICLAW_AGENTS__DEFAULTS__MODEL="anthropic/claude-3-5-sonnet"
export MINICLAW_PROVIDERS__OPENROUTER__API_KEY="sk-or-..."
export OPENROUTER_API_KEY="sk-or-..."  # 也可以
```

## 支持的提供者

| 提供者 | 环境变量 |
|--------|----------|
| OpenRouter | `OPENROUTER_API_KEY` |
| Anthropic | `ANTHROPIC_API_KEY` |
| OpenAI | `OPENAI_API_KEY` |
| DeepSeek | `DEEPSEEK_API_KEY` |
| Groq | `GROQ_API_KEY` |
| 智谱 | `ZHIPU_API_KEY` |

## 工具

| 工具 | 描述 |
|------|------|
| `read_file` | 读取文件内容 |
| `write_file` | 写入文件内容 |
| `edit_file` | 替换文件中的文本 |
| `list_dir` | 列出目录内容 |
| `delete_file` | 删除文件 |
| `exec` | 执行 Shell 命令 |
| `web_search` | 网络搜索（Brave API） |
| `web_fetch` | 获取并提取网页内容 |
| `message` | 发送消息到通道 |
| `spawn` | 生成后台子代理 |

## 技能

技能以 Markdown 文件形式存储在 `workspace/skills/<名称>/SKILL.md`：

```markdown
---
name: weather
description: 获取天气信息
metadata: {"nanobot":{"emoji":"🌤️"}}
---

# 天气技能

给代理的指令...
```

## 开发

```bash
# 构建
npm run build

# 开发模式（监视）
npm run dev

# 类型检查
npm run typecheck

# 运行测试
npm run test
```

## 许可证

MIT