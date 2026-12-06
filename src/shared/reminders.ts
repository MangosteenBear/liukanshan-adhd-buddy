export const ORDINARY_GAP_MS = 15 * 60 * 1000;
export const REMINDER_CUE_MS = 6_000;
export const MAX_REMINDERS = 30;

export type ReminderKind = "return" | "departure";
export type ReminderStatus = "scheduled" | "shown" | "static" | "missed" | "cancelled";

export interface Reminder {
  id: string;
  kind: ReminderKind;
  purpose: string;
  eventAt: string;
  fireAt: string;
  leadMinutes?: number;
  createdAt: string;
  status: ReminderStatus;
}

export interface ReminderFile {
  schemaVersion: 1;
  lastOrdinaryCueAt: string | null;
  reminders: Reminder[];
}

export interface ReminderContext {
  now: number;
  away: boolean;
  quiet: boolean;
  still: boolean;
  composing: boolean;
  timerEnded: boolean;
}

export interface ReminderCue {
  level: "lookup" | "bubble" | "inline";
  text: string;
  includesTimer: boolean;
}

export interface ReminderSettlement {
  file: ReminderFile;
  cue: ReminderCue | null;
}

export interface ReminderDraft {
  kind: ReminderKind;
  purpose: string;
  eventAt: number;
  leadMinutes?: number;
  id: string;
  now: number;
}

export function blankReminderFile(): ReminderFile {
  return { schemaVersion: 1, lastOrdinaryCueAt: null, reminders: [] };
}

export function reminderQuiet(settings: { doNotDisturb: boolean; hidden: boolean }): boolean {
  return settings.doNotDisturb || settings.hidden;
}

export function planReminder(draft: ReminderDraft): Reminder | null {
  const purpose = draft.purpose.trim();
  if (!purpose || !Number.isFinite(draft.eventAt)) return null;
  const leadMinutes = draft.kind === "departure" ? Math.max(0, Math.round(draft.leadMinutes ?? 0)) : 0;
  const fireAt = draft.eventAt - leadMinutes * 60_000;
  if (fireAt <= draft.now) return null;
  return {
    id: draft.id,
    kind: draft.kind,
    purpose,
    eventAt: new Date(draft.eventAt).toISOString(),
    fireAt: new Date(fireAt).toISOString(),
    ...(draft.kind === "departure" ? { leadMinutes } : {}),
    createdAt: new Date(draft.now).toISOString(),
    status: "scheduled",
  };
}

export function addReminder(file: ReminderFile, reminder: Reminder): ReminderFile {
  const terminal = new Set<ReminderStatus>(["cancelled", "missed", "static", "shown"]);
  let reminders = [...file.reminders, reminder];
  while (reminders.length > MAX_REMINDERS) {
    const index = reminders.findIndex((item) => terminal.has(item.status));
    if (index < 0) break;
    reminders = reminders.filter((_item, itemIndex) => itemIndex !== index);
  }
  if (reminders.length > MAX_REMINDERS) reminders = reminders.slice(reminders.length - MAX_REMINDERS);
  return { ...file, reminders };
}

export function cancelReminder(file: ReminderFile, id: string): ReminderFile | null {
  const found = file.reminders.find((item) => item.id === id && item.status !== "cancelled");
  if (!found) return null;
  return {
    ...file,
    reminders: file.reminders.map((item) => item.id === id ? { ...item, status: "cancelled" } : item),
  };
}

export function visibleReminders(file: ReminderFile): Reminder[] {
  return file.reminders
    .filter((item) => item.status !== "cancelled")
    .sort((left, right) => Date.parse(left.fireAt) - Date.parse(right.fireAt));
}

function cueLine(reminder: Reminder): string {
  return reminder.kind === "departure" ? `该准备出发：${reminder.purpose}` : `到时间了：${reminder.purpose}`;
}

export function settleReminders(file: ReminderFile, context: ReminderContext): ReminderSettlement {
  const due = file.reminders
    .filter((item) => item.status === "scheduled" && Date.parse(item.fireAt) <= context.now)
    .sort((left, right) => {
      if (left.kind !== right.kind) return left.kind === "departure" ? -1 : 1;
      return Date.parse(left.fireAt) - Date.parse(right.fireAt);
    });
  const updates = new Map<string, ReminderStatus>();
  const cueItems: Reminder[] = [];
  const lastOrdinary = file.lastOrdinaryCueAt ? Date.parse(file.lastOrdinaryCueAt) : null;
  const cooled = lastOrdinary !== null && context.now - lastOrdinary < ORDINARY_GAP_MS;

  if (context.away) {
    for (const item of due) updates.set(item.id, "missed");
  } else if (context.quiet || context.still) {
    for (const item of due) updates.set(item.id, "static");
  } else {
    for (const item of due) {
      if (item.kind !== "departure" && cooled) {
        updates.set(item.id, "static");
        continue;
      }
      updates.set(item.id, "shown");
      cueItems.push(item);
    }
  }

  const showedOrdinary = cueItems.some((item) => item.kind === "return");
  const nextFile: ReminderFile = {
    schemaVersion: 1,
    lastOrdinaryCueAt: showedOrdinary ? new Date(context.now).toISOString() : file.lastOrdinaryCueAt,
    reminders: file.reminders.map((item) => {
      const status = updates.get(item.id);
      return status ? { ...item, status } : item;
    }),
  };
  if (!cueItems.length) return { file: nextFile, cue: null };

  const includesTimer = context.timerEnded;
  const lines = cueItems.map(cueLine);
  if (includesTimer) lines.push("这轮时间到了");
  const active = includesTimer || cueItems.some((item) => item.kind === "departure");
  return {
    file: nextFile,
    cue: {
      level: context.composing ? "inline" : active ? "bubble" : "lookup",
      text: lines.join("；"),
      includesTimer,
    },
  };
}
