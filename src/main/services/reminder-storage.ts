import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { blankReminderFile, type ReminderFile } from "../../shared/reminders";

const reminderSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["return", "departure"]),
  purpose: z.string().min(1),
  eventAt: z.string().min(1),
  fireAt: z.string().min(1),
  leadMinutes: z.number().int().min(0).max(180).optional(),
  createdAt: z.string().min(1),
  status: z.enum(["scheduled", "shown", "static", "missed", "cancelled"]),
});

const reminderFileSchema = z.object({
  schemaVersion: z.literal(1),
  lastOrdinaryCueAt: z.string().nullable(),
  reminders: z.array(reminderSchema),
});

let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.then(() => undefined, () => undefined);
  return run;
}

export async function loadReminderFile(file: string): Promise<{ file: ReminderFile; notice: string | null }> {
  try {
    const text = await fs.readFile(file, "utf8");
    const parsed = reminderFileSchema.safeParse(JSON.parse(text));
    if (!parsed.success) {
      await quarantine(file);
      return { file: blankReminderFile(), notice: "上次的提醒没能读出来。" };
    }
    return { file: parsed.data, notice: null };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return { file: blankReminderFile(), notice: null };
    await quarantine(file);
    return { file: blankReminderFile(), notice: "上次的提醒没能读出来。" };
  }
}

async function quarantine(file: string): Promise<void> {
  const dest = `${file}.corrupt-${Date.now()}`;
  await fs.rename(file, dest).catch(() => undefined);
  console.error(`[buddy] 提醒存档无法读取，已移到 ${dest}`);
}

export function saveReminderFile(filePath: string, file: ReminderFile): Promise<ReminderFile> {
  return enqueue(async () => {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(file, null, 2), "utf8");
    try {
      await fs.rename(tmp, filePath);
    } catch {
      await fs.copyFile(tmp, filePath);
      await fs.rm(tmp, { force: true });
    }
    return file;
  });
}
