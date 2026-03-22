import { Config, ConfigSchema, defaultConfig } from "./schema.js";
import {
  MINICLAW_DIR,
  CONFIG_FILE,
  ensureDir,
  fileExists,
  readJsonFile,
  writeJsonFile,
  convertKeysToCamel,
  parseEnvPrefix,
} from "../utils/helpers.js";

export async function loadConfig(): Promise<Config> {
  await ensureDir(MINICLAW_DIR);

  let fileConfig: Partial<Config> = {};
  if (await fileExists(CONFIG_FILE)) {
    const rawConfig = await readJsonFile<Record<string, unknown>>(CONFIG_FILE);
    if (rawConfig) {
      fileConfig = convertKeysToCamel(rawConfig) as Partial<Config>;
    }
  }

  // Load from environment variables
  const envConfig = parseEnvPrefix("MINICLAW_");

  // Merge configurations
  const merged = deepMerge(defaultConfig, fileConfig, envConfig);

  return ConfigSchema.parse(merged);
}

export async function saveConfig(config: Config): Promise<void> {
  await ensureDir(MINICLAW_DIR);
  await writeJsonFile(CONFIG_FILE, config);
}

function deepMerge<T>(target: T, ...sources: Partial<T>[]): T {
  if (!sources.length) return target;
  const source = sources.shift();

  if (isObject(target) && isObject(source)) {
    for (const key in source) {
      if (isObject(source[key])) {
        if (!(key in target)) {
          Object.assign(target, { [key]: {} });
        }
        deepMerge(target[key], source[key] as Partial<T[Extract<keyof T, string>]>);
      } else {
        Object.assign(target, { [key]: source[key] });
      }
    }
  }

  return deepMerge(target, ...sources);
}

function isObject(item: unknown): item is Record<string, unknown> {
  return item !== null && typeof item === "object" && !Array.isArray(item);
}

export function getApiKey(config: Config, provider: string): string | undefined {
  const providerConfig = config.providers[provider as keyof typeof config.providers];
  if (providerConfig?.apiKey) {
    return providerConfig.apiKey;
  }

  // Check environment variables
  const envMap: Record<string, string> = {
    anthropic: "ANTHROPIC_API_KEY",
    openai: "OPENAI_API_KEY",
    openrouter: "OPENROUTER_API_KEY",
    gemini: "GEMINI_API_KEY",
    deepseek: "DEEPSEEK_API_KEY",
    groq: "GROQ_API_KEY",
    zhipu: "ZHIPU_API_KEY",
  };

  const envKey = envMap[provider];
  if (envKey) {
    return process.env[envKey];
  }

  return undefined;
}

export function resolveModel(model: string, _config: Config): { provider: string; model: string } {
  // Model format: provider/model-name or just model-name
  const parts = model.split("/");
  if (parts.length === 2) {
    return { provider: parts[0], model: parts[1] };
  }

  // Try to infer provider from model name
  if (model.startsWith("claude")) {
    return { provider: "anthropic", model };
  }
  if (model.startsWith("gpt") || model.startsWith("o1") || model.startsWith("o3")) {
    return { provider: "openai", model };
  }
  if (model.startsWith("gemini")) {
    return { provider: "gemini", model };
  }
  if (model.startsWith("deepseek")) {
    return { provider: "deepseek", model };
  }

  // Default to openrouter
  return { provider: "openrouter", model };
}