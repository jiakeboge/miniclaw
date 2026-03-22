export interface ChatMessage {
  role: string;
  content: string | null;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: {
      name: string;
      arguments: string;
    };
  }>;
  tool_call_id?: string;
}

export interface ToolCallRequest {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface LLMResponse {
  content: string | null;
  toolCalls: ToolCallRequest[];
  finishReason: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface LLMProviderConfig {
  model: string;
  maxTokens?: number;
  temperature?: number;
  apiKey?: string;
  baseUrl?: string;
}

export abstract class LLMProvider {
  protected config: LLMProviderConfig;

  constructor(config: LLMProviderConfig) {
    this.config = config;
  }

  abstract chat(
    messages: ChatMessage[],
    tools?: Array<Record<string, unknown>>
  ): Promise<LLMResponse>;

  abstract getDefaultModel(): string;

  getModel(): string {
    return this.config.model || this.getDefaultModel();
  }

  getMaxTokens(): number {
    return this.config.maxTokens || 4096;
  }

  getTemperature(): number {
    return this.config.temperature ?? 0.7;
  }
}