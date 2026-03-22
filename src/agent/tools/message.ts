import { Tool, ToolParameter } from "./base.js";
import { OutboundMessage } from "../../bus/events.js";

type MessageSender = (msg: OutboundMessage) => Promise<void>;

export class MessageTool extends Tool {
  private sendMessage: MessageSender;
  private defaultChannel?: string;
  private defaultChatId?: string;

  constructor(options: {
    sendMessage: MessageSender;
    defaultChannel?: string;
    defaultChatId?: string;
  }) {
    super();
    this.sendMessage = options.sendMessage;
    this.defaultChannel = options.defaultChannel;
    this.defaultChatId = options.defaultChatId;
  }

  get name(): string {
    return "message";
  }

  get description(): string {
    return "Send a message to a chat channel";
  }

  get parameters(): Record<string, ToolParameter> {
    return {
      content: {
        type: "string",
        description: "The message content to send",
        required: true,
      },
      channel: {
        type: "string",
        description: "The channel to send to (e.g., telegram, whatsapp)",
        required: false,
      },
      chatId: {
        type: "string",
        description: "The chat ID to send to",
        required: false,
      },
    };
  }

  async execute(params: Record<string, unknown>): Promise<string> {
    const content = params.content as string;
    const channel = (params.channel as string) || this.defaultChannel;
    const chatId = (params.chatId as string) || this.defaultChatId;

    if (!channel || !chatId) {
      return "Error: No channel or chatId specified, and no default available";
    }

    try {
      await this.sendMessage({
        channel,
        chatId,
        content,
        media: [],
        metadata: {},
      });
      return `Message sent to ${channel}:${chatId}`;
    } catch (error) {
      return `Error sending message: ${error instanceof Error ? error.message : String(error)}`;
    }
  }
}