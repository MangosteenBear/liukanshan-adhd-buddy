import assert from "node:assert/strict";
import { test } from "node:test";
import { departureOccupancy, planDay, type PlanBlock } from "./day-plan";

const at = (hour: number, minute: number) => new Date(2026, 11, 6, hour, minute, 0, 0).getTime();

test("重要出发前的缓冲不会被规划步占用，也不改提醒时间", () => {
  const now = at(14, 0);
  const eventAt = at(15, 0);
  const fireAt = eventAt - 30 * 60_000;
  const reminder = {
    id: "leave",
    kind: "departure",
    status: "scheduled",
    purpose: "去面试",
    eventAt: new Date(eventAt).toISOString(),
    fireAt: new Date(fireAt).toISOString(),
  };
  const before = reminder.fireAt;
  const blocks = departureOccupancy([reminder], now);
  assert.equal(reminder.fireAt, before);
  assert.equal(blocks[0]?.start, fireAt);
  assert.equal(blocks[0]?.end, eventAt);
  const plan = planDay({ now, until: at(18, 0), blocks, wish: "写三个小标题" });
  assert.equal(plan.ok, true);
  assert.equal(plan.minutes, 30);
  assert.equal(plan.step, "接下来30分钟：写三个小标题");
  assert.equal(plan.window?.end, fireAt);
  assert.equal(blocks[0]?.end, eventAt);
});

test("出发已经临近时，规划从出发之后再找空档", () => {
  const now = at(14, 40);
  const block: PlanBlock = {
    id: "leave",
    label: "去面试",
    start: at(14, 30),
    end: at(15, 0),
    importance: "important",
    locked: true,
  };
  const plan = planDay({ now, until: at(18, 0), blocks: [block], wish: "写三个小标题" });
  assert.equal(plan.window?.start, at(15, 0));
  assert.equal(plan.minutes, 180);
  const closed = planDay({ now, until: at(15, 0), blocks: [block], wish: "写三个小标题" });
  assert.equal(closed.ok, false);
  assert.equal(closed.step, null);
});

test("普通占用结束后留两成，重要占用留三成", () => {
  const ordinary = planDay({
    now: at(14, 0),
    until: at(16, 0),
    blocks: [{
      id: "class",
      label: "课",
      start: at(13, 0),
      end: at(14, 0),
      importance: "ordinary",
      locked: false,
    }],
    wish: "改一页",
  });
  assert.equal(ordinary.window?.start, at(14, 12));
  const important = planDay({
    now: at(14, 0),
    until: at(16, 0),
    blocks: [{
      id: "meeting",
      label: "会",
      start: at(13, 0),
      end: at(14, 0),
      importance: "important",
      locked: false,
    }],
    wish: "改一页",
  });
  assert.equal(important.window?.start, at(14, 18));
});

test("没有空档或没写事情时不编造一步", () => {
  const full = planDay({
    now: at(14, 0),
    until: at(15, 0),
    blocks: [{
      id: "busy",
      label: "满了",
      start: at(14, 0),
      end: at(15, 0),
      importance: "ordinary",
      locked: true,
    }],
    wish: "再写一点",
  });
  assert.equal(full.ok, false);
  assert.equal(full.step, null);
  assert.equal(full.reason, "现在到守时点之间没有空档。");
  const empty = planDay({ now: at(14, 0), until: at(18, 0), blocks: [], wish: "  " });
  assert.equal(empty.step, null);
  assert.equal(empty.reason, "先写最想做的一件事。");
});
