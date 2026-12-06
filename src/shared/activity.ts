import type { Pose } from "./types";

export const ACTIVITY_MS = 12_000;

export type ActivityKind = "play" | "stretch" | "look";

export interface ActivitySession {
  kind: ActivityKind;
  startedAt: number;
}

export type ActivityRequest =
  | { action: "start"; activity: ActivitySession }
  | { action: "exit" }
  | { action: "refuse" };

export function requestActivity(
  current: ActivitySession | null,
  kind: ActivityKind,
  now: number,
  focusRunning: boolean,
): ActivityRequest {
  if (current) return { action: "exit" };
  if (kind !== "play" && focusRunning) return { action: "refuse" };
  return { action: "start", activity: { kind, startedAt: now } };
}

export function activityPose(kind: ActivityKind): Pose {
  return kind === "play" ? "play" : "stretch";
}

export function activityDone(startedAt: number, now: number): boolean {
  return now - startedAt >= ACTIVITY_MS;
}

export function activityChoices(hadTask: boolean): { resumeTimer: false; choices: string[] } {
  if (!hadTask) return { resumeTimer: false, choices: [] };
  return { resumeTimer: false, choices: ["回到刚才一步", "继续休息"] };
}
