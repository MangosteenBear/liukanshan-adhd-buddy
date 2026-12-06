import assert from "node:assert/strict";
import { test } from "node:test";
import { ambientAllowed, nextAmbientPose, type AmbientContext } from "./ambient";
import { readPetSettings } from "./validators";

const open: AmbientContext = {
  interaction: "ambient",
  focusRunning: false,
  quietCompanion: false,
  reduceMotion: false,
  systemStill: false,
  doNotDisturb: false,
  hidden: false,
  engaged: false,
};

test("只有自在或休息、且没有抑制时才换生活动作", () => {
  assert.equal(ambientAllowed(open), true);
  assert.equal(ambientAllowed({ ...open, interaction: "resting" }), true);
  assert.equal(ambientAllowed({ ...open, interaction: "accompanying" }), false);
  assert.equal(ambientAllowed({ ...open, focusRunning: true }), false);
  assert.equal(ambientAllowed({ ...open, quietCompanion: true }), false);
  assert.equal(ambientAllowed({ ...open, reduceMotion: true }), false);
  assert.equal(ambientAllowed({ ...open, systemStill: true }), false);
  assert.equal(ambientAllowed({ ...open, doNotDisturb: true }), false);
  assert.equal(ambientAllowed({ ...open, hidden: true }), false);
  assert.equal(ambientAllowed({ ...open, engaged: true }), false);
});

test("生活动作按看书、画画、整理背包、静坐循环", () => {
  assert.equal(nextAmbientPose(null), "read");
  assert.equal(nextAmbientPose("read"), "draw");
  assert.equal(nextAmbientPose("draw"), "pack");
  assert.equal(nextAmbientPose("pack"), "sit");
  assert.equal(nextAmbientPose("sit"), "read");
});

test("旧设置没有陪伴方式时按约定提醒", () => {
  const parsed = readPetSettings({ reduceMotion: false, doNotDisturb: false, hidden: false });
  assert.equal(parsed?.companion, "arranged");
  assert.equal(readPetSettings({ reduceMotion: false, doNotDisturb: false, hidden: false, companion: "quiet" })?.companion, "quiet");
});
