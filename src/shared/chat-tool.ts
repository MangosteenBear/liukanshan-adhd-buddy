import { z } from "zod";

const minutesSchema = z.preprocess((value) => {
  if (typeof value === "string" && /^\d+$/.test(value.trim())) return Number(value.trim());
  return value;
}, z.union([z.literal(5), z.literal(10), z.literal(15)]));

const emptyArgs = z.object({}).passthrough().optional();

const reminderArgs = z.object({
  kind: z.enum(["return", "departure"]),
  purpose: z.string().trim().min(1).max(80),
  eventAt: z.string().trim().min(1),
  leadMinutes: z.number().int().min(0).max(180).optional(),
});

const actionSchemas = {
  reply: emptyArgs,
  startTimer: z.object({ minutes: minutesSchema }),
  pauseTimer: emptyArgs,
  resumeTimer: emptyArgs,
  endTimer: emptyArgs,
  extendTimer: emptyArgs,
  breakTimer: emptyArgs,
  planDay: z.object({ wish: z.string().trim().min(1) }),
  confirmPlan: emptyArgs,
  parkNote: z.object({ text: z.string().trim().min(1) }),
  createReminder: reminderArgs,
  play: emptyArgs,
  stretch: emptyArgs,
  look: emptyArgs,
  pauseTask: emptyArgs,
  continueTask: emptyArgs,
  completeStep: emptyArgs,
  shrinkStep: emptyArgs,
} as const;

export type ChatActionName = keyof typeof actionSchemas;

export type ChatAction = {
  [Name in ChatActionName]: {
    tool: Name;
    args: z.infer<(typeof actionSchemas)[Name]>;
  };
}[ChatActionName];

export interface ChatChoice {
  label: string;
  tool: ChatAction["tool"];
  args: ChatAction["args"];
}

export type ChatTool = (
  | (ChatAction & { message: string })
  | { tool: "choose"; message: string; options: ChatChoice[] }
) & { contextSummary?: string; replyKind?: ReplyKind; focus?: ChatFocus };

const REPLY_KINDS = ["question", "support", "action", "recap", "answer"] as const;
export type ReplyKind = (typeof REPLY_KINDS)[number];

export interface ChatFocus {
  action: string;
  stopWhen: string;
}

export function chatDisplayMessage(reply: ChatTool): string {
  if (!reply.focus) return reply.message;
  const start = reply.message.search(/(?:^|\n)\s*(?:现在只做(?:这一步)?|现在一步|当前一步|下一步)[：:]/u);
  return start < 0 ? reply.message : reply.message.slice(0, start).trim();
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
  kind?: ReplyKind;
}

export interface ChatMemory {
  taskId: string | null;
  history: ChatTurn[];
  contextSummary: string;
}

export function chatMemoryForTask(memory: ChatMemory, taskId: string | null): ChatMemory {
  return memory.taskId === taskId ? memory : { taskId, history: [], contextSummary: "" };
}

export function readChatContext(value: { history?: unknown; contextSummary?: unknown }) {
  const history: ChatTurn[] = [];
  if (Array.isArray(value.history)) {
    for (const item of value.history.slice(-24)) {
      if (!item || typeof item !== "object") continue;
      const { role, content, kind } = item as { role?: unknown; content?: unknown; kind?: unknown };
      if ((role === "user" || role === "assistant") && typeof content === "string" && content.trim()) {
        history.push({ role, content: content.trim().slice(0, 1600), ...(role === "assistant" && REPLY_KINDS.includes(kind as ReplyKind) ? { kind: kind as ReplyKind } : {}) });
      }
    }
  }
  return {
    history,
    contextSummary: typeof value.contextSummary === "string" ? value.contextSummary.trim().slice(0, 1200) : "",
  };
}

export function rememberChat(memory: ChatMemory, text: string, reply: ChatTool): ChatMemory {
  const content = [reply.message, ...(reply.focus ? [`未确认完成的建议：${reply.focus.action}；停止条件：${reply.focus.stopWhen}`] : [])].filter(Boolean).join("\n");
  return {
    taskId: memory.taskId,
    ...readChatContext({
      history: [...memory.history, { role: "user", content: text }, ...(content ? [{ role: "assistant", content, kind: reply.replyKind ?? (/[？?]/.test(reply.message) ? "question" : "answer") }] : [])],
      contextSummary: reply.contextSummary ?? memory.contextSummary,
    }),
  };
}

export function chatGuidance(input: Pick<ChatRouteInput, "history" | "contextSummary">) {
  const { history } = readChatContext(input);
  let questions = 0;
  for (const item of [...history].reverse()) {
    if (item.role !== "assistant") continue;
    if (item.kind !== "question" && (item.kind || !/[？?]/.test(item.content))) break;
    questions++;
  }
  let userTurns = 0;
  for (const item of [...history].reverse()) {
    if (item.role === "assistant" && item.kind === "recap") break;
    if (item.role === "user") userTurns++;
  }
  return { clarificationQuestionsLeft: Math.max(0, 2 - questions), recapDue: userTurns >= 3 };
}

export interface ChatRouteInput {
  text: string;
  taskTitle: string;
  currentStep: string;
  focusRunning: boolean;
  history?: ChatTurn[];
  contextSummary?: string;
  completedSteps?: string[];
}

export function readAction(tool: unknown, args: unknown): ChatAction | null {
  if (typeof tool !== "string" || !(tool in actionSchemas)) return null;
  const name = tool as ChatActionName;
  const parsed = actionSchemas[name].safeParse(args ?? {});
  if (!parsed.success) return null;
  return { tool: name, args: parsed.data } as ChatAction;
}

function readMessage(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function readChatTool(text: string): ChatTool | null {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  let payload: unknown;
  try {
    payload = JSON.parse(match[0]);
  } catch {
    return null;
  }
  if (!payload || typeof payload !== "object") return null;
  const record = payload as { tool?: unknown; args?: unknown; message?: unknown; contextSummary?: unknown; replyKind?: unknown; focus?: unknown };
  const message = readMessage(record.message);
  const kind = REPLY_KINDS.includes(record.replyKind as ReplyKind) ? record.replyKind as ReplyKind : undefined;
  const focus = record.tool === "reply" && (kind === "action" || kind === "recap")
    ? z.object({ action: z.string().trim().min(1).max(100), stopWhen: z.string().trim().min(1).max(80) })
      .refine((item) => !/各(?:圈|写|做|读|标|找)|每(?:题|章|份|个)/u.test(item.action)).safeParse(record.focus)
    : null;
  const context = {
    ...(typeof record.contextSummary === "string" ? { contextSummary: readChatContext(record).contextSummary } : {}),
    ...(kind ? { replyKind: kind } : {}),
    ...(focus?.success ? { focus: focus.data } : {}),
  };
  if (record.tool === "choose") {
    const raw = record.args && typeof record.args === "object"
      ? (record.args as { options?: unknown }).options
      : undefined;
    if (!Array.isArray(raw)) return null;
    const options: ChatChoice[] = [];
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      const option = item as { tool?: unknown; args?: unknown; label?: unknown };
      const action = readAction(option.tool, option.args);
      const label = typeof option.label === "string" ? option.label.trim() : "";
      if (!action || !label || action.tool === "reply") continue;
      if (options.some((item) => item.tool === action.tool && JSON.stringify(item.args) === JSON.stringify(action.args))) continue;
      options.push({ label, tool: action.tool, args: action.args });
      if (options.length === 2) break;
    }
    if (options.length < 2) return null;
    return { tool: "choose", message, options, ...context };
  }
  const action = readAction(record.tool, record.args);
  if (!action) return null;
  return { ...action, message, ...context };
}
