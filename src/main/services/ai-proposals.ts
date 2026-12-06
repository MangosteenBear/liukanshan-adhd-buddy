import type { AiStepResult, HelpIntent, ProposeStepInput } from "../../shared/types";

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
  const intent = input.intent ?? "auto";
  if (intent !== "auto" && !(intent === "shrink" && input.mode === "shrink")) return false;
  if (config.demoMode) return true;
  if (config.apiKey) return false;
  return isDemoTask(input);
}

function localProposal(input: ProposeStepInput, message: string, nextStep: string, suggestedAction: AiStepResult["suggestedAction"] = "continue"): AiStepResult {
  return { requestId: input.requestId, message, nextStep, suggestedAction, source: "fallback" };
}

function intentProposal(input: ProposeStepInput, intent: HelpIntent): AiStepResult | null {
  const note = input.userMessage.trim();
  const title = input.taskTitle.trim() || "这件事";
  const step = input.currentStep?.trim() || "";
  if (intent === "explain") {
    return localProposal(input, "先把还不懂的地方收成一句。", note ? `用自己的话写下「${note}」里还不懂的那一句。` : "用自己的话写下你还不懂的那一句。");
  }
  if (intent === "prepare") {
    return localProposal(input, "条件还没齐，先不继续原来的动作。", "找出还缺的一样东西，或写下一个能替代的办法。");
  }
  if (intent === "draft") {
    return localProposal(input, "先留一个不完美的版本就够。", "用几句粗糙的话写下暂时够用的版本。");
  }
  if (intent === "alternative") {
    return localProposal(input, "刚才的办法先停，换一个更容易开始的方式。", "只和我一起写下第一句，不要求写完。");
  }
  if (intent === "tooMany") {
    return localProposal(input, "先只选一个起点，其他事先不动。", `只开始这一件：${note || title}`);
  }
  if (intent === "clarify") {
    return localProposal(input, "先只回答一个问题。", note ? `用一句话写下：${note}` : "用一句话写下你现在最关心的那一点。");
  }
  if (intent === "support" || intent === "refuse") {
    return localProposal(input, "可以先停在这里。", "先不开始也没关系。", "pause");
  }
  if (intent === "resume") {
    return localProposal(input, "书签还在，要不要接着做由你决定。", step || title);
  }
  return null;
}

export function fallbackProposal(input: ProposeStepInput): AiStepResult {
  const title = input.taskTitle.trim() || "这件事";
  const step = input.currentStep?.trim() || "";
  const intent = input.intent ?? "auto";
  const directed = intent === "auto" ? null : intentProposal(input, intent);
  if (directed) return directed;
  if (input.mode === "shrink" || intent === "shrink") {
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
