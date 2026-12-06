import type { Pose } from "../../shared/types";

const mark: Partial<Record<Pose, string>> = {
  read: "书",
  closeBook: "签",
  lookup: "抬",
  ack: "嗯",
  draw: "画",
  pack: "包",
  play: "叶",
  stretch: "伸",
};

export function Buddy({ pose, still }: { pose: Pose; still: boolean }) {
  const badge = mark[pose] ?? null;
  return (
    <div className={`buddy buddy-${pose}${still ? " buddy-still" : ""}`} aria-hidden="true">
      <div className="buddy-face">刘</div>
      {badge && <span className="buddy-book">{badge}</span>}
    </div>
  );
}
