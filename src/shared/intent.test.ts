import assert from "node:assert/strict";
import { test } from "node:test";
import { poseFor, shouldHoldTimer } from "./interaction";
import { classifyIntent, rejectionAfter } from "./intent";

const fresh = { explicitRejections: 0, hasBookmark: false };
const marked = { explicitRejections: 0, hasBookmark: true };

test("明确拒绝和受挫优先于缩小", () => {
  assert.equal(classifyIntent("不想做", fresh), "refuse");
  assert.equal(classifyIntent("好烦，什么都不想碰", fresh), "support");
  assert.equal(classifyIntent("不想做，这个太大了", fresh), "shrink");
});

test("同一句做不了会按原因换帮助", () => {
  assert.equal(classifyIntent("做不了", fresh), "clarify");
  assert.equal(classifyIntent("做不了，我不会", fresh), "explain");
  assert.equal(classifyIntent("做不了，没有材料", fresh), "prepare");
  assert.equal(classifyIntent("做不了，范围太大", fresh), "shrink");
  assert.equal(classifyIntent("怕写不完美", fresh), "draft");
});

test("不知道做什么和事情太多各走一条，不抢书签", () => {
  assert.equal(classifyIntent("不知道做什么", marked), "clarify");
  assert.equal(classifyIntent("脑子里太多事", marked), "tooMany");
  assert.equal(classifyIntent("继续上次", marked), "resume");
  assert.equal(classifyIntent("继续上次，但是我不会", marked), "explain");
  assert.equal(classifyIntent("继续上次", fresh), "auto");
});

test("没回应不计拒绝，第二次明确拒绝才换方法", () => {
  assert.equal(rejectionAfter(0, "ignore"), 0);
  assert.equal(rejectionAfter(1, "accept"), 0);
  const once = rejectionAfter(0, "explicit-reject");
  assert.equal(once, 1);
  assert.equal(classifyIntent("不要这个", { explicitRejections: 0, hasBookmark: true }), "refuse");
  assert.equal(classifyIntent("不要这个", { explicitRejections: once, hasBookmark: true }), "alternative");
});

test("只有求助会暂停计时，合书只在保存成功后出现", () => {
  assert.equal(shouldHoldTimer("help"), true);
  assert.equal(shouldHoldTimer("pet"), false);
  assert.equal(shouldHoldTimer("quiet"), false);
  assert.equal(shouldHoldTimer("words"), false);
  assert.equal(shouldHoldTimer("support"), false);
  assert.equal(poseFor({ interaction: "ambient", acknowledging: true, lookingUp: false, savedClose: false }), "ack");
  assert.equal(poseFor({ interaction: "closing", acknowledging: false, lookingUp: false, savedClose: false }), "read");
  assert.equal(poseFor({ interaction: "closing", acknowledging: false, lookingUp: false, savedClose: true }), "closeBook");
  assert.equal(poseFor({ interaction: "accompanying", acknowledging: false, lookingUp: false, savedClose: false }), "read");
});
