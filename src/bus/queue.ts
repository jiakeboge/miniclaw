import { InboundMessage, OutboundMessage } from "./events.js";

type OutboundCallback = (msg: OutboundMessage) => Promise<void> | void;

export class MessageBus {
  private inboundQueue: InboundMessage[] = [];
  private outboundQueue: OutboundMessage[] = [];
  private inboundResolvers: Array<(msg: InboundMessage) => void> = [];
  private outboundResolvers: Array<(msg: OutboundMessage) => void> = [];
  private outboundSubscribers: Map<string, OutboundCallback[]> = new Map();
  private running = false;

  async publishInbound(msg: InboundMessage): Promise<void> {
    if (this.inboundResolvers.length > 0) {
      const resolver = this.inboundResolvers.shift()!;
      resolver(msg);
    } else {
      this.inboundQueue.push(msg);
    }
  }

  async consumeInbound(): Promise<InboundMessage> {
    if (this.inboundQueue.length > 0) {
      return this.inboundQueue.shift()!;
    }
    return new Promise((resolve) => {
      this.inboundResolvers.push(resolve);
    });
  }

  async publishOutbound(msg: OutboundMessage): Promise<void> {
    if (this.outboundResolvers.length > 0) {
      const resolver = this.outboundResolvers.shift()!;
      resolver(msg);
    } else {
      this.outboundQueue.push(msg);
    }
  }

  async consumeOutbound(): Promise<OutboundMessage> {
    if (this.outboundQueue.length > 0) {
      return this.outboundQueue.shift()!;
    }
    return new Promise((resolve) => {
      this.outboundResolvers.push(resolve);
    });
  }

  subscribeOutbound(channel: string, callback: OutboundCallback): void {
    if (!this.outboundSubscribers.has(channel)) {
      this.outboundSubscribers.set(channel, []);
    }
    this.outboundSubscribers.get(channel)!.push(callback);
  }

  unsubscribeOutbound(channel: string, callback: OutboundCallback): void {
    const callbacks = this.outboundSubscribers.get(channel);
    if (callbacks) {
      const index = callbacks.indexOf(callback);
      if (index !== -1) {
        callbacks.splice(index, 1);
      }
    }
  }

  async startDispatch(): Promise<void> {
    this.running = true;
    while (this.running) {
      const msg = await this.consumeOutbound();
      await this.dispatchToChannel(msg);
    }
  }

  stopDispatch(): void {
    this.running = false;
    // Resolve any pending consumers with undefined
    this.inboundResolvers.forEach((_resolve) => {
      // Push a dummy message to unblock
    });
    this.outboundResolvers.forEach((_resolve) => {
      // Push a dummy message to unblock
    });
    this.inboundResolvers = [];
    this.outboundResolvers = [];
  }

  private async dispatchToChannel(msg: OutboundMessage): Promise<void> {
    const callbacks = this.outboundSubscribers.get(msg.channel) || [];
    for (const callback of callbacks) {
      try {
        await callback(msg);
      } catch (error) {
        console.error(`Error dispatching to channel ${msg.channel}:`, error);
      }
    }
  }

  getQueueSizes(): { inbound: number; outbound: number } {
    return {
      inbound: this.inboundQueue.length,
      outbound: this.outboundQueue.length,
    };
  }
}