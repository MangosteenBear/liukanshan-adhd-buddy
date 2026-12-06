import { app } from "electron";
import fs from "node:fs/promises";
import path from "node:path";
import { createDefaultPetSettings, type PetSettings } from "../../shared/types";
import { readPetSettings } from "../../shared/validators";

let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export function settingsFilePath(): string {
  return path.join(app.getPath("userData"), "settings.json");
}

export async function loadSettings(): Promise<PetSettings> {
  try {
    const text = await fs.readFile(settingsFilePath(), "utf8");
    const parsed = readPetSettings(JSON.parse(text));
    if (!parsed) {
      console.error("[buddy] 设置无法读取，改用默认值");
      return createDefaultPetSettings();
    }
    return parsed;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") console.error("[buddy] 设置无法读取，改用默认值");
    return createDefaultPetSettings();
  }
}

export function saveSettings(settings: PetSettings): Promise<PetSettings> {
  return enqueue(async () => {
    const file = settingsFilePath();
    await fs.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(settings, null, 2), "utf8");
    try {
      await fs.rename(tmp, file);
    } catch {
      await fs.copyFile(tmp, file);
      await fs.rm(tmp, { force: true });
    }
    return settings;
  });
}
