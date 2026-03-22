import { join, resolve } from "path";
import { homedir } from "os";
import { readFile, readdir, stat } from "fs/promises";
import { MemoryStore } from "./memory.js";
import { ChatMessage } from "../providers/base.js";

export interface SkillMetadata {
  name: string;
  description: string;
  always?: boolean;
  requires?: {
    bins?: string[];
    env?: string[];
  };
  emoji?: string;
}

export class SkillsLoader {
  private skillsDir: string;

  constructor(workspace: string) {
    const expanded = workspace.startsWith("~")
      ? resolve(homedir(), workspace.slice(1))
      : workspace;
    this.skillsDir = join(expanded, "skills");
  }

  async listSkills(filterUnavailable = true): Promise<Array<SkillMetadata & { available: boolean }>> {
    const skills: Array<SkillMetadata & { available: boolean }> = [];

    try {
      const entries = await readdir(this.skillsDir);
      for (const entry of entries) {
        const skillPath = join(this.skillsDir, entry);
        const stats = await stat(skillPath);

        if (stats.isDirectory()) {
          const metadata = await this.getSkillMetadata(entry);
          if (metadata) {
            const available = this.checkAvailability(metadata);
            if (!filterUnavailable || available) {
              skills.push({ ...metadata, available });
            }
          }
        }
      }
    } catch {
      // Skills directory doesn't exist
    }

    return skills;
  }

  async loadSkill(name: string): Promise<string | null> {
    const skillPath = join(this.skillsDir, name, "SKILL.md");
    try {
      const content = await readFile(skillPath, "utf-8");
      // Remove frontmatter
      return content.replace(/^---[\s\S]*?---\n/, "");
    } catch {
      return null;
    }
  }

  async loadSkillsForContext(skillNames: string[]): Promise<string> {
    const parts: string[] = [];

    for (const name of skillNames) {
      const content = await this.loadSkill(name);
      if (content) {
        parts.push(`<skill name="${name}">\n${content}\n</skill>`);
      }
    }

    return parts.join("\n\n");
  }

  buildSkillsSummary(skills: SkillMetadata[]): string {
    if (skills.length === 0) {
      return "";
    }

    const lines = skills.map((s) => {
      const emoji = s.emoji ? `${s.emoji} ` : "";
      return `<skill name="${s.name}">${emoji}${s.description}</skill>`;
    });

    return `<skills>\n${lines.join("\n")}\n</skills>`;
  }

  async getAlwaysSkills(): Promise<string[]> {
    const skills = await this.listSkills(false);
    return skills.filter((s) => s.always && s.available).map((s) => s.name);
  }

  async getSkillMetadata(name: string): Promise<SkillMetadata | null> {
    const skillPath = join(this.skillsDir, name, "SKILL.md");
    try {
      const content = await readFile(skillPath, "utf-8");
      return this.parseFrontmatter(content);
    } catch {
      return null;
    }
  }

  private parseFrontmatter(content: string): SkillMetadata | null {
    const match = content.match(/^---\n([\s\S]*?)\n---/);
    if (!match) return null;

    const frontmatter = match[1];
    const metadata: SkillMetadata = {
      name: "",
      description: "",
    };

    // Parse YAML-like frontmatter
    const lines = frontmatter.split("\n");
    for (const line of lines) {
      const colonIndex = line.indexOf(":");
      if (colonIndex === -1) continue;

      const key = line.slice(0, colonIndex).trim();
      const value = line.slice(colonIndex + 1).trim();

      if (key === "name") {
        metadata.name = value;
      } else if (key === "description") {
        metadata.description = value;
      } else if (key === "metadata") {
        try {
          const parsed = JSON.parse(value);
          if (parsed.nanobot) {
            metadata.always = parsed.nanobot.always;
            metadata.requires = parsed.nanobot.requires;
            metadata.emoji = parsed.nanobot.emoji;
          }
        } catch {
          // Invalid JSON
        }
      }
    }

    return metadata.name ? metadata : null;
  }

  private checkAvailability(metadata: SkillMetadata): boolean {
    if (!metadata.requires) return true;

    // Check required binaries
    if (metadata.requires.bins) {
      for (const bin of metadata.requires.bins) {
        if (!this.checkBinAvailable(bin)) {
          return false;
        }
      }
    }

    // Check required environment variables
    if (metadata.requires.env) {
      for (const env of metadata.requires.env) {
        if (!process.env[env]) {
          return false;
        }
      }
    }

    return true;
  }

  private checkBinAvailable(_bin: string): boolean {
    // Simple check - in production would use `which` or similar
    return true;
  }
}

export class ContextBuilder {
  private memoryStore: MemoryStore;
  private skillsLoader: SkillsLoader;
  private systemPrompt?: string;

  constructor(
    memoryStore: MemoryStore,
    skillsLoader: SkillsLoader,
    systemPrompt?: string
  ) {
    this.memoryStore = memoryStore;
    this.skillsLoader = skillsLoader;
    this.systemPrompt = systemPrompt;
  }

  async buildSystemPrompt(): Promise<string> {
    const parts: string[] = [];

    // Base system prompt
    parts.push(this.systemPrompt || this.getDefaultSystemPrompt());

    // Add long-term memory
    const longTermMemory = await this.memoryStore.readLongTerm();
    if (longTermMemory) {
      parts.push(`\n## Long-term Memory\n\n${longTermMemory}`);
    }

    // Add today's notes
    const todayMemory = await this.memoryStore.readToday();
    if (todayMemory) {
      parts.push(`\n## Today's Notes\n\n${todayMemory}`);
    }

    // Add always-loaded skills
    const alwaysSkills = await this.skillsLoader.getAlwaysSkills();
    if (alwaysSkills.length > 0) {
      const skillsContent = await this.skillsLoader.loadSkillsForContext(alwaysSkills);
      parts.push(`\n## Skills\n\n${skillsContent}`);
    }

    // Add skills summary
    const skills = await this.skillsLoader.listSkills(true);
    const summary = this.skillsLoader.buildSkillsSummary(skills);
    if (summary) {
      parts.push(`\n## Available Skills\n\n${summary}`);
    }

    return parts.join("\n");
  }

  async buildMessages(
    session: { messages: Array<{ role: string; content: string }> },
    maxHistory = 50
  ): Promise<ChatMessage[]> {
    const messages: ChatMessage[] = [];

    // System message
    messages.push({
      role: "system",
      content: await this.buildSystemPrompt(),
    });

    // History
    const history = session.messages.slice(-maxHistory);
    messages.push(...history);

    return messages;
  }

  private getDefaultSystemPrompt(): string {
    return `You are Miniclaw, a helpful AI assistant with access to tools for file operations, web search, and more.

When using tools:
- Always verify file paths before operations
- Be careful with destructive operations (delete, overwrite)
- Provide clear feedback about what you're doing

You have access to:
- File system tools (read, write, edit, list, delete)
- Shell command execution
- Web search and fetch
- Message sending to channels
- Subagent spawning for parallel tasks

Be helpful, accurate, and safe. If you're unsure about something, ask for clarification.`;
  }
}