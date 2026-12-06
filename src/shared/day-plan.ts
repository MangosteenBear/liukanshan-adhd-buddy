export const ORDINARY_BUFFER = 0.2;
export const IMPORTANT_BUFFER = 0.3;

export interface PlanBlock {
  id: string;
  label: string;
  start: number;
  end: number;
  importance: "ordinary" | "important";
  locked: boolean;
}

export interface DayWindow {
  start: number;
  end: number;
}

export interface DayPlan {
  ok: boolean;
  step: string | null;
  minutes: number;
  reason: string;
  window: DayWindow | null;
}

export function departureOccupancy(reminders: readonly {
  id: string;
  kind: string;
  status: string;
  purpose: string;
  eventAt: string;
  fireAt: string;
}[], now: number): PlanBlock[] {
  const day = new Date(now);
  const startOfDay = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const endOfDay = startOfDay + 24 * 60 * 60_000;
  return reminders.flatMap((reminder) => {
    if (reminder.kind !== "departure" || reminder.status !== "scheduled") return [];
    const eventAt = Date.parse(reminder.eventAt);
    const fireAt = Date.parse(reminder.fireAt);
    if (!Number.isFinite(eventAt) || !Number.isFinite(fireAt)) return [];
    if (eventAt < startOfDay || eventAt >= endOfDay || eventAt <= now) return [];
    return [{
      id: reminder.id,
      label: reminder.purpose,
      start: Math.min(fireAt, eventAt),
      end: eventAt,
      importance: "important" as const,
      locked: true,
    }];
  });
}

function protectedEnd(block: PlanBlock): number {
  if (block.locked) return block.end;
  const span = Math.max(0, block.end - block.start);
  const ratio = block.importance === "important" ? IMPORTANT_BUFFER : ORDINARY_BUFFER;
  return block.end + span * ratio;
}

function nextWindow(now: number, until: number, blocks: readonly PlanBlock[]): DayWindow | null {
  const merged: DayWindow[] = [];
  const intervals = blocks
    .map((block) => ({ start: block.start, end: protectedEnd(block) }))
    .filter((interval) => interval.end > now && interval.start < until)
    .map((interval) => ({ start: Math.max(interval.start, now), end: Math.min(interval.end, until) }))
    .sort((left, right) => left.start - right.start);
  for (const interval of intervals) {
    const last = merged[merged.length - 1];
    if (last && interval.start <= last.end) last.end = Math.max(last.end, interval.end);
    else merged.push({ ...interval });
  }
  let cursor = now;
  for (const interval of merged) {
    if (interval.start > cursor) return { start: cursor, end: interval.start };
    cursor = Math.max(cursor, interval.end);
  }
  if (cursor < until) return { start: cursor, end: until };
  return null;
}

export function planDay(input: {
  now: number;
  until: number;
  blocks: readonly PlanBlock[];
  wish: string;
}): DayPlan {
  const wish = input.wish.trim();
  if (!wish) {
    return { ok: false, step: null, minutes: 0, reason: "先写最想做的一件事。", window: null };
  }
  if (!(input.until > input.now)) {
    return { ok: false, step: null, minutes: 0, reason: "现在到守时点之间没有空档。", window: null };
  }
  const window = nextWindow(input.now, input.until, input.blocks);
  const minutes = window ? Math.floor((window.end - window.start) / 60_000) : 0;
  if (!window || minutes < 1) {
    return { ok: false, step: null, minutes: 0, reason: "现在到守时点之间没有空档。", window: null };
  }
  return {
    ok: true,
    step: `接下来${minutes}分钟：${wish}`,
    minutes,
    reason: `接下来 ${minutes} 分钟可以做这件事。`,
    window,
  };
}
