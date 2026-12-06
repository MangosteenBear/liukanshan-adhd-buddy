import assert from "node:assert/strict";
import { test } from "node:test";
import { createInitialAppState } from "./types";
import {
  addParkedNote,
  completeStep,
  confirmStep,
  createTask,
  normalize,
  pauseTask,
  removeParkedNote,
  resumeSummary,
  sameTaskMachine,
  upsertTask,
  withNote,
} from "./task";
import { readAppState } from "./validators";

const now = "2026-12-05T00:00:00.000Z";

test("课堂汇报暂停后能拼出恢复说明", () => {
  let task = createTask("ppt", "课堂汇报 PPT", "写下汇报主题和一个核心观点。", now);
  task = completeStep(task, now);
  task = confirmStep(task, "列出三个小标题。", now);
  task = pauseTask(task, now);

  assert.equal(task.status, "paused");
  assert.deepEqual(task.completedSteps, ["写下汇报主题和一个核心观点。"]);
  assert.equal(task.currentStep, "列出三个小标题。");
  assert.equal(resumeSummary(task), "上次完成了写下汇报主题和一个核心观点。下一步是列出三个小标题。");
});

test("保存时按当前任务纠正角色状态，并只保留最近任务", () => {
  const tasks = Array.from({ length: 10 }, (_item, index) =>
    createTask(`id-${index}`, `任务${index}`, "写一句", now),
  );
  const state = normalize({
    ...createInitialAppState(),
    activeTaskId: "id-0",
    tasks,
    buddyState: "idle",
    updatedAt: now,
  });

  assert.equal(state.tasks.length, 8);
  assert.equal(state.buddyState, "working");
  assert.equal(state.activeTaskId, "id-0");
});

test("暂停时留下书签，旧存档没有书签也能读取", () => {
  let task = withNote(createTask("a", "读书", "读一页", now), "不知道从哪段开始", now);
  task = completeStep(task, now);
  task = confirmStep(task, "读下一段", now);
  task = pauseTask(task, now);
  assert.equal(task.bookmark?.done, "读一页");
  assert.equal(task.bookmark?.difficulty, "不知道从哪段开始");
  assert.equal(task.bookmark?.nextAction, "读下一段");
  assert.equal(resumeSummary(task), "上次完成了读一页。下一步是读下一段。");

  const legacy = readAppState(JSON.stringify({
    schemaVersion: 1,
    activeTaskId: "a",
    tasks: [{
      id: "a",
      title: "读书",
      status: "paused",
      currentStep: "读一页",
      completedSteps: [],
      createdAt: now,
      updatedAt: now,
    }],
    buddyState: "idle",
    updatedAt: now,
  }));
  assert.equal(legacy?.tasks[0]?.bookmark, undefined);
  assert.equal(legacy?.tasks[0]?.currentStep, "读一页");
  assert.equal(legacy?.notes, undefined);
});

test("记下念头不改当前任务，超过二十条丢掉最早的", () => {
  const task = createTask("ppt", "课堂汇报 PPT", "列出三个小标题。", now);
  let state = normalize({
    ...createInitialAppState(),
    activeTaskId: task.id,
    tasks: [task],
    updatedAt: now,
  });
  for (let index = 0; index < 21; index += 1) {
    state = addParkedNote(state, { id: `n${index}`, text: ` 念头${index} `, createdAt: now });
  }

  assert.equal(state.activeTaskId, "ppt");
  assert.equal(state.tasks[0]?.status, "active");
  assert.equal(state.tasks[0]?.currentStep, "列出三个小标题。");
  assert.equal(state.notes?.length, 20);
  assert.equal(state.notes?.[0]?.text, "念头20");
  assert.equal(state.notes?.some((note) => note.id === "n0"), false);
  assert.equal(sameTaskMachine(state, { ...state, notes: [] }), true);

  const removed = removeParkedNote(state, "n20", now);
  assert.equal(removed.notes?.[0]?.id, "n19");
  assert.equal(removed.activeTaskId, "ppt");
  assert.equal(removed.tasks[0]?.currentStep, "列出三个小标题。");
  assert.equal(sameTaskMachine(state, { ...state, tasks: [{ ...task, currentStep: "另一句" }] }), false);

  const saved = readAppState(JSON.stringify(state));
  assert.equal(saved?.notes?.length, 20);
  assert.equal(saved?.activeTaskId, "ppt");

  const kept = upsertTask(state, state.tasks[0]!, now);
  assert.equal(kept.notes?.length, 20);
  assert.equal(kept.tasks[0]?.currentStep, "列出三个小标题。");
});

test("损坏存档不会被当成有效进度", () => {
  assert.equal(readAppState("{"), null);
  assert.equal(readAppState(JSON.stringify({ schemaVersion: 2 })), null);
});
