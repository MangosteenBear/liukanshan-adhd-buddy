import type { ProposeStepInput } from "./contract";

export type Blocker = "unknown" | "goal_unclear" | "overload" | "knowledge" | "resources" | "too_large" | "activation" | "distress" | "refusal" | "fatigue" | "perfectionism" | "boredom" | "distraction" | "transition";
export type HelpStrategy = "auto" | "clarify" | "prioritize" | "explain" | "prepare" | "shrink" | "draft" | "support" | "pause" | "alternative" | "capture" | "close" | "resume" | "next";

export interface ResumeBookmark {
  progress: string;
  nextAction: string;
  difficulty?: string;
}

export interface PlanningSession {
  taskKey: string;
  taskTitle: string;
  blocker: Blocker;
  lastStrategy: HelpStrategy | null;
  pendingProposalId: string | null;
  consecutiveRejections: number;
  consecutiveShrinkRejections: number;
  consecutiveUnresolvedClarifications: number;
  recentTurns: Array<{ role: "user" | "assistant"; text: string }>;
  recentCompletedSteps: string[];
  bookmark: ResumeBookmark | null;
  resumeRequested: boolean;
  contextRevision: number;
  blockerRevision: number;
  lastProposalRevision: number;
}

export type SessionEvent =
  | { type: "feedback"; text: string }
  | { type: "blocker_reported"; blocker: Blocker }
  | { type: "proposal_shown"; strategy: HelpStrategy; message: string; nextStep: string; proposalId?: string; contextRevision?: number }
  | { type: "proposal_rejected"; proposalId?: string; contextRevision?: number }
  | { type: "clarification_unresolved"; proposalId?: string; contextRevision?: number }
  | { type: "proposal_accepted"; proposalId?: string; contextRevision?: number }
  | { type: "step_completed"; step: string }
  | { type: "bookmark_saved"; bookmark: ResumeBookmark }
  | { type: "companion_requested"; mode: "quiet" | "listen" }
  | { type: "resume_requested" };

function short(text: string): string {
  return text.trim().slice(0, 400);
}

export function createPlanningSession(taskKey: string, taskTitle: string): PlanningSession {
  if (!taskKey.trim() || !taskTitle.trim()) throw new Error("会话需要任务标识和标题");
  return {
    taskKey,
    taskTitle: taskTitle.trim(),
    blocker: "unknown",
    lastStrategy: null,
    pendingProposalId: null,
    consecutiveRejections: 0,
    consecutiveShrinkRejections: 0,
    consecutiveUnresolvedClarifications: 0,
    recentTurns: [],
    recentCompletedSteps: [],
    bookmark: null,
    resumeRequested: false,
    contextRevision: 0,
    blockerRevision: 0,
    lastProposalRevision: -1,
  };
}

export function updatePlanningSession(session: PlanningSession, event: SessionEvent): PlanningSession {
  const next: PlanningSession = {
    ...session,
    recentTurns: session.recentTurns.map((turn) => ({ ...turn })),
    recentCompletedSteps: [...session.recentCompletedSteps],
    bookmark: session.bookmark ? { ...session.bookmark } : null,
  };
  switch (event.type) {
    case "feedback":
      if (short(event.text)) {
        next.recentTurns.push({ role: "user", text: short(event.text) });
        next.contextRevision += 1;
        next.blocker = "unknown";
        next.blockerRevision = next.contextRevision;
        next.resumeRequested = false;
        next.lastStrategy = null;
        next.pendingProposalId = null;
      }
      break;
    case "blocker_reported":
      next.contextRevision += 1;
      next.blocker = event.blocker;
      next.blockerRevision = next.contextRevision;
      next.lastStrategy = null;
      next.pendingProposalId = null;
      next.resumeRequested = false;
      if (event.blocker !== "unknown" && event.blocker !== "goal_unclear") next.consecutiveUnresolvedClarifications = 0;
      break;
    case "proposal_shown":
      if (event.contextRevision !== undefined && (!Number.isSafeInteger(event.contextRevision) || event.contextRevision !== next.contextRevision)) {
        throw new Error("建议对应的上下文已过期");
      }
      if (event.contextRevision !== undefined && event.contextRevision <= next.lastProposalRevision) {
        throw new Error("同一请求上下文已展示过结果");
      }
      if (event.proposalId !== undefined && (!event.proposalId.trim() || event.proposalId !== event.proposalId.trim())) {
        throw new Error("建议ID不能为空或包含首尾空白");
      }
      next.lastStrategy = event.strategy;
      next.pendingProposalId = event.proposalId ?? null;
      next.lastProposalRevision = next.contextRevision;
      next.resumeRequested = false;
      next.recentTurns.push({ role: "assistant", text: short(`${event.message}\n建议：${event.nextStep}`) });
      break;
    case "proposal_rejected":
      assertActionProposal(next, event.proposalId, event.contextRevision);
      next.contextRevision += 1;
      next.consecutiveRejections += 1;
      next.consecutiveShrinkRejections = next.lastStrategy === "shrink" ? next.consecutiveShrinkRejections + 1 : 0;
      next.lastStrategy = null;
      next.pendingProposalId = null;
      break;
    case "clarification_unresolved":
      assertPendingProposal(next, event.proposalId, event.contextRevision);
      if (next.lastStrategy !== "clarify") throw new Error("只有当前澄清问题可以记录无法回答");
      next.consecutiveUnresolvedClarifications = Math.min(2, next.consecutiveUnresolvedClarifications + 1);
      next.contextRevision += 1;
      next.lastStrategy = null;
      next.pendingProposalId = null;
      break;
    case "proposal_accepted":
      assertActionProposal(next, event.proposalId, event.contextRevision);
      next.contextRevision += 1;
      next.consecutiveRejections = 0;
      next.consecutiveShrinkRejections = 0;
      next.consecutiveUnresolvedClarifications = 0;
      next.blocker = "unknown";
      next.lastStrategy = null;
      next.pendingProposalId = null;
      next.resumeRequested = false;
      next.bookmark = null;
      break;
    case "step_completed":
      if (!short(event.step)) throw new Error("完成步骤不能为空");
      next.contextRevision += 1;
      next.recentCompletedSteps = [...next.recentCompletedSteps, short(event.step)].slice(-8);
      next.consecutiveRejections = 0;
      next.consecutiveShrinkRejections = 0;
      next.consecutiveUnresolvedClarifications = 0;
      next.blocker = "unknown";
      next.lastStrategy = null;
      next.pendingProposalId = null;
      next.bookmark = null;
      next.resumeRequested = false;
      break;
    case "bookmark_saved":
      if (!short(event.bookmark.nextAction)) throw new Error("恢复书签需要接续动作");
      next.bookmark = {
        progress: short(event.bookmark.progress),
        nextAction: short(event.bookmark.nextAction),
        ...(event.bookmark.difficulty ? { difficulty: short(event.bookmark.difficulty) } : {}),
      };
      if (next.bookmark.progress !== session.bookmark?.progress || next.bookmark.nextAction !== session.bookmark?.nextAction
        || next.bookmark.difficulty !== session.bookmark?.difficulty) {
        next.contextRevision += 1;
        next.lastStrategy = null;
        next.pendingProposalId = null;
        next.resumeRequested = false;
      }
      break;
    case "resume_requested":
      next.contextRevision += 1;
      next.blocker = "unknown";
      next.blockerRevision = next.contextRevision;
      next.consecutiveRejections = 0;
      next.consecutiveShrinkRejections = 0;
      next.consecutiveUnresolvedClarifications = 0;
      next.resumeRequested = true;
      next.lastStrategy = null;
      next.pendingProposalId = null;
      break;
    case "companion_requested":
      next.contextRevision += 1;
      next.lastStrategy = null;
      next.pendingProposalId = null;
      next.resumeRequested = false;
      break;
  }
  next.recentTurns = next.recentTurns.slice(-6);
  return next;
}

function assertPendingProposal(session: PlanningSession, proposalId?: string, contextRevision?: number): void {
  if (!session.lastStrategy) throw new Error("没有待确认的建议");
  if (session.pendingProposalId !== (proposalId ?? null)) throw new Error("建议ID不匹配，忽略过期操作");
  if (contextRevision !== undefined && (!Number.isSafeInteger(contextRevision) || contextRevision !== session.contextRevision)) throw new Error("建议反馈对应的展示版本已过期");
}

function assertActionProposal(session: PlanningSession, proposalId?: string, contextRevision?: number): void {
  assertPendingProposal(session, proposalId, contextRevision);
  if (session.lastStrategy === "clarify" || session.lastStrategy === "support" || session.lastStrategy === "pause") {
    throw new Error("澄清、支持或暂停回应不是执行步骤建议");
  }
}

export function selectHelpStrategy(input: ProposeStepInput, session: PlanningSession): HelpStrategy {
  if (session.blocker === "refusal") return "pause";
  if (session.blocker === "distress" || session.blocker === "fatigue") return "support";
  if (input.mode === "start" && input.currentStep?.trim() && input.userMessage.trim().startsWith("我完成了：")) return "next";
  if (session.resumeRequested && session.bookmark) return "resume";
  const knownStrategy = strategyForBlocker(session.blocker);
  if (session.consecutiveUnresolvedClarifications >= 2 && (knownStrategy === "clarify" || (!knownStrategy && input.mode === "unstick"))) return "alternative";
  if (knownStrategy && session.blockerRevision > session.lastProposalRevision) return knownStrategy;
  if (session.consecutiveShrinkRejections >= 2 || session.consecutiveRejections >= 2) return "alternative";
  return knownStrategy ?? (input.mode === "shrink" ? "shrink" : input.mode === "unstick" ? "clarify" : "auto");
}

function strategyForBlocker(blocker: Blocker): HelpStrategy | null {
  switch (blocker) {
    case "goal_unclear": return "clarify";
    case "overload": return "prioritize";
    case "knowledge": return "explain";
    case "resources": return "prepare";
    case "perfectionism": return "draft";
    case "too_large": return "shrink";
    case "activation": return "shrink";
    case "boredom": return "alternative";
    case "distraction": return "capture";
    case "transition": return "close";
    default: return null;
  }
}

export interface SupportOptions {
  taskKey: string;
  session: PlanningSession;
}

export function buildSupportContext(input: ProposeStepInput, options: SupportOptions) {
  const { session } = options;
  if (options.taskKey !== session.taskKey || input.taskTitle.trim() !== session.taskTitle) {
    throw new Error("帮助上下文与当前任务不匹配");
  }
  return {
    strategy: selectHelpStrategy(input, session),
    blocker: session.blocker,
    consecutiveRejections: session.consecutiveRejections,
    consecutiveShrinkRejections: session.consecutiveShrinkRejections,
    consecutiveUnresolvedClarifications: session.consecutiveUnresolvedClarifications,
    clarificationBudgetExhausted: session.consecutiveUnresolvedClarifications >= 2,
    recentTurns: session.recentTurns,
    recentCompletedSteps: session.recentCompletedSteps,
    bookmark: session.bookmark,
    resumeRequested: session.resumeRequested,
  };
}
