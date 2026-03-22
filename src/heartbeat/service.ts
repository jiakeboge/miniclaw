import { join, resolve } from "path";
import { homedir } from "os";
import { readFile } from "fs/promises";
import { InboundMessage, createInboundMessage } from "../bus/events.js";
import { MessageBus } from "../bus/queue.js";

export class HeartbeatService {
  private workspace: string;
  private bus: MessageBus;
  private intervalMs: number;
  private timer?: ReturnType<typeof setInterval>;

  constructor(workspace: string, bus: MessageBus, intervalMs = 30 * 60 * 1000) {
    this.workspace = workspace.startsWith("~")
      ? resolve(homedir(), workspace.slice(1))
      : workspace;
    this.bus = bus;
    this.intervalMs = intervalMs;
  }

  async start(): Promise<void> {
    console.log(`Heartbeat service started (interval: ${this.intervalMs / 1000}s)`);

    // Initial heartbeat after a short delay
    setTimeout(() => this.beat(), 5000);

    // Set up periodic heartbeats
    this.timer = setInterval(() => this.beat(), this.intervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  private async beat(): Promise<void> {
    console.log("Heartbeat triggered");

    // Read HEARTBEAT.md if it exists
    let content = "Check if there's anything that needs attention. If not, respond with 'HEARTBEAT_OK'.";

    try {
      const heartbeatPath = join(this.workspace, "HEARTBEAT.md");
      const customContent = await readFile(heartbeatPath, "utf-8");
      if (customContent.trim()) {
        content = customContent;
      }
    } catch {
      // File doesn't exist, use default
    }

    // Create system message
    const msg: InboundMessage = createInboundMessage(
      "system",
      "heartbeat",
      "heartbeat",
      content,
      {
        metadata: { type: "heartbeat" },
      }
    );

    await this.bus.publishInbound(msg);
  }
}