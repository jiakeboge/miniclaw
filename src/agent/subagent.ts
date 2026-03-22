import { join, resolve } from "path";
import { homedir } from "os";
import { mkdir, readFile, writeFile } from "fs/promises";
import { ensureDir } from "../utils/helpers.js";

export interface SubagentAnnouncement {
  id: string;
  name: string;
  status: "started" | "completed" | "failed";
  result?: string;
  error?: string;
}

export class SubagentManager {
  private workspace: string;
  private announcementsFile: string;
  private handlers: Map<string, (announcement: SubagentAnnouncement) => void> = new Map();

  constructor(workspace: string) {
    this.workspace = workspace.startsWith("~")
      ? resolve(homedir(), workspace.slice(1))
      : workspace;
    this.announcementsFile = join(this.workspace, ".miniclaw", "subagent_announcements.jsonl");
  }

  async init(): Promise<void> {
    await ensureDir(join(this.workspace, ".miniclaw"));
  }

  async announce(announcement: SubagentAnnouncement): Promise<void> {
    const line = JSON.stringify(announcement) + "\n";
    await writeFile(this.announcementsFile, line, { flag: "a" });

    // Notify handlers
    const handler = this.handlers.get(announcement.id);
    if (handler) {
      handler(announcement);
    }
  }

  async readAnnouncements(): Promise<SubagentAnnouncement[]> {
    try {
      const content = await readFile(this.announcementsFile, "utf-8");
      return content
        .trim()
        .split("\n")
        .filter((line) => line)
        .map((line) => JSON.parse(line));
    } catch {
      return [];
    }
  }

  async clearAnnouncements(): Promise<void> {
    await writeFile(this.announcementsFile, "", "utf-8");
  }

  subscribe(id: string, handler: (announcement: SubagentAnnouncement) => void): void {
    this.handlers.set(id, handler);
  }

  unsubscribe(id: string): void {
    this.handlers.delete(id);
  }
}