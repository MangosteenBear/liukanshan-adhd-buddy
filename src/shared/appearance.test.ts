import assert from "node:assert/strict";
import { test } from "node:test";
import { clipFor, type ClipName } from "./appearance";
import type { Pose } from "./types";

const poses: Pose[] = ["sit", "lookup", "read", "closeBook", "ack", "draw", "pack", "play", "stretch"];
const expected: Record<Pose, ClipName> = {
  sit: "idle",
  closeBook: "idle",
  lookup: "wave",
  ack: "wave",
  read: "computer",
  draw: "sway",
  pack: "sway",
  stretch: "sway",
  play: "dribble",
};

test("每个姿态都有画面，休息时的静坐改用瞌睡", () => {
  for (const pose of poses) {
    assert.equal(clipFor(pose, false), expected[pose]);
  }
  assert.equal(clipFor("sit", true), "doze");
  assert.equal(clipFor("lookup", true), "wave");
  assert.equal(clipFor("play", true), "dribble");
});
