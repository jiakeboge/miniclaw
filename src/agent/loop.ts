import { InboundMessage, OutboundMessage, getSessionKey } from "../bus/events.js";
import { MessageBus } from "../bus/queue.js";
import { LLMProvider, LLMResponse, ToolCallRequest } from "../providers/base.js";
import { SessionManager } from "../session/manager.js";
import { MemoryStore } from "./memory.js";
import { ContextBuilder, SkillsLoader } from "./context.js";
import { SubagentManager, SubagentAnnouncement } from "./subagent.js";
import { ToolRegistry } from "./tools/registry.js";
import { Config } from "../config/schema.js";

export interface AgentLoopConfig {
  bus: MessageBus;
  provider: LLMProvider;
  registry: ToolRegistry;
  sessionManager: SessionManager;
  config: Config;
}

export class AgentLoop {
  private bus: MessageBus;
  private provider: LLMProvider;
  private registry: ToolRegistry;
  private sessionManager: SessionManager;
  private config: Config;
  private memoryStore: MemoryStore;
  private contextBuilder: ContextBuilder;
  private subagentManager: SubagentManager;
  private running = false;

  constructor(options: AgentLoopConfig) {
    this.bus = options.bus;
    this.provider = options.provider;
    this.registry = options.registry;
    this.sessionManager = options.sessionManager;
    this.config = options.config;

    const workspace = this.config.agents.workspace;
    this.memoryStore = new MemoryStore(workspace);
    this.contextBuilder = new ContextBuilder(
      this.memoryStore,
      new SkillsLoader(workspace),
      this.config.agents.defaults.systemPrompt
    );
    this.subagentManager = new SubagentManager(workspace);
  }

  async init(): Promise<void> {
    await this.memoryStore.init();
    await this.subagentManager.init();
  }

  async run(): Promise<void> {
    this.running = true;

    while (this.running) {
      try {
        const msg = await this.bus.consumeInbound();
        const response = await this.processMessage(msg);

        if (response) {
          await this.bus.publishOutbound(response);
        }
      } catch (error) {
        console.error("Agent loop error:", error);
      }
    }
  }

  stop(): void {
    this.running = false;
  }

  async processMessage(msg: InboundMessage): Promise<OutboundMessage | null> {
    const sessionKey = getSessionKey(msg);

    // Check for system messages (subagent announcements)
    if (msg.channel === "system") {
      return this.processSystemMessage(msg);
    }

    // Get or create session
    const session = this.sessionManager.getOrCreate(sessionKey);

    // Add user message to session
    this.sessionManager.addMessage(session, "user", msg.content);

    try {
      // Build messages for LLM
      const messages = await this.contextBuilder.buildMessages(session);
      const tools = this.registry.getDefinitions();

      // Agent loop with tool calling
      let response: LLMResponse;
      let iterations = 0;
      const maxIterations = this.config.agents.maxIterations;

      do {
        response = await this.provider.chat(messages, tools);

        // Process tool calls
        if (response.toolCalls.length > 0) {
          // Add assistant message with tool_calls
          messages.push({
            role: "assistant",
            content: null,
            tool_calls: response.toolCalls.map(tc => ({
              id: tc.id,
              type: "function" as const,
              function: {
                name: tc.name,
                arguments: JSON.stringify(tc.arguments),
              },
            })),
          });

          for (const tc of response.toolCalls) {
            const result = await this.executeTool(tc, msg);
            messages.push({
              role: "tool",
              content: result,
              tool_call_id: tc.id,
            });
          }

          iterations++;
        } else if (response.content) {
          // Add assistant message to history only if no tool calls
          messages.push({ role: "assistant", content: response.content });
          this.sessionManager.addMessage(session, "assistant", response.content);
        }
      } while (response.toolCalls.length > 0 && iterations < maxIterations);

      // Save session
      await this.sessionManager.save(session);

      // Return response
      if (response.content) {
        return {
          channel: msg.channel,
          chatId: msg.chatId,
          content: response.content,
          replyTo: msg.metadata.messageId as string | undefined,
          media: [],
          metadata: {},
        };
      }

      return null;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        channel: msg.channel,
        chatId: msg.chatId,
        content: `Error: ${errorMessage}`,
        media: [],
        metadata: {},
      };
    }
  }

  async processDirect(content: string, sessionKey = "cli:default"): Promise<string> {
    const session = this.sessionManager.getOrCreate(sessionKey);
    this.sessionManager.addMessage(session, "user", content);

    try {
      const messages = await this.contextBuilder.buildMessages(session);
      const tools = this.registry.getDefinitions();

      let response: LLMResponse;
      let iterations = 0;
      const maxIterations = this.config.agents.maxIterations;

      do {
        response = await this.provider.chat(messages, tools);

        if (response.toolCalls.length > 0) {
          const dummyMsg: InboundMessage = {
            channel: "cli",
            senderId: "cli",
            chatId: "default",
            content: "",
            timestamp: new Date(),
            media: [],
            metadata: {},
          };

          // Add assistant message with tool_calls
          messages.push({
            role: "assistant",
            content: null,
            tool_calls: response.toolCalls.map(tc => ({
              id: tc.id,
              type: "function" as const,
              function: {
                name: tc.name,
                arguments: JSON.stringify(tc.arguments),
              },
            })),
          });

          for (const tc of response.toolCalls) {
            const result = await this.executeTool(tc, dummyMsg);
            messages.push({
              role: "tool",
              content: result,
              tool_call_id: tc.id,
            });
          }
          iterations++;
        } else if (response.content) {
          messages.push({ role: "assistant", content: response.content });
        }
      } while (response.toolCalls.length > 0 && iterations < maxIterations);

      // Save session
      await this.sessionManager.save(session);

      return response.content || "(no response)";
    } catch (error) {
      return `Error: ${error instanceof Error ? error.message : String(error)}`;
    }
  }

  private async processSystemMessage(msg: InboundMessage): Promise<OutboundMessage | null> {
    // Handle subagent announcements
    if (msg.content.startsWith("SUBAGENT_ANNOUNCE:")) {
      try {
        const data = JSON.parse(msg.content.slice("SUBAGENT_ANNOUNCE:".length));
        const announcement: SubagentAnnouncement = data;
        await this.subagentManager.announce(announcement);

        // Process the announcement as needed
        console.log(`Subagent ${announcement.name} (${announcement.id}): ${announcement.status}`);
      } catch (error) {
        console.error("Failed to parse subagent announcement:", error);
      }
    }

    return null;
  }

  private async executeTool(tc: ToolCallRequest, _msg: InboundMessage): Promise<string> {
    try {
      console.log(`Executing tool: ${tc.name}`);
      const result = await this.registry.execute(tc.name, tc.arguments);
      console.log(`Tool ${tc.name} result: ${result.slice(0, 100)}...`);
      return result;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return `Tool execution error: ${errorMessage}`;
    }
  }
}