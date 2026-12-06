import { buildMessages } from "./task-decomposer/planner";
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

export { fallbackProposal };
