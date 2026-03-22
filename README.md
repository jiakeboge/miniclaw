# Miniclaw

A lightweight personal AI assistant framework written in TypeScript.

## Features

- 🤖 **Agent Loop** - Core processing engine with tool calling support
- 🔧 **Tools** - File operations, shell execution, web search, messaging, subagent spawning
- 🧠 **LLM Providers** - OpenAI-compatible with multi-provider support (OpenRouter, Anthropic, DeepSeek, Groq, etc.)
- 📡 **Channels** - Telegram integration via grammy, extensible architecture
- 💾 **Session & Memory** - Persistent sessions and long-term/daily memory
- ⏰ **Cron & Heartbeat** - Scheduled tasks and periodic wake-up service
- 🎯 **Skills** - Markdown-based skill loading with metadata

## Installation

```bash
npm install
npm run build
```

## Quick Start

```bash
# Initialize configuration
node dist/cli.js onboard

# Set your API key
export OPENROUTER_API_KEY=your-key

# Run agent with a single message
node dist/cli.js agent -m "Hello!"

# Start interactive mode
node dist/cli.js agent

# Start full gateway service
node dist/cli.js gateway
```

## CLI Commands

| Command | Description |
|---------|-------------|
| `onboard` | Initialize configuration and workspace |
| `agent -m "message"` | Run agent with a single message |
| `agent` | Run agent in interactive mode |
| `gateway` | Start gateway service (agent + channels + cron + heartbeat) |
| `status` | Show current configuration |
| `cron list` | List scheduled jobs |
| `cron add <name> <schedule> <message>` | Add a new cron job |
| `cron remove <id>` | Remove a cron job |

## Project Structure

```
miniclaw/
├── src/
│   ├── index.ts              # Main exports
│   ├── cli.ts                # CLI commands
│   ├── agent/
│   │   ├── loop.ts           # Agent main loop
│   │   ├── context.ts        # Context builder & skills loader
│   │   ├── memory.ts         # Memory store
│   │   ├── subagent.ts       # Subagent manager
│   │   └── tools/            # Tool implementations
│   │       ├── base.ts       # Tool base class
│   │       ├── registry.ts   # Tool registry
│   │       ├── filesystem.ts # File tools
│   │       ├── shell.ts      # Shell execution
│   │       ├── web.ts        # Web search/fetch
│   │       ├── message.ts    # Channel messaging
│   │       └── spawn.ts      # Subagent spawning
│   ├── providers/
│   │   ├── base.ts           # LLM provider base
│   │   └── openai.ts         # OpenAI-compatible provider
│   ├── bus/
│   │   ├── events.ts         # Message types
│   │   └── queue.ts          # Message bus
│   ├── channels/
│   │   ├── base.ts           # Channel base class
│   │   ├── manager.ts        # Channel manager
│   │   └── telegram.ts       # Telegram channel
│   ├── session/
│   │   └── manager.ts        # Session persistence
│   ├── config/
│   │   ├── schema.ts         # Zod configuration schema
│   │   └── loader.ts         # Config loading
│   ├── cron/
│   │   ├── types.ts          # Cron types
│   │   └── service.ts        # Cron service
│   ├── heartbeat/
│   │   └── service.ts        # Heartbeat service
│   └── utils/
│       └── helpers.ts        # Utility functions
└── skills/                   # Built-in skills
    └── weather/SKILL.md
```

## Configuration

Configuration is stored in `~/.miniclaw/config.json`:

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

### Environment Variables

Configuration can also be set via environment variables:

```bash
export MINICLAW_AGENTS__DEFAULTS__MODEL="anthropic/claude-3-5-sonnet"
export MINICLAW_PROVIDERS__OPENROUTER__API_KEY="sk-or-..."
export OPENROUTER_API_KEY="sk-or-..."  # Also works
```

## Supported Providers

| Provider | Environment Variable |
|----------|---------------------|
| OpenRouter | `OPENROUTER_API_KEY` |
| Anthropic | `ANTHROPIC_API_KEY` |
| OpenAI | `OPENAI_API_KEY` |
| DeepSeek | `DEEPSEEK_API_KEY` |
| Groq | `GROQ_API_KEY` |
| Zhipu | `ZHIPU_API_KEY` |

## Tools

| Tool | Description |
|------|-------------|
| `read_file` | Read file contents |
| `write_file` | Write content to file |
| `edit_file` | Replace text in file |
| `list_dir` | List directory contents |
| `delete_file` | Delete a file |
| `exec` | Execute shell commands |
| `web_search` | Search the web (Brave API) |
| `web_fetch` | Fetch and extract web content |
| `message` | Send message to channel |
| `spawn` | Spawn background subagent |

## Skills

Skills are stored as markdown files in `workspace/skills/<name>/SKILL.md`:

```markdown
---
name: weather
description: Get weather information
metadata: {"nanobot":{"emoji":"🌤️"}}
---

# Weather Skill

Instructions for the agent...
```

## Development

```bash
# Build
npm run build

# Development mode (watch)
npm run dev

# Type check
npm run typecheck

# Run tests
npm run test
```

## License

MIT