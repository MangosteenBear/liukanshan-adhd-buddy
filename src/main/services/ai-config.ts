import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

const configFileSchema = z.object({
  baseUrl: z.string().optional(),
  apiKey: z.string().optional(),
  model: z.string().optional(),
  demoMode: z.boolean().optional(),
});

type ConfigFile = z.infer<typeof configFileSchema>;

export interface AiConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  demoMode: boolean;
}

export function userConfigPath(): string {
  return path.join(app.getPath("userData"), "config.json");
}

function packagedConfigPath(): string | null {
  if (!app.isPackaged) return null;
  return path.join(path.dirname(process.execPath), "config.json");
}

function projectConfigPath(): string | null {
  if (app.isPackaged) return null;
  return path.join(app.getAppPath(), "config.json");
}

function readConfigFile(file: string | null): ConfigFile {
  if (!file) return {};
  try {
    const parsed = configFileSchema.safeParse(JSON.parse(fs.readFileSync(file, "utf8")));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

function layer(file: ConfigFile): ConfigFile {
  const next: ConfigFile = {};
  if (file.baseUrl?.trim()) next.baseUrl = file.baseUrl.trim();
  if (file.apiKey?.trim()) next.apiKey = file.apiKey.trim();
  if (file.model?.trim()) next.model = file.model.trim();
  if (typeof file.demoMode === "boolean") next.demoMode = file.demoMode;
  return next;
}

function firstText(...values: Array<string | undefined>): string {
  for (const value of values) {
    if (value?.trim()) return value.trim();
  }
  return "";
}

export function loadAiConfig(): AiConfig {
  const merged = {
    ...layer(readConfigFile(projectConfigPath())),
    ...layer(readConfigFile(packagedConfigPath())),
    ...layer(readConfigFile(userConfigPath())),
  };
  const demoFromEnv = process.env.DEMO_MODE;
  return {
    baseUrl: firstText(process.env.AI_BASE_URL, merged.baseUrl, "https://api.openai.com/v1"),
    apiKey: firstText(process.env.AI_API_KEY, merged.apiKey),
    model: firstText(process.env.AI_MODEL, merged.model, "gpt-4o-mini"),
    demoMode: demoFromEnv === "1" ? true : demoFromEnv === "0" ? false : merged.demoMode === true,
  };
}
