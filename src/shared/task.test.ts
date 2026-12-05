import assert from "node:assert/strict";
import { test } from "node:test";
import { createInitialAppState } from "./types";
import {
  completeStep,
  confirmStep,
  createTask,
  normalize,
  pauseTask,
  resumeSummary,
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

test("损坏存档不会被当成有效进度", () => {
  assert.equal(readAppState("{"), null);
  assert.equal(readAppState(JSON.stringify({ schemaVersion: 2 })), null);
});
