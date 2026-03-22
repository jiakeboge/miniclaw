import { join, resolve } from "path";
import { homedir } from "os";
import { readFile, writeFile, access } from "fs/promises";
import { formatDate, ensureDir } from "../utils/helpers.js";

export class MemoryStore {
  private memoryDir: string;

  constructor(workspace: string) {
    const expanded = workspace.startsWith("~")
      ? resolve(homedir(), workspace.slice(1))
      : workspace;
    this.memoryDir = join(expanded, "memory");
  }

  async init(): Promise<void> {
    await ensureDir(this.memoryDir);
  }

  async readToday(): Promise<string> {
    const today = formatDate();
    return this.readDaily(today);
  }

  async appendToday(content: string): Promise<void> {
    const today = formatDate();
    const filePath = join(this.memoryDir, `${today}.md`);

    let existing = "";
    try {
      existing = await readFile(filePath, "utf-8");
    } catch {
      // File doesn't exist
    }

    const timestamp = new Date().toISOString();
    const entry = `\n\n## ${timestamp}\n\n${content}`;
    await writeFile(filePath, existing + entry, "utf-8");
  }

  async readDaily(date: string): Promise<string> {
    const filePath = join(this.memoryDir, `${date}.md`);
    try {
      return await readFile(filePath, "utf-8");
    } catch {
      return "";
    }
  }

  async readLongTerm(): Promise<string> {
    const filePath = join(this.memoryDir, "MEMORY.md");
    try {
      return await readFile(filePath, "utf-8");
    } catch {
      return "";
    }
  }

  async writeLongTerm(content: string): Promise<void> {
    const filePath = join(this.memoryDir, "MEMORY.md");
    await writeFile(filePath, content, "utf-8");
  }

  async getRecentMemories(days = 7): Promise<string> {
    const memories: string[] = [];
    const today = new Date();

    for (let i = 0; i < days; i++) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dateStr = formatDate(date);
      const content = await this.readDaily(dateStr);
      if (content) {
        memories.push(`### ${dateStr}\n\n${content}`);
      }
    }

    return memories.join("\n\n");
  }

  async exists(): Promise<boolean> {
    try {
      await access(this.memoryDir);
      return true;
    } catch {
      return false;
    }
  }
}