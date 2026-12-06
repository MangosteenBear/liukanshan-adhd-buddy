import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addReminder,
  blankReminderFile,
  cancelReminder,
  ORDINARY_GAP_MS,
  planReminder,
  reminderQuiet,
  settleReminders,
  type Reminder,
  type ReminderContext,
  type ReminderFile,
} from "./reminders";

const now = Date.parse("2026-12-06T02:00:00.000Z");

function context(patch: Partial<ReminderContext> = {}): ReminderContext {
  return {
    now,
    away: false,
    quiet: false,
    still: false,
    composing: false,
    timerEnded: false,
    ...patch,
  };
}

function reminder(patch: Partial<Reminder> = {}): Reminder {
  return {
    id: "back",
    kind: "return",
    purpose: "回来写汇报",
    eventAt: new Date(now + 60_000).toISOString(),
    fireAt: new Date(now).toISOString(),
    createdAt: new Date(now - 60_000).toISOString(),
    status: "scheduled",
    ...patch,
  };
}

function file(items: Reminder[], lastOrdinaryCueAt: string | null = null): ReminderFile {
  return { ...blankReminderFile(), lastOrdinaryCueAt, reminders: items };
}

test("普通提醒只提示一次，忽略后不升级", () => {
  const first = settleReminders(file([reminder()]), context());
  assert.equal(first.cue?.level, "lookup");
  assert.equal(first.cue?.text, "到时间了：回来写汇报");
  assert.equal(first.file.reminders[0]?.status, "shown");

  const ignored = settleReminders(first.file, context({ now: now + 1_000 }));
  assert.equal(ignored.cue, null);
  assert.equal(ignored.file.reminders[0]?.status, "shown");
});

test("多条同时到且正在输入时合并进面板，出发在前", () => {
  const leave = reminder({
    id: "leave",
    kind: "departure",
    purpose: "去面试",
    leadMinutes: 15,
    fireAt: new Date(now).toISOString(),
  });
  const back = reminder({ id: "back", fireAt: new Date(now).toISOString() });
  const result = settleReminders(file([back, leave]), context({ composing: true, timerEnded: true }));

  assert.equal(result.cue?.level, "inline");
  assert.equal(result.cue?.text, "该准备出发：去面试；到时间了：回来写汇报；这轮时间到了");
  assert.equal(result.file.reminders.every((item) => item.status === "shown"), true);
  assert.equal(result.file.reminders[0]?.fireAt, back.fireAt);
  assert.equal(result.file.reminders[1]?.eventAt, leave.eventAt);
});

test("勿扰或隐藏只留静态记录，取消抑制后不补播", () => {
  assert.equal(reminderQuiet({ doNotDisturb: true, hidden: false }), true);
  assert.equal(reminderQuiet({ doNotDisturb: false, hidden: true }), true);
  const held = settleReminders(file([reminder()]), context({ quiet: true }));
  assert.equal(held.cue, null);
  assert.equal(held.file.reminders[0]?.status, "static");

  const later = settleReminders(held.file, context({ now: now + 60_000, quiet: false }));
  assert.equal(later.cue, null);
  assert.equal(later.file.reminders[0]?.status, "static");
});

test("离开或睡眠期间到点记为已错过，不显示成刚刚到点", () => {
  const missed = settleReminders(file([reminder()]), context({ away: true }));
  assert.equal(missed.cue, null);
  assert.equal(missed.file.reminders[0]?.status, "missed");
  assert.equal(missed.file.reminders[0]?.fireAt, new Date(now).toISOString());
});

test("少动画不抬头也不冒气泡，普通冷却不挡住出发提醒", () => {
  const still = settleReminders(file([reminder()]), context({ still: true }));
  assert.equal(still.cue, null);
  assert.equal(still.file.reminders[0]?.status, "static");

  const leave = reminder({ id: "leave", kind: "departure", purpose: "去面试", leadMinutes: 10 });
  const cooled = settleReminders(
    file([reminder(), leave], new Date(now - 60_000).toISOString()),
    context(),
  );
  assert.equal(cooled.cue?.level, "bubble");
  assert.equal(cooled.cue?.text, "该准备出发：去面试");
  assert.equal(cooled.file.reminders.find((item) => item.id === "back")?.status, "static");
  assert.equal(cooled.file.reminders.find((item) => item.id === "leave")?.status, "shown");
});

test("计时到点或加时不会改出发提醒的时间", () => {
  const eventAt = now + 30 * 60_000;
  const planned = planReminder({
    id: "leave",
    kind: "departure",
    purpose: "去面试",
    eventAt,
    leadMinutes: 10,
    now,
  });
  assert.ok(planned);
  assert.equal(Date.parse(planned.fireAt), eventAt - 10 * 60_000);
  const stored = file([{ ...planned, fireAt: new Date(now).toISOString() }]);
  const before = settleReminders(stored, context({ now: now - ORDINARY_GAP_MS, timerEnded: true }));
  assert.equal(before.cue, null);
  assert.equal(before.file.reminders[0]?.fireAt, stored.reminders[0]?.fireAt);
  assert.equal(before.file.reminders[0]?.eventAt, planned.eventAt);

  const due = settleReminders(stored, context({ timerEnded: true }));
  assert.equal(due.cue?.includesTimer, true);
  assert.equal(due.cue?.text.startsWith("该准备出发：去面试"), true);
  assert.equal(due.file.reminders[0]?.fireAt, stored.reminders[0]?.fireAt);
  assert.equal(due.file.reminders[0]?.eventAt, planned.eventAt);
  assert.equal(due.file.reminders[0]?.leadMinutes, 10);
});

test("已经过去的时间不会创建提醒", () => {
  assert.equal(planReminder({
    id: "late",
    kind: "return",
    purpose: "回来",
    eventAt: now - 1_000,
    now,
  }), null);
  const created = planReminder({
    id: "soon",
    kind: "return",
    purpose: " 回来写汇报 ",
    eventAt: now + 60_000,
    now,
  });
  assert.equal(created?.purpose, "回来写汇报");
  const saved = addReminder(blankReminderFile(), created!);
  const cancelled = cancelReminder(saved, "soon");
  assert.equal(cancelled?.reminders[0]?.status, "cancelled");
  assert.equal(cancelled?.reminders[0]?.fireAt, created?.fireAt);
  assert.equal(cancelReminder(cancelled!, "soon"), null);
});
