import type { Pose } from "./types";

export const CLIPS = ["idle", "wave", "sway", "computer", "doze", "dribble"] as const;

export type ClipName = (typeof CLIPS)[number];

const clipByPose: Record<Pose, ClipName> = {
  sit: "idle",
  closeBook: "idle",
  lookup: "wave",
  ack: "wave",
  read: "computer",
  draw: "sway",
  pack: "sway",
  stretch: "sway",
  play: "dribble",
};

export function clipFor(pose: Pose, resting: boolean): ClipName {
  if (resting && pose === "sit") return "doze";
  return clipByPose[pose];
}
