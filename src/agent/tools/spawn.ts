import { Tool, ToolParameter } from "./base.js";

interface SubagentConfig {
  maxConcurrent: number;
}

interface SubagentInfo {
  id: string;
  name: string;
  status: "running" | "completed" | "failed";
  result?: string;
  error?: string;
}

export class SpawnTool extends Tool {
  private config: SubagentConfig;
  private subagents: Map<string, SubagentInfo> = new Map();
  private onSpawn?: (id: string, name: string, prompt: string) => Promise<string>;

  constructor(config: SubagentConfig, onSpawn?: (id: string, name: string, prompt: string) => Promise<string>) {
    super();
    this.config = config;
    this.onSpawn = onSpawn;
  }

  get name(): string {
    return "spawn";
  }

  get description(): string {
    return "Spawn a background subagent to work on a task independently";
  }

  get parameters(): Record<string, ToolParameter> {
    return {
      name: {
        type: "string",
        description: "A short name for the subagent task",
        required: true,
      },
      prompt: {
        type: "string",
        description: "The task prompt for the subagent",
        required: true,
      },
    };
  }

  async execute(params: Record<string, unknown>): Promise<string> {
    const name = params.name as string;
    const prompt = params.prompt as string;

    if (this.subagents.size >= this.config.maxConcurrent) {
      return `Error: Maximum concurrent subagents (${this.config.maxConcurrent}) reached`;
    }

    const id = `subagent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const info: SubagentInfo = {
      id,
      name,
      status: "running",
    };
    this.subagents.set(id, info);

    // If we have a spawn handler, call it
    if (this.onSpawn) {
      try {
        const result = await this.onSpawn(id, name, prompt);
        info.status = "completed";
        info.result = result;
        return `Subagent "${name}" started with ID: ${id}\n\n${result}`;
      } catch (error) {
        info.status = "failed";
        info.error = error instanceof Error ? error.message : String(error);
        return `Subagent "${name}" failed: ${info.error}`;
      }
    }

    // Otherwise just return the ID
    return `Subagent "${name}" spawned with ID: ${id}`;
  }

  getStatus(id: string): SubagentInfo | undefined {
    return this.subagents.get(id);
  }

  listSubagents(): SubagentInfo[] {
    return Array.from(this.subagents.values());
  }

  clearCompleted(): void {
    for (const [id, info] of this.subagents.entries()) {
      if (info.status !== "running") {
        this.subagents.delete(id);
      }
    }
  }
}