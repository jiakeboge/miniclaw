import { Tool, ToolParameter } from "./base.js";
import { readFile, writeFile, mkdir, readdir, stat, unlink } from "fs/promises";
import { join, resolve } from "path";
import { homedir } from "os";

function expandPath(path: string): string {
  if (path.startsWith("~")) {
    return join(homedir(), path.slice(1));
  }
  return path;
}

function isWithinWorkspace(path: string, workspace: string): boolean {
  const resolved = resolve(path);
  const resolvedWorkspace = resolve(workspace);
  return resolved.startsWith(resolvedWorkspace);
}

export class ReadFileTool extends Tool {
  private workspace: string;

  constructor(workspace: string) {
    super();
    this.workspace = expandPath(workspace);
  }

  get name(): string {
    return "read_file";
  }

  get description(): string {
    return "Read the contents of a file from the filesystem";
  }

  get parameters(): Record<string, ToolParameter> {
    return {
      path: {
        type: "string",
        description: "The path to the file to read",
        required: true,
      },
      offset: {
        type: "integer",
        description: "Line number to start reading from (1-indexed)",
        required: false,
      },
      limit: {
        type: "integer",
        description: "Maximum number of lines to read",
        required: false,
      },
    };
  }

  async execute(params: Record<string, unknown>): Promise<string> {
    const path = expandPath(params.path as string);

    if (!isWithinWorkspace(path, this.workspace)) {
      return `Error: Path must be within workspace (${this.workspace})`;
    }

    try {
      const content = await readFile(path, "utf-8");
      const lines = content.split("\n");

      const offset = (params.offset as number) || 1;
      const limit = (params.limit as number) || lines.length;

      const start = Math.max(0, offset - 1);
      const end = Math.min(lines.length, start + limit);

      const selectedLines = lines.slice(start, end);
      return selectedLines.map((line, i) => `${start + i + 1}\t${line}`).join("\n");
    } catch (error) {
      return `Error reading file: ${error instanceof Error ? error.message : String(error)}`;
    }
  }
}

export class WriteFileTool extends Tool {
  private workspace: string;

  constructor(workspace: string) {
    super();
    this.workspace = expandPath(workspace);
  }

  get name(): string {
    return "write_file";
  }

  get description(): string {
    return "Write content to a file, creating it if it doesn't exist";
  }

  get parameters(): Record<string, ToolParameter> {
    return {
      path: {
        type: "string",
        description: "The path to the file to write",
        required: true,
      },
      content: {
        type: "string",
        description: "The content to write to the file",
        required: true,
      },
    };
  }

  async execute(params: Record<string, unknown>): Promise<string> {
    const path = expandPath(params.path as string);
    const content = params.content as string;

    if (!isWithinWorkspace(path, this.workspace)) {
      return `Error: Path must be within workspace (${this.workspace})`;
    }

    try {
      const dir = join(path, "..");
      await mkdir(dir, { recursive: true });
      await writeFile(path, content, "utf-8");
      return `Successfully wrote ${content.length} characters to ${path}`;
    } catch (error) {
      return `Error writing file: ${error instanceof Error ? error.message : String(error)}`;
    }
  }
}

export class EditFileTool extends Tool {
  private workspace: string;

  constructor(workspace: string) {
    super();
    this.workspace = expandPath(workspace);
  }

  get name(): string {
    return "edit_file";
  }

  get description(): string {
    return "Edit a file by replacing specific text";
  }

  get parameters(): Record<string, ToolParameter> {
    return {
      path: {
        type: "string",
        description: "The path to the file to edit",
        required: true,
      },
      oldText: {
        type: "string",
        description: "The exact text to replace",
        required: true,
      },
      newText: {
        type: "string",
        description: "The new text to insert",
        required: true,
      },
    };
  }

  async execute(params: Record<string, unknown>): Promise<string> {
    const path = expandPath(params.path as string);
    const oldText = params.oldText as string;
    const newText = params.newText as string;

    if (!isWithinWorkspace(path, this.workspace)) {
      return `Error: Path must be within workspace (${this.workspace})`;
    }

    try {
      let content = await readFile(path, "utf-8");

      if (!content.includes(oldText)) {
        return `Error: Text not found in file: "${oldText.slice(0, 50)}..."`;
      }

      // Check for multiple occurrences
      const occurrences = content.split(oldText).length - 1;
      if (occurrences > 1) {
        return `Error: Found ${occurrences} occurrences of the text. Please provide more context to make it unique.`;
      }

      content = content.replace(oldText, newText);
      await writeFile(path, content, "utf-8");

      return `Successfully replaced text in ${path}`;
    } catch (error) {
      return `Error editing file: ${error instanceof Error ? error.message : String(error)}`;
    }
  }
}

export class ListDirTool extends Tool {
  private workspace: string;

  constructor(workspace: string) {
    super();
    this.workspace = expandPath(workspace);
  }

  get name(): string {
    return "list_dir";
  }

  get description(): string {
    return "List files and directories in a given path";
  }

  get parameters(): Record<string, ToolParameter> {
    return {
      path: {
        type: "string",
        description: "The path to list (defaults to workspace root)",
        required: false,
      },
    };
  }

  async execute(params: Record<string, unknown>): Promise<string> {
    let path = params.path ? expandPath(params.path as string) : this.workspace;

    if (!isWithinWorkspace(path, this.workspace)) {
      return `Error: Path must be within workspace (${this.workspace})`;
    }

    try {
      const entries = await readdir(path);
      const results: string[] = [];

      for (const entry of entries) {
        const fullPath = join(path, entry);
        const stats = await stat(fullPath);
        const type = stats.isDirectory() ? "DIR" : "FILE";
        const size = stats.isFile() ? ` (${stats.size} bytes)` : "";
        results.push(`[${type}] ${entry}${size}`);
      }

      return results.join("\n") || "(empty directory)";
    } catch (error) {
      return `Error listing directory: ${error instanceof Error ? error.message : String(error)}`;
    }
  }
}

export class DeleteFileTool extends Tool {
  private workspace: string;

  constructor(workspace: string) {
    super();
    this.workspace = expandPath(workspace);
  }

  get name(): string {
    return "delete_file";
  }

  get description(): string {
    return "Delete a file from the filesystem";
  }

  get parameters(): Record<string, ToolParameter> {
    return {
      path: {
        type: "string",
        description: "The path to the file to delete",
        required: true,
      },
    };
  }

  async execute(params: Record<string, unknown>): Promise<string> {
    const path = expandPath(params.path as string);

    if (!isWithinWorkspace(path, this.workspace)) {
      return `Error: Path must be within workspace (${this.workspace})`;
    }

    try {
      await unlink(path);
      return `Successfully deleted ${path}`;
    } catch (error) {
      return `Error deleting file: ${error instanceof Error ? error.message : String(error)}`;
    }
  }
}