import type { BuddyState } from "../../shared/types";

export function Buddy({ state }: { state: BuddyState }) {
  const visual = state === "working" ? "working" : state === "completed" ? "completed" : "idle";
  return (
    <div className={`buddy buddy-${visual}`} aria-hidden="true">
      <div className="buddy-face">刘</div>
      {visual === "working" && <span className="buddy-book">书</span>}
    </div>
  );
}
