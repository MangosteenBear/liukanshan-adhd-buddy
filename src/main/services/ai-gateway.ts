import { buildMessages } from "./task-decomposer/planner";
import { readChatTool, type ChatRouteInput, type ChatTool } from "../../shared/chat-tool";
import type { AiStepResult, ProposeStepInput } from "../../shared/types";
import { parseModelPayload } from "../../shared/validators";
import { loadAiConfig, type AiConfig } from "./ai-config";
import { shouldAskModel } from "../../shared/intent";
import { demoProposal, fallbackProposal, isDemoTask, presentProposal, shouldUseDemoScript } from "./ai-proposals";

const REQUEST_TIMEOUT_MS = 15_000;
const shrinkCounts = new Map<string, number>();

async function postChat(config: AiConfig, body: Record<string, unknown>, signal: AbortSignal): Promise<Response> {
  const base = config.baseUrl.replace(/\/$/, "");
  return fetch(`${base}/chat/completions`, {
    method: "POST",
    signal,
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

async function requestModel(input: ProposeStepInput, config: AiConfig): Promise<AiStepResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const messages = buildMessages(input);
    const baseBody = { model: config.model, temperature: 0.4, messages };
    let response = await postChat(
      config,
      { ...baseBody, response_format: { type: "json_object" } },
      controller.signal,
    );
    if (response.status === 400) response = await postChat(config, baseBody, controller.signal);
    if (!response.ok) throw new Error(`接口状态 ${response.status}`);
    const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = payload.choices?.[0]?.message?.content ?? "";
    const parsed = parseModelPayload(content);
    return presentProposal(
      {
        requestId: input.requestId,
        message: parsed.message,
        nextStep: parsed.nextStep,
        suggestedAction: parsed.suggestedAction,
        source: "model",
      },
      input,
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function createProposal(input: ProposeStepInput, config: AiConfig = loadAiConfig()): Promise<AiStepResult> {
  if (!shouldAskModel(input.intent ?? "auto")) return presentProposal(fallbackProposal(input), input);
  if (shouldUseDemoScript(input, config)) {
    const count = input.mode === "shrink" ? (shrinkCounts.get(input.taskTitle) ?? 0) : 0;
    if (input.mode === "shrink") shrinkCounts.set(input.taskTitle, count + 1);
    return presentProposal(demoProposal(input, count), input);
  }
  if (!config.apiKey) return presentProposal(fallbackProposal(input), input);
  try {
    return await requestModel(input, config);
  } catch (error) {
    console.error("[buddy] 模型请求失败:", error instanceof Error ? error.message : "未知错误");
    if (isDemoTask(input)) return presentProposal(demoProposal(input, 0), input);
    return presentProposal(fallbackProposal(input), input);
  }
}

const ROUTE_PROMPT = [
  "你是刘看山，负责判断用户这句话要调用哪一个已有功能。",
  "只返回 JSON，对象包含 tool、args、message。",
  "tool 只能是 reply、startTimer、pauseTimer、resumeTimer、endTimer、extendTimer、breakTimer、planDay、confirmPlan、parkNote、createReminder、play、stretch、look、pauseTask、continueTask、completeStep、shrinkStep、choose。",
  "startTimer 的 args.minutes 只能是 5、10 或 15。",
  "planDay 的 args.wish 是想做的事。parkNote 的 args.text 是要记下的句子。",
  "createReminder 的 args 包含 kind（return 或 departure）、purpose、eventAt。出发可带 leadMinutes。eventAt 用本地时间 HH:mm。",
  "拿不准时 tool 必须是 choose，args.options 给出最可能的 2 到 4 项，每项含 tool、args 和 label。不要猜一个会改计时、提醒或任务的工具。",
  "message 只是一句短回复。不要宣称已经保存、已经计时或已经创建提醒。",
].join("\n");

function demoRoute(input: ChatRouteInput): ChatTool | null {
  if (!isDemoTask({
    requestId: "route",
    taskTitle: input.taskTitle,
    currentStep: input.currentStep,
    userMessage: input.text,
    mode: "start",
  })) return null;
  return { tool: "reply", args: {}, message: "" };
}

export async function routeChat(input: ChatRouteInput, config: AiConfig = loadAiConfig()): Promise<ChatTool | null> {
  const text = input.text.trim();
  if (!text) return null;
  if (!config.apiKey) return demoRoute(input);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const messages = [
      { role: "system", content: ROUTE_PROMPT },
      {
        role: "user",
        content: [
          `任务：${input.taskTitle.trim() || "还没有"}`,
          `当前步骤：${input.currentStep.trim() || "还没有"}`,
          `专注计时进行中：${input.focusRunning ? "是" : "否"}`,
          `用户说：${text}`,
        ].join("\n"),
      },
    ];
    const baseBody = { model: config.model, temperature: 0.2, messages };
    let response = await postChat(
      config,
      { ...baseBody, response_format: { type: "json_object" } },
      controller.signal,
    );
    if (response.status === 400) response = await postChat(config, baseBody, controller.signal);
    if (!response.ok) throw new Error(`接口状态 ${response.status}`);
    const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = payload.choices?.[0]?.message?.content ?? "";
    return readChatTool(content);
  } catch (error) {
    console.error("[buddy] 功能判断失败:", error instanceof Error ? error.message : "未知错误");
    return demoRoute(input);
  } finally {
    clearTimeout(timer);
  }
}

export { fallbackProposal };
