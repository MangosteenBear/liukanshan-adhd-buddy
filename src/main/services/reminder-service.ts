import { randomUUID } from "node:crypto";
import { IPC_CHANNELS } from "../../shared/ipc";
import {
  addReminder,
  blankReminderFile,
  cancelReminder,
  planReminder,
  reminderQuiet,
  settleReminders,
  visibleReminders,
  type Reminder,
  type ReminderCue,
  type ReminderFile,
} from "../../shared/reminders";
import type { PetSettings } from "../../shared/types";
import { reminderDraftSchema, reminderActivitySchema } from "../../shared/validators";
import { loadReminderFile, saveReminderFile } from "./reminder-storage";

interface ReminderPorts {
  filePath: string;
  settings: () => PetSettings;
  send: (channel: string, payload: unknown) => void;
}

export interface ReminderService {
  load(): Promise<void>;
  read(): { reminders: Reminder[]; notice: string | null };
  create(input: unknown): Promise<Reminder[]>;
  cancel(id: string): Promise<Reminder[]>;
  setActivity(input: unknown): void;
  onTimerEnded(): void;
  sleep(): void;
  wake(): void;
  stop(): void;
}

export function createReminderService(ports: ReminderPorts): ReminderService {
  let stored = blankReminderFile();
  let notice: string | null = null;
  let composing = false;
  let still = false;
  let asleep = false;
  let timerEnded = false;
  let lastTick = Date.now();
  let unsaved: ReminderFile | null = null;
  let chain: Promise<unknown> = Promise.resolve();
  let timer: NodeJS.Timeout | null = null;

  const exclusive = <T>(work: () => Promise<T>): Promise<T> => {
    const run = chain.then(work, work);
    chain = run.then(() => undefined, () => undefined);
    return run;
  };

  const publishList = () => ports.send(IPC_CHANNELS.remindersUpdated, visibleReminders(stored));
  const publishCue = (cue: ReminderCue) => ports.send(IPC_CHANNELS.remindersCue, cue);

  const sameFile = (left: ReminderFile, right: ReminderFile) =>
    left.lastOrdinaryCueAt === right.lastOrdinaryCueAt
    && left.reminders.length === right.reminders.length
    && left.reminders.every((item, index) => {
      const other = right.reminders[index];
      return !!other && item.id === other.id && item.status === other.status && item.fireAt === other.fireAt;
    });

  const evaluate = async (away: boolean) => {
    const now = Date.now();
    const gap = now - lastTick;
    lastTick = now;
    const ended = timerEnded;
    timerEnded = false;
    const settings = ports.settings();
    const result = unsaved
      ? { file: unsaved, cue: null }
      : settleReminders(stored, {
        now,
        away: away || gap > 60_000,
        quiet: reminderQuiet(settings),
        still: still || settings.reduceMotion,
        composing,
        timerEnded: ended,
      });
    if (!unsaved && sameFile(stored, result.file)) {
      if (result.cue) publishCue(result.cue);
      return;
    }
    try {
      await saveReminderFile(ports.filePath, result.file);
    } catch (error) {
      unsaved = result.file;
      stored = result.file;
      throw error;
    }
    unsaved = null;
    stored = result.file;
    publishList();
    if (result.cue) publishCue(result.cue);
  };

  const tick = (away = false) => exclusive(async () => {
    if (asleep && !away) return;
    try {
      await evaluate(away);
    } catch (error) {
      console.error("[buddy] 提醒没能保存", error);
    }
  });

  return {
    async load() {
      const loaded = await loadReminderFile(ports.filePath);
      stored = loaded.file;
      notice = loaded.notice;
      lastTick = Date.now();
      await tick(true);
      timer = setInterval(() => void tick(false), 1_000);
    },
    read: () => ({ reminders: visibleReminders(stored), notice }),
    async create(input) {
      return exclusive(async () => {
      const parsed = reminderDraftSchema.safeParse(input);
      if (!parsed.success) throw new Error("没能记下提醒。");
      if (parsed.data.kind === "departure" && parsed.data.leadMinutes === undefined) throw new Error("没能记下提醒。");
      const eventAt = Date.parse(parsed.data.eventAt);
      const reminder = planReminder({
        id: randomUUID(),
        kind: parsed.data.kind,
        purpose: parsed.data.purpose,
        eventAt,
        leadMinutes: parsed.data.leadMinutes,
        now: Date.now(),
      });
      if (!reminder) throw new Error("这个时间已经过去了。");
      const next = addReminder(stored, reminder);
      await saveReminderFile(ports.filePath, next);
      stored = next;
      publishList();
      return visibleReminders(stored);
      });
    },
    async cancel(id) {
      return exclusive(async () => {
      const next = cancelReminder(stored, id);
      if (!next) throw new Error("没能取消。");
      await saveReminderFile(ports.filePath, next);
      stored = next;
      publishList();
      return visibleReminders(stored);
      });
    },
    setActivity(input) {
      const parsed = reminderActivitySchema.safeParse(input);
      if (!parsed.success) return;
      composing = parsed.data.composing;
      still = parsed.data.still;
    },
    onTimerEnded() {
      timerEnded = true;
      void tick(false);
    },
    sleep() {
      asleep = true;
    },
    wake() {
      asleep = false;
      void tick(true);
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
  };
}
