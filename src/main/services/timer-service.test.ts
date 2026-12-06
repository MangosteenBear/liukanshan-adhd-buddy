import { test } from "node:test";
import assert from "node:assert/strict";
import { TimerService } from "./timer-service";
import type { TimerSnapshot, TimerUpdate } from "../../shared/timer";
import type { AppState } from "../../shared/types";

class FakeClock {
  value = 10_000;
  wallValue = 1_700_000_000_000;
  uptimeValue = 500_000;
  now = () => this.value;
  wall = () => this.wallValue;
  uptimeMs = () => this.uptimeValue;
  advance(ms: number) {
    this.value += ms;
    this.wallValue += ms;
    this.uptimeValue += ms;
  }
}

class MemoryStorage {
  snapshot: TimerSnapshot | null = null;
  load() { return this.snapshot; }
  save(snapshot: TimerSnapshot | null) { this.snapshot = snapshot; }
}

function state(status: "active" | "paused" = "active"): AppState {
  return {
    schemaVersion: 1,
    activeTaskId: "task-1",
    buddyState: status === "paused" ? "paused" : "working",
    updatedAt: new Date().toISOString(),
    tasks: [{
      id: "task-1",
      title: "课堂汇报 PPT",
      status,
      currentStep: "写下汇报主题",
      stepId: "step-1",
      completedSteps: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }],
  };
}

function service(storage = new MemoryStorage(), clock = new FakeClock()) {
  const updates: TimerUpdate[] = [];
  return { timer: new TimerService(storage, (update) => updates.push(update), clock), storage, clock, updates };
}

test("专注计时支持暂停、继续和到点待处理", () => {
  const { timer, clock } = service();
  const current = state();
  const step = { taskId: "task-1", stepId: "step-1" } as const;

  timer.command({ type: "start", step, minutes: 5 }, current);
  const sessionId = timer.read().session?.id;
  assert.ok(sessionId);
  clock.advance(30_000);
  timer.command({ type: "pause", sessionId }, current);
  assert.equal(timer.read().session?.status, "paused");
  assert.equal(timer.read().session?.remainingMs, 270_000);
  timer.command({ type: "resume", sessionId }, current);
  clock.advance(270_000);
  timer.tick();
  assert.equal(timer.read().session?.status, "elapsed");
  assert.equal(timer.read().session?.remainingMs, 0);
});

test("重复开始不会创建并行会话，加时只允许在到点后进行", () => {
  const { timer, clock } = service();
  const current = state();
  const step = { taskId: "task-1", stepId: "step-1" } as const;
  timer.command({ type: "start", step, minutes: 5 }, current);
  const first = timer.read().session?.id;
  timer.command({ type: "start", step, minutes: 15 }, current);
  assert.equal(timer.read().session?.id, first);
  timer.command({ type: "extend", sessionId: first! }, current);
  assert.equal(timer.read().session?.durationMs, 300_000);
  clock.advance(300_000);
  timer.tick();
  timer.command({ type: "extend", sessionId: first! }, current);
  assert.notEqual(timer.read().session?.id, first);
  assert.equal(timer.read().session?.durationMs, 300_000);
});

test("重启只恢复最近的运行快照，并把它置为暂停", () => {
  const storage = new MemoryStorage();
  const clock = new FakeClock();
  storage.snapshot = {
    version: 1,
    savedAt: clock.wallValue - 5_000,
    uptimeMs: clock.uptimeValue - 5_000,
    session: {
      id: "session-1",
      step: { taskId: "task-1", stepId: "step-1" },
      phase: "focus",
      status: "running",
      durationMs: 300_000,
      remainingMs: 295_000,
    },
  };
  const { timer } = service(storage, clock);
  timer.restore(state());
  assert.equal(timer.read().session?.status, "paused");
  assert.equal(timer.read().notice, "restored");

  clock.advance(20_000);
  const staleStorage = new MemoryStorage();
  staleStorage.snapshot = {
    ...storage.snapshot!,
    session: { ...storage.snapshot!.session, status: "running" },
    savedAt: clock.wallValue - 20_000,
    uptimeMs: clock.uptimeValue - 20_000,
  };
  const stale = service(staleStorage, clock);
  stale.timer.restore(state());
  assert.equal(stale.timer.read().session, null);
  assert.equal(stale.timer.read().notice, "discarded");
});

test("到点后可以进入三分钟休息，休息结束不自动开始专注", () => {
  const { timer, clock } = service();
  const current = state();
  const step = { taskId: "task-1", stepId: "step-1" } as const;
  timer.command({ type: "start", step, minutes: 5 }, current);
  const sessionId = timer.read().session?.id;
  clock.advance(300_000);
  timer.tick();
  timer.command({ type: "break", sessionId: sessionId! }, current);
  const breakId = timer.read().session?.id;
  assert.equal(timer.read().session?.phase, "break");
  clock.advance(180_000);
  timer.tick();
  assert.equal(timer.read().session, null);
  assert.equal(timer.read().notice, "break-ended");
  assert.notEqual(breakId, sessionId);
});

test("切换到不同步骤后，旧会话不能继续", () => {
  const { timer } = service();
  const current = state();
  const step = { taskId: "task-1", stepId: "step-1" } as const;
  timer.command({ type: "start", step, minutes: 5 }, current);
  const sessionId = timer.read().session?.id;
  const next = { ...current, tasks: [{ ...current.tasks[0], stepId: "step-2", currentStep: "列出三个小标题" }] };
  timer.command({ type: "pause", sessionId: sessionId! }, next);
  assert.equal(timer.read().session?.status, "running");
});

test("任务保存失败时计时保持暂停，并保留剩余时间", async () => {
  const { timer, clock } = service();
  const current = state();
  const step = { taskId: "task-1", stepId: "step-1" } as const;
  timer.command({ type: "start", step, minutes: 5 }, current);
  clock.advance(30_000);
  await assert.rejects(() => timer.saveTaskChange(
    current,
    async () => { throw new Error("disk full"); },
    () => undefined,
  ));
  assert.equal(timer.read().session?.status, "paused");
  assert.equal(timer.read().session?.remainingMs, 270_000);
});
