import { InboundMessage, OutboundMessage, createInboundMessage } from "../bus/events.js";

export abstract class BaseChannel {
  abstract get name(): string;

  abstract start(): Promise<void>;
  abstract stop(): Promise<void>;
  abstract send(msg: OutboundMessage): Promise<void>;

  protected allowedUsers: string[] = [];

  setAllowedUsers(users: string[]): void {
    this.allowedUsers = users;
  }

  isAllowed(senderId: string): boolean {
    if (this.allowedUsers.length === 0) {
      return true;
    }
    return this.allowedUsers.includes(senderId);
  }

  protected async handleIncoming(
    senderId: string,
    chatId: string,
    content: string,
    options: {
      media?: string[];
      metadata?: Record<string, unknown>;
    } = {}
  ): Promise<InboundMessage> {
    return createInboundMessage(this.name, senderId, chatId, content, {
      media: options.media || [],
      metadata: options.metadata || {},
    });
  }
}