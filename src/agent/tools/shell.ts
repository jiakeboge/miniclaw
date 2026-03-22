import { Tool, ToolParameter } from "./base.js";
import { spawn } from "child_process";
import { resolve } from "path";
import { homedir } from "os";

interface ExecConfig {
  timeout: number;
  denyPatterns: string[];
  workspace: string;
}

export class ExecTool extends Tool {
  private config: ExecConfig;

  constructor(config: ExecConfig) {
    super();
    this.config = {
      ...config,
      workspace: config.workspace.startsWith("~")
        ? resolve(homedir(), config.workspace.slice(1))
        : config.workspace,
    };
  }

  get name(): string {
    return "exec";
  }

  get description(): string {
    return "Execute a shell command in the workspace directory";
  }

  get parameters(): Record<string, ToolParameter> {
    return {
      command: {
        type: "string",
        description: "The shell command to execute",
        required: true,
      },
      timeout: {
        type: "integer",
        description: `Timeout in milliseconds (default: ${this.config.timeout})`,
        required: false,
      },
    };
  }

  async execute(params: Record<string, unknown>): Promise<string> {
    const command = params.command as string;
    const timeout = (params.timeout as number) || this.config.timeout;

    // Check deny patterns
    for (const pattern of this.config.denyPatterns) {
      if (command.includes(pattern)) {
        return `Error: Command contains blocked pattern: "${pattern}"`;
      }
    }

    return new Promise((resolve) => {
      const proc = spawn("sh", ["-c", command], {
        cwd: this.config.workspace,
        env: { ...process.env },
      });

      let stdout = "";
      let stderr = "";

      proc.stdout.on("data", (data) => {
        stdout += data.toString();
      });

      proc.stderr.on("data", (data) => {
        stderr += data.toString();
      });

      const timer = setTimeout(() => {
        proc.kill("SIGKILL");
        resolve(`Command timed out after ${timeout}ms`);
      }, timeout);

      proc.on("close", (code) => {
        clearTimeout(timer);
        const output: string[] = [];

        if (stdout) {
          output.push(`STDOUT:\n${stdout}`);
        }
        if (stderr) {
          output.push(`STDERR:\n${stderr}`);
        }
        output.push(`Exit code: ${code}`);

        resolve(output.join("\n\n"));
      });

      proc.on("error", (error) => {
        clearTimeout(timer);
        resolve(`Error executing command: ${error.message}`);
      });
    });
  }
}