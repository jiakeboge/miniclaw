import { homedir } from "os";
import { join } from "path";
import { mkdir, readFile, writeFile, access, readdir, stat, rm } from "fs/promises";

export const MINICLAW_DIR = join(homedir(), ".miniclaw");
export const CONFIG_FILE = join(MINICLAW_DIR, "config.json");
export const SESSIONS_DIR = join(MINICLAW_DIR, "sessions");
export const CRON_DIR = join(MINICLAW_DIR, "cron");

export async function ensureDir(dir: string): Promise<void> {
  try {
    await access(dir);
  } catch {
    await mkdir(dir, { recursive: true });
  }
}

export async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

export async function readJsonFile<T>(path: string): Promise<T | null> {
  try {
    const content = await readFile(path, "utf-8");
    return JSON.parse(content) as T;
  } catch {
    return null;
  }
}

export async function writeJsonFile<T>(path: string, data: T): Promise<void> {
  await writeFile(path, JSON.stringify(data, null, 2), "utf-8");
}

export async function readTextFile(path: string): Promise<string | null> {
  try {
    return await readFile(path, "utf-8");
  } catch {
    return null;
  }
}

export async function writeTextFile(path: string, content: string): Promise<void> {
  await writeFile(path, content, "utf-8");
}

export async function listFiles(dir: string): Promise<string[]> {
  try {
    const files = await readdir(dir);
    const results: string[] = [];
    for (const file of files) {
      const filePath = join(dir, file);
      const s = await stat(filePath);
      if (s.isFile()) {
        results.push(filePath);
      }
    }
    return results;
  } catch {
    return [];
  }
}

export async function deleteFile(path: string): Promise<boolean> {
  try {
    await rm(path);
    return true;
  } catch {
    return false;
  }
}

export function camelToSnake(str: string): string {
  return str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

export function snakeToCamel(str: string): string {
  return str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
}

export function convertKeysToSnake<T>(obj: T): T {
  if (obj === null || typeof obj !== "object") {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map((item) => convertKeysToSnake(item)) as T;
  }
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    result[camelToSnake(key)] = convertKeysToSnake(value);
  }
  return result as T;
}

export function convertKeysToCamel<T>(obj: T): T {
  if (obj === null || typeof obj !== "object") {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map((item) => convertKeysToCamel(item)) as T;
  }
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    result[snakeToCamel(key)] = convertKeysToCamel(value);
  }
  return result as T;
}

export function formatDate(date: Date = new Date()): string {
  return date.toISOString().split("T")[0];
}

export function formatDateTime(date: Date = new Date()): string {
  return date.toISOString();
}

export function parseEnvPrefix(prefix: string): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (key.startsWith(prefix)) {
      const path = key.slice(prefix.length).split("__");
      let current = result;
      for (let i = 0; i < path.length - 1; i++) {
        const part = path[i].toLowerCase();
        if (!(part in current)) {
          current[part] = {};
        }
        current = current[part] as Record<string, unknown>;
      }
      current[path[path.length - 1].toLowerCase()] = value;
    }
  }
  return result;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength - 3) + "...";
}

export function generateId(): string {
  return Math.random().toString(36).slice(2, 10);
}