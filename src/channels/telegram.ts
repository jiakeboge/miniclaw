import { Bot, Context, GrammyError } from "grammy";
import { BaseChannel } from "./base.js";
import { MessageBus } from "../bus/queue.js";
import { OutboundMessage } from "../bus/events.js";

export class TelegramChannel extends BaseChannel {
  private bot: Bot;
  private bus: MessageBus;

  constructor(token: string, bus: MessageBus) {
    super();
    this.bot = new Bot(token);
    this.bus = bus;
  }

  get name(): string {
    return "telegram";
  }

  async start(): Promise<void> {
    // Set up message handler
    this.bot.on("message", async (ctx: Context) => {
      const message = ctx.message;
      if (!message) return;

      const senderId = message.from?.id.toString() || "unknown";
      const chatId = message.chat.id.toString();

      // Check if user is allowed
      if (!this.isAllowed(senderId)) {
        await ctx.reply("Sorry, you are not authorized to use this bot.");
        return;
      }

      // Extract content
      let content = "";
      const media: string[] = [];

      if (message.text) {
        content = message.text;
      } else if (message.caption) {
        content = message.caption;
      }

      // Handle different message types
      if (message.photo) {
        media.push("photo");
      }
      if (message.document) {
        media.push("document");
      }
      if (message.voice) {
        media.push("voice");
      }

      // Publish to bus
      const inboundMsg = await this.handleIncoming(senderId, chatId, content, {
        media,
        metadata: {
          messageId: message.message_id,
          username: message.from?.username,
          firstName: message.from?.first_name,
        },
      });

      await this.bus.publishInbound(inboundMsg);
    });

    // Start polling
    try {
      await this.bot.start({
        onStart: () => {
          console.log("Telegram bot started polling");
        },
      });
    } catch (error) {
      if (error instanceof GrammyError) {
        console.error("Telegram error:", error.description);
      }
      throw error;
    }
  }

  async stop(): Promise<void> {
    this.bot.stop();
  }

  async send(msg: OutboundMessage): Promise<void> {
    try {
      const chatId = parseInt(msg.chatId, 10);

      // Convert markdown to HTML for Telegram
      const content = this.markdownToHtml(msg.content);

      await this.bot.api.sendMessage(chatId, content, {
        parse_mode: "HTML",
        reply_parameters: msg.replyTo
          ? { message_id: parseInt(msg.replyTo, 10) }
          : undefined,
      });
    } catch (error) {
      console.error("Telegram send error:", error);
    }
  }

  private markdownToHtml(text: string): string {
    // Simple markdown to HTML conversion
    return text
      .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
      .replace(/\*(.+?)\*/g, "<i>$1</i>")
      .replace(/`(.+?)`/g, "<code>$1</code>")
      .replace(/```(\w*)\n([\s\S]*?)```/g, "<pre><code>$2</code></pre>")
      .replace(/\n/g, "\n");
  }
}