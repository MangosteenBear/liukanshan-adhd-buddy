import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ACTIVITY_MS,
  activityChoices,
  activityDone,
  activityPose,
  requestActivity,
} from "./activity";

test("玩耍进行中再点是退出，不能排下一轮", () => {
  const started = requestActivity(null, "play", 1_000, true);
  assert.equal(started.action, "start");
  if (started.action !== "start") return;
  const again = requestActivity(started.activity, "play", 2_000, false);
  assert.equal(again.action, "exit");
  const other = requestActivity(started.activity, "stretch", 2_000, false);
  assert.equal(other.action, "exit");
});

test("伸展和看远处在专注计时中不能开始，结束后不恢复计时", () => {
  assert.equal(requestActivity(null, "stretch", 0, true).action, "refuse");
  assert.equal(requestActivity(null, "look", 0, true).action, "refuse");
  const started = requestActivity(null, "look", 0, false);
  assert.equal(started.action, "start");
  assert.equal(activityPose("play"), "play");
  assert.equal(activityPose("stretch"), "stretch");
  assert.equal(activityPose("look"), "stretch");
  assert.equal(activityDone(0, ACTIVITY_MS - 1), false);
  assert.equal(activityDone(0, ACTIVITY_MS), true);
  const withTask = activityChoices(true);
  assert.equal(withTask.resumeTimer, false);
  assert.deepEqual(withTask.choices, ["回到刚才一步", "继续休息"]);
  assert.deepEqual(activityChoices(false).choices, []);
});
