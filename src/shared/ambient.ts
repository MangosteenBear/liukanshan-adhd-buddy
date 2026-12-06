import type { InteractionState, Pose } from "./types";

export const AMBIENT_GAP_MS = 45_000;

const cycle = ["read", "draw", "pack", "sit"] as const satisfies readonly Pose[];

export interface AmbientContext {
  interaction: InteractionState;
  focusRunning: boolean;
  quietCompanion: boolean;
  reduceMotion: boolean;
  systemStill: boolean;
  doNotDisturb: boolean;
  hidden: boolean;
  engaged: boolean;
}

export function ambientAllowed(context: AmbientContext): boolean {
  const idle = context.interaction === "ambient" || context.interaction === "resting";
  return idle
    && !context.focusRunning
    && !context.quietCompanion
    && !context.reduceMotion
    && !context.systemStill
    && !context.doNotDisturb
    && !context.hidden
    && !context.engaged;
}

export function nextAmbientPose(current: Pose | null): Pose {
  const index = cycle.indexOf(current as (typeof cycle)[number]);
  return cycle[(index + 1) % cycle.length] ?? "read";
}
