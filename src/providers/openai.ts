import OpenAI from "openai";
import { LLMProvider, LLMResponse, LLMProviderConfig, ToolCallRequest, ChatMessage } from "./base.js";

interface OpenAIProviderConfig extends LLMProviderConfig {
  provider?: string;
}

export class OpenAIProvider extends LLMProvider {
  private client: OpenAI;
  private provider: string;

  constructor(config: OpenAIProviderConfig) {
    super(config);
    this.provider = config.provider || "openai";

    const baseURL = this.getBaseUrl();
    const apiKey = config.apiKey || this.getApiKey();

    this.client = new OpenAI({
      apiKey,
      baseURL,
    });
  }

  private getBaseUrl(): string | undefined {
    switch (this.provider) {
      case "openrouter":
        return "https://openrouter.ai/api/v1";
      case "anthropic":
        return undefined; // Use OpenAI SDK with custom handling
      case "deepseek":
        return "https://api.deepseek.com/v1";
      case "groq":
        return "https://api.groq.com/openai/v1";
      case "zhipu":
        return "https://open.bigmodel.cn/api/paas/v4";
      default:
        return this.config.baseUrl;
    }
  }

  private getApiKey(): string {
    const envMap: Record<string, string> = {
      openai: "OPENAI_API_KEY",
      openrouter: "OPENROUTER_API_KEY",
      anthropic: "ANTHROPIC_API_KEY",
      deepseek: "DEEPSEEK_API_KEY",
      groq: "GROQ_API_KEY",
      zhipu: "ZHIPU_API_KEY",
      gemini: "GEMINI_API_KEY",
    };

    const envKey = envMap[this.provider] || "OPENAI_API_KEY";
    return process.env[envKey] || "";
  }

  async chat(
    messages: ChatMessage[],
    tools?: Array<Record<string, unknown>>
  ): Promise<LLMResponse> {
    const model = this.getModel();

    // Build request - pass through all message properties
    const request: OpenAI.Chat.ChatCompletionCreateParams = {
      model,
      messages: messages as unknown as OpenAI.Chat.ChatCompletionMessageParam[],
      max_tokens: this.getMaxTokens(),
      temperature: this.getTemperature(),
    };

    // Add tools if provided
    if (tools && tools.length > 0) {
      request.tools = tools as unknown as OpenAI.Chat.ChatCompletionTool[];
      request.tool_choice = "auto";
    }

    // Add provider-specific headers
    const headers: Record<string, string> = {};
    if (this.provider === "openrouter") {
      headers["HTTP-Referer"] = "https://github.com/miniclaw";
      headers["X-Title"] = "Miniclaw";
    }

    try {
      const response = await this.client.chat.completions.create(request, {
        headers,
      });

      const choice = response.choices[0];

      // Extract tool calls
      const toolCalls: ToolCallRequest[] = [];
      if (choice.message.tool_calls) {
        for (const tc of choice.message.tool_calls) {
          toolCalls.push({
            id: tc.id,
            name: tc.function.name,
            arguments: JSON.parse(tc.function.arguments),
          });
        }
      }

      return {
        content: choice.message.content || null,
        toolCalls,
        finishReason: choice.finish_reason,
        usage: response.usage
          ? {
              promptTokens: response.usage.prompt_tokens,
              completionTokens: response.usage.completion_tokens,
              totalTokens: response.usage.total_tokens,
            }
          : undefined,
      };
    } catch (error) {
      if (error instanceof OpenAI.APIError) {
        throw new Error(`LLM API error: ${error.message}`);
      }
      throw error;
    }
  }

  getDefaultModel(): string {
    switch (this.provider) {
      case "openrouter":
        return "anthropic/claude-3.5-sonnet";
      case "anthropic":
        return "claude-3-5-sonnet-20241022";
      case "openai":
        return "gpt-4o";
      case "deepseek":
        return "deepseek-chat";
      case "groq":
        return "llama-3.3-70b-versatile";
      case "zhipu":
        return "glm-4";
      default:
        return "gpt-4o";
    }
  }

  // Static factory method for creating provider from model string
  static fromModel(model: string, config?: Partial<OpenAIProviderConfig>): OpenAIProvider {
    const parts = model.split("/");
    let provider = "openai";
    let actualModel = model;

    if (parts.length === 2) {
      provider = parts[0];
      actualModel = parts[1];
    }

    return new OpenAIProvider({
      ...config,
      provider,
      model: actualModel,
    });
  }
}