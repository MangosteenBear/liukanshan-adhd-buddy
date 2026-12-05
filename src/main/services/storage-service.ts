import { app } from "electron";
import fs from "node:fs/promises";
import path from "node:path";
import { createInitialAppState, type AppState } from "../../shared/types";
import { readAppState } from "../../shared/validators";

let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export function stateFilePath(): string {
  return path.join(app.getPath("userData"), "state.json");
}

const damagedNotice = "上次的进度没能读出来，可以从一个新任务开始。";

export async function loadState(): Promise<{ state: AppState; notice: string | null }> {
  const file = stateFilePath();
  try {
    const text = await fs.readFile(file, "utf8");
    const parsed = readAppState(text);
    if (!parsed) {
      await quarantine(file);
      return { state: createInitialAppState(), notice: damagedNotice };
    }
    return { state: parsed, notice: null };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return { state: createInitialAppState(), notice: null };
    await quarantine(file);
    return { state: createInitialAppState(), notice: damagedNotice };
  }
}

async function quarantine(file: string): Promise<void> {
  const dest = `${file}.corrupt-${Date.now()}`;
  await fs.rename(file, dest).catch(() => undefined);
  console.error(`[buddy] 存档无法读取，已移到 ${dest}`);
}

export function saveState(state: AppState): Promise<AppState> {
  return enqueue(async () => {
    const file = stateFilePath();
    await fs.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(state, null, 2), "utf8");
    try {
      await fs.rename(tmp, file);
    } catch {
      await fs.copyFile(tmp, file);
      await fs.rm(tmp, { force: true });
    }
    return state;
  });
}
