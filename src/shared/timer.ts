import { z } from "zod";
import { activeTask } from "./task";
import type { AppState } from "./types";

export const focusMinutes = [5, 10, 15] as const;
export const breakMinutes = 3;

const stepRefSchema = z.object({ taskId: z.string().min(1), stepId: z.string().min(1) });
export type TimerStep = z.infer<typeof stepRefSchema>;

const minutesSchema = z.union([z.literal(5), z.literal(10), z.literal(15)]);
export const timerCommandSchema = z.union([
  z.object({ type: z.literal("start"), step: stepRefSchema, minutes: minutesSchema }),
  z.object({ type: z.literal("hold"), step: stepRefSchema }),
  z.object({
    type: z.enum(["pause", "resume", "end", "extend", "break"]),
    sessionId: z.string().min(1),
  }),
]);
export type TimerCommand = z.infer<typeof timerCommandSchema>;

const focusDuration = z.union([z.literal(300_000), z.literal(600_000), z.literal(900_000)]);
const sessionSchema = z.object({
  id: z.string().min(1),
  step: stepRefSchema,
  phase: z.enum(["focus", "break"]),
  status: z.enum(["running", "paused", "elapsed"]),
  durationMs: z.union([focusDuration, z.literal(180_000)]),
  remainingMs: z.number().finite().nonnegative(),
});
export type TimerSession = z.infer<typeof sessionSchema>;

export const timerSnapshotSchema = z.object({
  version: z.literal(1),
  session: sessionSchema,
  savedAt: z.number().finite().nonnegative(),
  uptimeMs: z.number().finite().nonnegative(),
}).refine(({ session }) => {
  const { phase, status, remainingMs, durationMs } = session;
  return (phase === "break") === (durationMs === 180_000)
    && remainingMs <= durationMs
    && (status === "elapsed" ? phase === "focus" && remainingMs === 0 : remainingMs > 0);
});
export type TimerSnapshot = z.infer<typeof timerSnapshotSchema>;

export interface TimerView {
  revision: number;
  session: TimerSession | null;
  notice: "restored" | "discarded" | "break-ended" | null;
  saveFailed: boolean;
}

export type TimerEvent = "focus-ended" | "break-ended";
export interface TimerUpdate {
  view: TimerView;
  event?: TimerEvent;
}

export function timerStep(state: AppState | null, allowPaused = false): TimerStep | null {
  const task = activeTask(state);
  if (!task?.currentStep.trim() || (task.status !== "active" && !(allowPaused && task.status === "paused"))) {
    return null;
  }
  // Old task files keep their identity even when their pause/resume timestamp changes.
  const stepId = task.stepId ?? `legacy:${JSON.stringify([task.createdAt, task.currentStep, task.completedSteps.length])}`;
  return { taskId: task.id, stepId };
}

export function sameStep(left: TimerStep | null, right: TimerStep | null): boolean {
  return left?.taskId === right?.taskId && left?.stepId === right?.stepId;
}

export function formatTimer(remainingMs: number): string {
  const seconds = Math.ceil(Math.max(remainingMs, 0) / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
