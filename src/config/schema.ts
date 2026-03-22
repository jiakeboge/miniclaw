import { z } from "zod";

// Provider configuration
export const ProviderConfigSchema = z.object({
  apiKey: z.string().optional(),
  baseUrl: z.string().optional(),
});

export type ProviderConfig = z.infer<typeof ProviderConfigSchema>;

// Providers configuration
export const ProvidersConfigSchema = z.object({
  anthropic: ProviderConfigSchema.optional(),
  openai: ProviderConfigSchema.optional(),
  openrouter: ProviderConfigSchema.optional(),
  gemini: ProviderConfigSchema.optional(),
  deepseek: ProviderConfigSchema.optional(),
  groq: ProviderConfigSchema.optional(),
  zhipu: ProviderConfigSchema.optional(),
  vllm: ProviderConfigSchema.optional(),
});

export type ProvidersConfig = z.infer<typeof ProvidersConfigSchema>;

// Agent defaults
export const AgentDefaultsSchema = z.object({
  model: z.string().default("openrouter/anthropic/claude-3.5-sonnet"),
  maxTokens: z.number().default(4096),
  temperature: z.number().default(0.7),
  systemPrompt: z.string().optional(),
});

export type AgentDefaults = z.infer<typeof AgentDefaultsSchema>;

// Agent configuration
export const AgentConfigSchema = z.object({
  workspace: z.string().default("~/miniclaw-workspace"),
  defaults: AgentDefaultsSchema.default({}),
  maxIterations: z.number().default(10),
});

export type AgentConfig = z.infer<typeof AgentConfigSchema>;

// Telegram channel config
export const TelegramConfigSchema = z.object({
  enabled: z.boolean().default(false),
  token: z.string().optional(),
  allowedUsers: z.array(z.string()).optional(),
});

export type TelegramConfig = z.infer<typeof TelegramConfigSchema>;

// WhatsApp channel config
export const WhatsAppConfigSchema = z.object({
  enabled: z.boolean().default(false),
  bridgeUrl: z.string().default("ws://localhost:8080"),
  allowedUsers: z.array(z.string()).optional(),
});

export type WhatsAppConfig = z.infer<typeof WhatsAppConfigSchema>;

// Feishu channel config
export const FeishuConfigSchema = z.object({
  enabled: z.boolean().default(false),
  appId: z.string().optional(),
  appSecret: z.string().optional(),
  allowedUsers: z.array(z.string()).optional(),
});

export type FeishuConfig = z.infer<typeof FeishuConfigSchema>;

// Channels configuration
export const ChannelsConfigSchema = z.object({
  telegram: TelegramConfigSchema.optional(),
  whatsapp: WhatsAppConfigSchema.optional(),
  feishu: FeishuConfigSchema.optional(),
});

export type ChannelsConfig = z.infer<typeof ChannelsConfigSchema>;

// Tools configuration
export const ToolsConfigSchema = z.object({
  web: z.object({
    search: z.object({
      apiKey: z.string().optional(),
      provider: z.enum(["brave", "google"]).default("brave"),
    }).default({}),
  }).default({}),
  exec: z.object({
    timeout: z.number().default(30000),
    denyPatterns: z.array(z.string()).default([
      "rm -rf /",
      "sudo rm",
      "mkfs",
      "dd if=",
      "> /dev/sd",
      "chmod 777",
    ]),
  }).default({}),
});

export type ToolsConfig = z.infer<typeof ToolsConfigSchema>;

// Gateway configuration
export const GatewayConfigSchema = z.object({
  host: z.string().default("localhost"),
  port: z.number().default(3000),
});

export type GatewayConfig = z.infer<typeof GatewayConfigSchema>;

// Root configuration
export const ConfigSchema = z.object({
  agents: AgentConfigSchema.default({}),
  channels: ChannelsConfigSchema.default({}),
  providers: ProvidersConfigSchema.default({}),
  gateway: GatewayConfigSchema.default({}),
  tools: ToolsConfigSchema.default({}),
});

export type Config = z.infer<typeof ConfigSchema>;

// Default configuration
export const defaultConfig: Config = {
  agents: {
    workspace: "~/miniclaw-workspace",
    defaults: {
      model: "openrouter/anthropic/claude-3.5-sonnet",
      maxTokens: 4096,
      temperature: 0.7,
    },
    maxIterations: 10,
  },
  channels: {},
  providers: {},
  gateway: {
    host: "localhost",
    port: 3000,
  },
  tools: {
    web: {
      search: {
        provider: "brave",
      },
    },
    exec: {
      timeout: 30000,
      denyPatterns: [
        "rm -rf /",
        "sudo rm",
        "mkfs",
        "dd if=",
        "> /dev/sd",
        "chmod 777",
      ],
    },
  },
};