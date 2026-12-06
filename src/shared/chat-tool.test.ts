import assert from "node:assert/strict";
import { test } from "node:test";
import { readChatTool } from "./chat-tool";

test("未知工具、20 分钟和空提醒都读不到调用", () => {
  assert.equal(readChatTool("不是 JSON"), null);
  assert.equal(readChatTool(JSON.stringify({ tool: "dance", args: {}, message: "已经开始计时" })), null);
  assert.equal(readChatTool(JSON.stringify({ tool: "startTimer", args: { minutes: 20 }, message: "已经开始计时" })), null);
  assert.equal(readChatTool(JSON.stringify({
    tool: "createReminder",
    args: { kind: "return", purpose: "   ", eventAt: "2026-12-06T15:30:00.000Z" },
    message: "我会提醒你",
  })), null);
});

test("说已经开始计时但工具不是计时，不会变成计时调用", () => {
  const reply = readChatTool(JSON.stringify({ tool: "reply", args: {}, message: "已经开始计时" }));
  assert.equal(reply?.tool, "reply");
  const started = readChatTool(JSON.stringify({ tool: "startTimer", args: { minutes: "10" }, message: "" }));
  assert.equal(started?.tool, "startTimer");
  if (started?.tool === "startTimer") assert.equal(started.args.minutes, 10);
});

test("判断不清时至少要有两项合法候选", () => {
  assert.equal(readChatTool(JSON.stringify({
    tool: "choose",
    message: "你是想做哪一件？",
    args: { options: [{ tool: "startTimer", args: { minutes: 5 }, label: "先做 5 分钟" }] },
  })), null);
  assert.equal(readChatTool(JSON.stringify({
    tool: "choose",
    message: "你是想做哪一件？",
    args: {
      options: [
        { tool: "unknown", args: {}, label: "随便" },
        { tool: "startTimer", args: { minutes: 20 }, label: "计时 20 分钟" },
      ],
    },
  })), null);
  const choice = readChatTool(JSON.stringify({
    tool: "choose",
    message: "你是想做哪一件？",
    args: {
      options: [
        { tool: "startTimer", args: { minutes: 5 }, label: "先做 5 分钟" },
        { tool: "planDay", args: { wish: "写汇报" }, label: "今天怎么排" },
        { tool: "reply", args: {}, label: "只是聊聊" },
      ],
    },
  }));
  assert.equal(choice?.tool, "choose");
  if (choice?.tool !== "choose") return;
  assert.deepEqual(choice.options.map((item) => item.label), ["先做 5 分钟", "今天怎么排"]);
});
