import { join } from "path";
import { SESSIONS_DIR, ensureDir, readJsonFile, writeJsonFile, listFiles, deleteFile } from "../utils/helpers.js";

export interface Session {
  key: string;
  messages: Array<{ role: string; content: string; [key: string]: unknown }>;
  createdAt: Date;
  updatedAt: Date;
  metadata: Record<string, unknown>;
}

export class SessionManager {
  private sessions: Map<string, Session> = new Map();

  async init(): Promise<void> {
    await ensureDir(SESSIONS_DIR);
    await this.loadAllSessions();
  }

  private async loadAllSessions(): Promise<void> {
    const files = await listFiles(SESSIONS_DIR);
    for (const file of files) {
      if (file.endsWith(".jsonl")) {
        const key = file.replace(/\.jsonl$/, "").split("/").pop()!;
        const data = await readJsonFile<Session>(file);
        if (data) {
          this.sessions.set(key, {
            ...data,
            createdAt: new Date(data.createdAt),
            updatedAt: new Date(data.updatedAt),
          });
        }
      }
    }
  }

  getOrCreate(key: string): Session {
    let session = this.sessions.get(key);
    if (!session) {
      session = {
        key,
        messages: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        metadata: {},
      };
      this.sessions.set(key, session);
    }
    return session;
  }

  async save(session: Session): Promise<void> {
    session.updatedAt = new Date();
    const filePath = join(SESSIONS_DIR, `${session.key}.jsonl`);
    await writeJsonFile(filePath, session);
  }

  async delete(key: string): Promise<boolean> {
    if (this.sessions.has(key)) {
      this.sessions.delete(key);
      const filePath = join(SESSIONS_DIR, `${key}.jsonl`);
      await deleteFile(filePath);
      return true;
    }
    return false;
  }

  list(): Session[] {
    return Array.from(this.sessions.values());
  }

  addMessage(session: Session, role: string, content: string, extra: Record<string, unknown> = {}): void {
    session.messages.push({
      role,
      content,
      ...extra,
    });
  }

  getHistory(session: Session, maxMessages = 50): Array<{ role: string; content: string }> {
    const messages = session.messages.slice(-maxMessages);
    return messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));
  }

  clearHistory(session: Session): void {
    session.messages = [];
  }
}