import type { InteractionState, Pose } from "./types";

export type TimerTouch = "help" | "pet" | "quiet" | "words" | "collapse" | "support";

export function shouldHoldTimer(action: TimerTouch): boolean {
  return action === "help";
}

export function poseFor(input: {
  interaction: InteractionState;
  acknowledging: boolean;
  lookingUp: boolean;
  savedClose: boolean;
}): Pose {
  if (input.acknowledging) return "ack";
  if (input.savedClose) return "closeBook";
  if (input.lookingUp && (input.interaction === "ambient" || input.interaction === "resting")) return "lookup";
  switch (input.interaction) {
    case "listening":
    case "returning":
      return "lookup";
    case "helping":
    case "proposing":
    case "accompanying":
      return "read";
    case "closing":
      return "read";
    case "ambient":
    case "resting":
      return "sit";
    default:
      return "sit";
  }
}
