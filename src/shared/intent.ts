import type { HelpIntent } from "./types";

export interface IntentContext {
  explicitRejections: number;
  hasBookmark: boolean;
}

const refusePattern = /不想做|不要了|别催|别劝|拒绝|不做了|算了|不合适|不要这个|不是这个/;
const supportPattern = /好烦|烦死|受挫|自责|我很差|好累|难受|讨厌自己/;
const resumePattern = /接着做|继续上次|恢复上次|回到刚才|接着上次|继续这一步/;
const clarifyPattern = /不知道做什么|不知道干嘛|不知道干什么|不知道要做什么/;
const tooManyPattern = /脑子里太多|太多事|太乱|好多事|脑子乱/;
const explainPattern = /不会|不懂|没学过|不明白|缺知识/;
const preparePattern = /没有材料|缺材料|缺资料|找不到|没有书|没有工具/;
const shrinkPattern = /太大|太难开始|开始不了|启动不了|范围太大|动作太大/;
const draftPattern = /完美|必须很好|怕写不好|写不完美|不够好/;
const unclearPattern = /做不了|卡住/;

function reasonIntent(text: string): HelpIntent {
  if (explainPattern.test(text)) return "explain";
  if (preparePattern.test(text)) return "prepare";
  if (draftPattern.test(text)) return "draft";
  if (shrinkPattern.test(text)) return "shrink";
  return "clarify";
}

function hasClearReason(text: string): boolean {
  return explainPattern.test(text) || preparePattern.test(text) || shrinkPattern.test(text) || draftPattern.test(text);
}

export function classifyIntent(message: string, context: IntentContext): HelpIntent {
  const text = message.trim();
  if (!text) return "auto";
  const refused = refusePattern.test(text);
  if (refused) {
    if (hasClearReason(text)) return reasonIntent(text);
    if (context.explicitRejections >= 1) return "alternative";
    return "refuse";
  }
  if (supportPattern.test(text)) return "support";
  if (hasClearReason(text)) return reasonIntent(text);
  if (clarifyPattern.test(text)) return "clarify";
  if (tooManyPattern.test(text)) return "tooMany";
  if (resumePattern.test(text) && context.hasBookmark && !unclearPattern.test(text)) return "resume";
  if (unclearPattern.test(text)) return "clarify";
  return "auto";
}

export function rejectionAfter(previous: number, event: "explicit-reject" | "accept" | "ignore"): number {
  if (event === "explicit-reject") return previous + 1;
  if (event === "accept") return 0;
  return previous;
}

export function shouldAskModel(intent: HelpIntent): boolean {
  return intent !== "refuse" && intent !== "support" && intent !== "resume";
}
