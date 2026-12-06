import assert from "node:assert/strict";
import { test } from "node:test";
import { demoProposal, fallbackProposal, shouldUseDemoScript } from "./ai-proposals";
import { parseModelPayload } from "../../shared/validators";
import type { ProposeStepInput } from "../../shared/types";

const startInput: ProposeStepInput = {
  requestId: "1",
  taskTitle: "课堂汇报 PPT",
  userMessage: "我要做课堂汇报 PPT，但一直没开始。",
  mode: "start",
};

test("没有密钥时，课堂汇报走第 7 节演示", () => {
  assert.equal(shouldUseDemoScript(startInput, { apiKey: "", demoMode: false }), true);
  assert.equal(shouldUseDemoScript(startInput, { apiKey: "secret", demoMode: false }), false);
  assert.equal(
    shouldUseDemoScript({ ...startInput, taskTitle: "背单词", userMessage: "背单词" }, { apiKey: "", demoMode: true }),
    true,
  );
});

test("演示回放覆盖开始、再小一点和完成后的下一步", () => {
  const first = demoProposal(startInput);
  assert.equal(first.message, "先写一句：这次你最想让同学记住什么？");
  assert.equal(first.nextStep, first.message);

  const smaller = demoProposal({ ...startInput, mode: "shrink", currentStep: first.nextStep, userMessage: "再小一点" });
  assert.equal(smaller.message, "那先告诉我汇报主题，我们一起起个头。");
  assert.equal(smaller.nextStep, "写下汇报主题和一个核心观点。");

  const again = demoProposal(
    { ...startInput, mode: "shrink", currentStep: smaller.nextStep, userMessage: "再小一点" },
    1,
  );
  assert.equal(again.source, "fallback");
  assert.match(again.nextStep, /只做这一句|只用一句话/);

  const next = demoProposal({
    ...startInput,
    mode: "start",
    currentStep: smaller.nextStep,
    userMessage: `我完成了：${smaller.nextStep}`,
  });
  assert.equal(next.nextStep, "列出三个小标题。");
  assert.match(next.message, /你完成了/);
});

test("拒绝、受挫和换方法不走课堂汇报演示", () => {
  assert.equal(shouldUseDemoScript({ ...startInput, intent: "support" }, { apiKey: "", demoMode: true }), false);
  assert.equal(shouldUseDemoScript({ ...startInput, intent: "refuse" }, { apiKey: "", demoMode: false }), false);
  assert.equal(shouldUseDemoScript({ ...startInput, intent: "explain" }, { apiKey: "", demoMode: false }), false);
  assert.equal(
    shouldUseDemoScript({ ...startInput, mode: "shrink", intent: "shrink", userMessage: "再小一点" }, { apiKey: "", demoMode: false }),
    true,
  );
});

test("缺知识的本地建议不会伪装成再缩小", () => {
  const result = fallbackProposal({ ...startInput, taskTitle: "读书", userMessage: "我不会这个概念", intent: "explain" });
  assert.equal(result.source, "fallback");
  assert.match(result.nextStep, /还不懂/);
  assert.doesNotMatch(result.message, /范围再收一点/);
});

test("卡住时的兜底会用上用户刚说的困难", () => {
  const result = fallbackProposal({
    requestId: "2",
    taskTitle: "读书笔记",
    currentStep: "写出三个标题",
    userMessage: "不知道标题怎么起",
    mode: "unstick",
  });
  assert.match(result.nextStep, /不知道标题怎么起/);
  assert.equal(result.source, "fallback");
});

test("能从包裹着说明的文本里取出模型 JSON", () => {
  const parsed = parseModelPayload('好的\n{"message":"先写标题","nextStep":"写下三个小标题","suggestedAction":"continue"}');
  assert.equal(parsed.nextStep, "写下三个小标题");
});
