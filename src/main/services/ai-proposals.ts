import type { AiStepResult, ProposeStepInput } from "../../shared/types";

function clip(text: string, max: number): string {
  const value = text.replace(/\s+/g, " ").trim();
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}…`;
}

export function presentProposal(result: AiStepResult, input: ProposeStepInput): AiStepResult {
  const message = clip(result.message, 160);
  const nextStep = clip(result.nextStep, 80);
  if (!message || !nextStep) return fallbackProposal(input);
  return { ...result, message, nextStep };
}

export function isDemoTask(input: ProposeStepInput): boolean {
  return /课堂汇报|PPT|ppt/.test(`${input.taskTitle}\n${input.userMessage}`);
}

export function shouldUseDemoScript(input: ProposeStepInput, config: { apiKey: string; demoMode: boolean }): boolean {
  if (config.demoMode) return true;
  if (config.apiKey) return false;
  return isDemoTask(input);
}

export function fallbackProposal(input: ProposeStepInput): AiStepResult {
  const title = input.taskTitle.trim() || "这件事";
  const step = input.currentStep?.trim() || "";
  if (input.mode === "shrink") {
    return {
      requestId: input.requestId,
      message: "范围再收一点，只留最开头的一下。",
      nextStep: shrinkStepText(step || title),
      suggestedAction: "start",
      source: "fallback",
    };
  }
  if (input.mode === "unstick") {
    const note = input.userMessage.trim();
    return {
      requestId: input.requestId,
      message: "先放下卡住的部分，只做眼前这一小段。",
      nextStep: note ? `只写下和「${note}」有关的第一句。` : `把「${step || title}」写成第一句。`,
      suggestedAction: "continue",
      source: "fallback",
    };
  }
  if (step) {
    return {
      requestId: input.requestId,
      message: `你完成了：${step}`,
      nextStep: `为「${title}」写下下一个小标题。`,
      suggestedAction: "continue",
      source: "fallback",
    };
  }
  return {
    requestId: input.requestId,
    message: "先从一个很小的动作开始。",
    nextStep: `用一句话写下：${title}`,
    suggestedAction: "start",
    source: "fallback",
  };
}

function shrinkStepText(step: string): string {
  const cut = step.split(/[，。,；;]/)[0]?.trim() ?? step;
  if (cut && cut.length < step.length) return `只做这一句：${cut}`;
  return `只用一句话开始：${step}`;
}

export function demoProposal(input: ProposeStepInput, shrinkCount = 0): AiStepResult {
  if (input.mode === "shrink") {
    if (shrinkCount > 0) return fallbackProposal({ ...input, mode: "shrink" });
    return {
      requestId: input.requestId,
      message: "那先告诉我汇报主题，我们一起起个头。",
      nextStep: "写下汇报主题和一个核心观点。",
      suggestedAction: "start",
      source: "demo",
    };
  }
  if (input.mode === "unstick") {
    const note = input.userMessage.trim();
    return {
      requestId: input.requestId,
      message: note ? `先处理「${note}」这一点。` : "先把困难收成一个能写下来的句子。",
      nextStep: note ? `只写下和「${note}」有关的第一句。` : "只写出卡住处的第一句。",
      suggestedAction: "continue",
      source: "demo",
    };
  }
  if (!input.currentStep?.trim()) {
    return {
      requestId: input.requestId,
      message: "先写一句：这次你最想让同学记住什么？",
      nextStep: "先写一句：这次你最想让同学记住什么？",
      suggestedAction: "start",
      source: "demo",
    };
  }
  return {
    requestId: input.requestId,
    message: `你完成了：${input.currentStep.trim()}`,
    nextStep: "列出三个小标题。",
    suggestedAction: "continue",
    source: "demo",
  };
}
