import { Tool, ToolParameter } from "./base.js";
import { request } from "undici";
import { Readability } from "@mozilla/readability";
import { JSDOM } from "jsdom";

interface WebConfig {
  searchApiKey?: string;
  searchProvider: "brave" | "google";
}

export class WebSearchTool extends Tool {
  private config: WebConfig;

  constructor(config: WebConfig) {
    super();
    this.config = config;
  }

  get name(): string {
    return "web_search";
  }

  get description(): string {
    return "Search the web for information";
  }

  get parameters(): Record<string, ToolParameter> {
    return {
      query: {
        type: "string",
        description: "The search query",
        required: true,
      },
      count: {
        type: "integer",
        description: "Number of results to return (default: 5)",
        required: false,
      },
    };
  }

  async execute(params: Record<string, unknown>): Promise<string> {
    const query = params.query as string;
    const count = (params.count as number) || 5;

    if (!this.config.searchApiKey) {
      return "Error: Search API key not configured. Set MINICLAW_TOOLS__WEB__SEARCH__API_KEY or configure in config.json";
    }

    try {
      if (this.config.searchProvider === "brave") {
        return await this.braveSearch(query, count);
      }
      return "Error: Only Brave Search is currently supported";
    } catch (error) {
      return `Search error: ${error instanceof Error ? error.message : String(error)}`;
    }
  }

  private async braveSearch(query: string, count: number): Promise<string> {
    const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${count}`;

    const response = await request(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "X-Subscription-Token": this.config.searchApiKey!,
      },
    });

    const data = (await response.body.json()) as {
      web?: { results: Array<{ title: string; url: string; description: string }> };
    };

    if (!data.web?.results?.length) {
      return "No results found";
    }

    const results = data.web.results.slice(0, count).map((r, i) => {
      return `${i + 1}. ${r.title}\n   ${r.url}\n   ${r.description}`;
    });

    return results.join("\n\n");
  }
}

export class WebFetchTool extends Tool {
  get name(): string {
    return "web_fetch";
  }

  get description(): string {
    return "Fetch and extract readable content from a web page";
  }

  get parameters(): Record<string, ToolParameter> {
    return {
      url: {
        type: "string",
        description: "The URL to fetch",
        required: true,
      },
    };
  }

  async execute(params: Record<string, unknown>): Promise<string> {
    const url = params.url as string;

    try {
      const response = await request(url, {
        method: "GET",
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; Miniclaw/1.0)",
        },
      });

      const html = await response.body.text();
      const doc = new JSDOM(html, { url });
      const reader = new Readability(doc.window.document);
      const article = reader.parse();

      if (!article) {
        return "Could not extract readable content from the page";
      }

      return `Title: ${article.title}\n\n${article.textContent}`;
    } catch (error) {
      return `Fetch error: ${error instanceof Error ? error.message : String(error)}`;
    }
  }
}