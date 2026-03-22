import { BaseChannel } from "./base.js";
import { MessageBus } from "../bus/queue.js";
import { OutboundMessage } from "../bus/events.js";
import { Config } from "../config/schema.js";
import { TelegramChannel } from "./telegram.js";

export class ChannelManager {
  private config: Config;
  private bus: MessageBus;
  private channels: Map<string, BaseChannel> = new Map();
  private running = false;

  constructor(config: Config, bus: MessageBus) {
    this.config = config;
    this.bus = bus;
  }

  async init(): Promise<void> {
    // Initialize Telegram if configured
    if (this.config.channels.telegram?.enabled && this.config.channels.telegram.token) {
      const telegram = new TelegramChannel(this.config.channels.telegram.token, this.bus);
      if (this.config.channels.telegram.allowedUsers) {
        telegram.setAllowedUsers(this.config.channels.telegram.allowedUsers);
      }
      this.channels.set("telegram", telegram);
    }

    // TODO: Add WhatsApp and Feishu channels
  }

  async startAll(): Promise<void> {
    this.running = true;

    // Start dispatch loop
    this.dispatchLoop();

    // Start all channels
    for (const [name, channel] of this.channels) {
      try {
        await channel.start();
        console.log(`Channel ${name} started`);
      } catch (error) {
        console.error(`Failed to start channel ${name}:`, error);
      }
    }

    // Subscribe channels to outbound messages
    for (const [name, channel] of this.channels) {
      this.bus.subscribeOutbound(name, async (msg: OutboundMessage) => {
        await channel.send(msg);
      });
    }
  }

  async stopAll(): Promise<void> {
    this.running = false;

    for (const [name, channel] of this.channels) {
      try {
        await channel.stop();
        console.log(`Channel ${name} stopped`);
      } catch (error) {
        console.error(`Failed to stop channel ${name}:`, error);
      }
    }
  }

  getChannel(name: string): BaseChannel | undefined {
    return this.channels.get(name);
  }

  listChannels(): string[] {
    return Array.from(this.channels.keys());
  }

  private async dispatchLoop(): Promise<void> {
    while (this.running) {
      try {
        const msg = await this.bus.consumeOutbound();
        const channel = this.channels.get(msg.channel);
        if (channel) {
          await channel.send(msg);
        }
      } catch (error) {
        console.error("Dispatch error:", error);
      }
    }
  }
}