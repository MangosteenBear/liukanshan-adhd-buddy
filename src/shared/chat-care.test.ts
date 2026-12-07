import assert from "node:assert/strict";
import { test } from "node:test";
import { shouldAutoWelcome, welcomeFor } from "./chat-care";
import { createDefaultPetSettings } from "./types";
import { createTask } from "./task";

test("开场保留已确认步骤，完成的旧任务不催继续", () => {
  const task = createTask("math", "复习高数", "圈出已知条件", "2026-12-06T00:00:00Z");
  assert.equal(welcomeFor(task).step, task.currentStep);
  assert.equal(welcomeFor({ ...task, status: "paused" }).step, task.currentStep);
  assert.equal(welcomeFor({ ...task, status: "completed" }).step, null);
  assert.equal(welcomeFor(null).step, null);
  assert.equal(welcomeFor({ ...task, currentStep: " " }).step, null);
});

test("主动问候尊重隐藏、勿扰和安静偏好", () => {
  const settings = createDefaultPetSettings();
  assert.equal(shouldAutoWelcome(settings), true);
  assert.equal(shouldAutoWelcome({ ...settings, hidden: true }), false);
  assert.equal(shouldAutoWelcome({ ...settings, doNotDisturb: true }), false);
  assert.equal(shouldAutoWelcome({ ...settings, companion: "quiet" }), false);
});
