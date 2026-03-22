export interface InboundMessage {
  channel: string;
  senderId: string;
  chatId: string;
  content: string;
  timestamp: Date;
  media: string[];
  metadata: Record<string, unknown>;
}

export interface OutboundMessage {
  channel: string;
  chatId: string;
  content: string;
  replyTo?: string;
  media: string[];
  metadata: Record<string, unknown>;
}

export function createInboundMessage(
  channel: string,
  senderId: string,
  chatId: string,
  content: string,
  options: Partial<InboundMessage> = {}
): InboundMessage {
  return {
    channel,
    senderId,
    chatId,
    content,
    timestamp: new Date(),
    media: [],
    metadata: {},
    ...options,
  };
}

export function createOutboundMessage(
  channel: string,
  chatId: string,
  content: string,
  options: Partial<OutboundMessage> = {}
): OutboundMessage {
  return {
    channel,
    chatId,
    content,
    media: [],
    metadata: {},
    ...options,
  };
}

export function getSessionKey(msg: InboundMessage): string {
  return `${msg.channel}:${msg.chatId}`;
}