import { Command } from "commander";
import chalk from "chalk";
import ora from "ora";
import readline from "readline";
import { loadConfig, saveConfig, getApiKey, resolveModel } from "./config/loader.js";
import { Config, defaultConfig } from "./config/schema.js";
import { MessageBus } from "./bus/queue.js";
import { InboundMessage } from "./bus/events.js";
import { SessionManager } from "./session/manager.js";
import { AgentLoop } from "./agent/loop.js";
import { OpenAIProvider } from "./providers/openai.js";
import { ToolRegistry } from "./agent/tools/registry.js";
import { ReadFileTool, WriteFileTool, EditFileTool, ListDirTool, DeleteFileTool } from "./agent/tools/filesystem.js";
import { ExecTool } from "./agent/tools/shell.js";
import { WebSearchTool, WebFetchTool } from "./agent/tools/web.js";
import { MessageTool } from "./agent/tools/message.js";
import { SpawnTool } from "./agent/tools/spawn.js";
import { ChannelManager } from "./channels/manager.js";
import { CronService } from "./cron/service.js";
import { HeartbeatService } from "./heartbeat/service.js";
import { MINICLAW_DIR, ensureDir, fileExists, writeTextFile } from "./utils/helpers.js";

const program = new Command();

program
  .name("miniclaw")
  .description("A lightweight personal AI assistant framework")
  .version("0.1.0");

// Onboard command
program
  .command("onboard")
  .description("Initialize miniclaw configuration and workspace")
  .option("-w, --workspace <path>", "Workspace directory", "~/miniclaw-workspace")
  .option("-m, --model <model>", "Default model", "openrouter/anthropic/claude-3.5-sonnet")
  .action(async (options) => {
    const spinner = ora("Setting up miniclaw...").start();

    try {
      // Check if config already exists
      const configExists = await fileExists(join(MINICLAW_DIR, "config.json"));
      if (configExists) {
        spinner.warn("Config already exists. Use 'miniclaw config' to modify.");
        return;
      }

      // Create config
      const config: Config = {
        ...defaultConfig,
        agents: {
          ...defaultConfig.agents,
          workspace: options.workspace,
          defaults: {
            ...defaultConfig.agents.defaults,
            model: options.model,
          },
        },
      };

      // Save config
      await ensureDir(MINICLAW_DIR);
      await saveConfig(config);

      // Create workspace directories
      const workspace = options.workspace.replace("~", process.env.HOME || "");
      await ensureDir(join(workspace, "memory"));
      await ensureDir(join(workspace, "skills"));

      // Create default files
      await writeTextFile(join(workspace, "MEMORY.md"), "# Long-term Memory\n\nStore important information here.\n");
      await writeTextFile(join(workspace, "HEARTBEAT.md"), "Check if there's anything that needs attention.");

      spinner.succeed("Miniclaw initialized successfully!");
      console.log("\nNext steps:");
      console.log(chalk.gray("1. Set your API key:"), "export OPENROUTER_API_KEY=your-key");
      console.log(chalk.gray("2. Run agent:"), "miniclaw agent -m 'Hello!'");
      console.log(chalk.gray("3. Start gateway:"), "miniclaw gateway");
    } catch (error) {
      spinner.fail("Failed to initialize miniclaw");
      console.error(error);
      process.exit(1);
    }
  });

// Agent command
program
  .command("agent")
  .description("Run the agent interactively or with a single message")
  .option("-m, --message <message>", "Single message to send (non-interactive)")
  .option("-s, --session <key>", "Session key", "cli:default")
  .action(async (options) => {
    try {
      const config = await loadConfig();
      const { provider, model } = resolveModel(config.agents.defaults.model, config);
      const apiKey = getApiKey(config, provider);

      if (!apiKey) {
        console.error(chalk.red("Error:"), `API key not found for provider: ${provider}`);
        console.log("Set environment variable or configure in config.json");
        process.exit(1);
      }

      // Initialize components
      const bus = new MessageBus();
      const sessionManager = new SessionManager();
      await sessionManager.init();

      const registry = new ToolRegistry();
      registerTools(registry, config, bus);

      const llmProvider = new OpenAIProvider({
        provider,
        model,
        apiKey,
        maxTokens: config.agents.defaults.maxTokens,
        temperature: config.agents.defaults.temperature,
      });

      const agent = new AgentLoop({
        bus,
        provider: llmProvider,
        registry,
        sessionManager,
        config,
      });

      await agent.init();

      if (options.message) {
        // Single message mode
        const spinner = ora("Thinking...").start();
        const response = await agent.processDirect(options.message, options.session);
        spinner.stop();
        console.log(response);
      } else {
        // Interactive mode
        console.log(chalk.dim("Miniclaw Agent (type 'exit' to quit)"));
        console.log();

        const rl = readline.createInterface({
          input: process.stdin,
          output: process.stdout,
        });

        const prompt = () => {
          rl.question(chalk.cyan("You: "), async (input) => {
            if (input.toLowerCase() === "exit") {
              rl.close();
              return;
            }

            if (input.trim()) {
              const spinner = ora("Thinking...").start();
              const response = await agent.processDirect(input, options.session);
              spinner.stop();
              console.log(chalk.green("Miniclaw:"), response);
              console.log();
            }

            prompt();
          });
        };

        prompt();
      }
    } catch (error) {
      console.error(chalk.red("Error:"), error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

// Gateway command
program
  .command("gateway")
  .description("Start the gateway service (agent + channels + cron + heartbeat)")
  .action(async () => {
    try {
      const config = await loadConfig();
      const { provider, model } = resolveModel(config.agents.defaults.model, config);
      const apiKey = getApiKey(config, provider);

      if (!apiKey) {
        console.error(chalk.red("Error:"), `API key not found for provider: ${provider}`);
        process.exit(1);
      }

      // Initialize components
      const bus = new MessageBus();
      const sessionManager = new SessionManager();
      await sessionManager.init();

      const registry = new ToolRegistry();
      registerTools(registry, config, bus);

      const llmProvider = new OpenAIProvider({
        provider,
        model,
        apiKey,
        maxTokens: config.agents.defaults.maxTokens,
        temperature: config.agents.defaults.temperature,
      });

      const agent = new AgentLoop({
        bus,
        provider: llmProvider,
        registry,
        sessionManager,
        config,
      });

      await agent.init();

      // Channel manager
      const channelManager = new ChannelManager(config, bus);
      await channelManager.init();

      // Cron service
      const cronService = new CronService(async (job) => {
        const msg: InboundMessage = {
          channel: "system",
          senderId: "cron",
          chatId: job.payload.to || "cron",
          content: job.payload.message,
          timestamp: new Date(),
          media: [],
          metadata: { jobId: job.id },
        };
        await bus.publishInbound(msg);
      });
      await cronService.init();

      // Heartbeat service
      const heartbeat = new HeartbeatService(config.agents.workspace, bus);

      // Handle shutdown
      const shutdown = async () => {
        console.log("\nShutting down...");
        agent.stop();
        await channelManager.stopAll();
        await cronService.shutdown();
        heartbeat.stop();
        process.exit(0);
      };

      process.on("SIGINT", shutdown);
      process.on("SIGTERM", shutdown);

      // Start everything
      console.log(chalk.cyan("Starting Miniclaw Gateway..."));
      console.log(chalk.dim(`Model: ${config.agents.defaults.model}`));
      console.log(chalk.dim(`Workspace: ${config.agents.workspace}`));

      await channelManager.startAll();
      heartbeat.start();

      console.log(chalk.green("\nGateway running!"));
      console.log(chalk.dim("Channels:"), channelManager.listChannels().join(", ") || "none");
      console.log(chalk.dim("Press Ctrl+C to stop."));

      // Run agent loop
      await agent.run();
    } catch (error) {
      console.error(chalk.red("Error:"), error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

// Status command
program
  .command("status")
  .description("Show current configuration status")
  .action(async () => {
    try {
      const config = await loadConfig();

      console.log(chalk.cyan.bold("Miniclaw Configuration\n"));

      console.log(chalk.bold("Agent:"));
      console.log(`  Workspace: ${config.agents.workspace}`);
      console.log(`  Model: ${config.agents.defaults.model}`);
      console.log(`  Max Tokens: ${config.agents.defaults.maxTokens}`);
      console.log(`  Temperature: ${config.agents.defaults.temperature}`);

      console.log(chalk.bold("\nChannels:"));
      if (config.channels.telegram?.enabled) {
        console.log(`  Telegram: enabled`);
      }
      if (config.channels.whatsapp?.enabled) {
        console.log(`  WhatsApp: enabled`);
      }
      if (config.channels.feishu?.enabled) {
        console.log(`  Feishu: enabled`);
      }
      if (!config.channels.telegram?.enabled && !config.channels.whatsapp?.enabled && !config.channels.feishu?.enabled) {
        console.log(chalk.dim("  No channels configured"));
      }

      console.log(chalk.bold("\nProviders:"));
      const providers = ["anthropic", "openai", "openrouter", "gemini", "deepseek", "groq", "zhipu"];
      for (const p of providers) {
        const key = getApiKey(config, p);
        console.log(`  ${p}: ${key ? chalk.green("API key set") : chalk.dim("not configured")}`);
      }
    } catch (error) {
      console.error(chalk.red("Error:"), error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

// Cron commands
const cronCmd = program.command("cron").description("Manage cron jobs");

cronCmd
  .command("list")
  .description("List all cron jobs")
  .action(async () => {
    const cronService = new CronService(async () => {});
    await cronService.init();

    const jobs = cronService.listJobs();
    if (jobs.length === 0) {
      console.log("No cron jobs configured.");
      return;
    }

    console.log(chalk.cyan.bold("Cron Jobs\n"));
    for (const job of jobs) {
      const status = job.enabled ? chalk.green("enabled") : chalk.dim("disabled");
      console.log(`${chalk.bold(job.id)}: ${job.name} [${status}]`);
      console.log(`  Runs: ${job.state.runCount} times`);
      console.log(`  Last: ${job.state.lastRun || "never"}`);
      console.log();
    }
  });

cronCmd
  .command("add <name> <schedule> <message>")
  .description("Add a new cron job")
  .action(async (name, schedule, message) => {
    const cronService = new CronService(async () => {});
    await cronService.init();

    const job = await cronService.addJob({
      name,
      schedule: { kind: "cron", expr: schedule },
      payload: { kind: "agent_turn", message, deliver: false },
    });

    console.log(chalk.green(`Created job ${job.id}: ${name}`));
  });

cronCmd
  .command("remove <id>")
  .description("Remove a cron job")
  .action(async (id) => {
    const cronService = new CronService(async () => {});
    await cronService.init();

    const removed = await cronService.removeJob(id);
    if (removed) {
      console.log(chalk.green(`Removed job ${id}`));
    } else {
      console.log(chalk.red(`Job ${id} not found`));
    }
  });

cronCmd
  .command("run <id>")
  .description("Run a cron job immediately")
  .action(async (id) => {
    const cronService = new CronService(async () => {});
    await cronService.init();

    const result = await cronService.runJob(id);
    if (result !== undefined) {
      console.log(result);
    }
  });

// Helper function to register tools
function registerTools(registry: ToolRegistry, config: Config, bus: MessageBus): void {
  const workspace = config.agents.workspace;

  // File tools
  registry.register(new ReadFileTool(workspace));
  registry.register(new WriteFileTool(workspace));
  registry.register(new EditFileTool(workspace));
  registry.register(new ListDirTool(workspace));
  registry.register(new DeleteFileTool(workspace));

  // Shell tool
  registry.register(new ExecTool({
    workspace,
    timeout: config.tools.exec.timeout,
    denyPatterns: config.tools.exec.denyPatterns,
  }));

  // Web tools
  if (config.tools.web.search.apiKey) {
    registry.register(new WebSearchTool({
      searchApiKey: config.tools.web.search.apiKey,
      searchProvider: config.tools.web.search.provider,
    }));
  }
  registry.register(new WebFetchTool());

  // Message tool
  registry.register(new MessageTool({
    sendMessage: async (msg) => {
      await bus.publishOutbound(msg);
    },
  }));

  // Spawn tool
  registry.register(new SpawnTool({ maxConcurrent: 5 }));
}

// Need to import join for onboard command
import { join } from "path";

program.parse();