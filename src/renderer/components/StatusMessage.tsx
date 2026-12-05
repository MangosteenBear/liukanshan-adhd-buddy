import type { StatusNote } from "../hooks/useTaskStore";

export function StatusMessage({ status }: { status: StatusNote }) {
  return (
    <p className={`status status-${status.tone}`} role="status">
      {status.text}
    </p>
  );
}
