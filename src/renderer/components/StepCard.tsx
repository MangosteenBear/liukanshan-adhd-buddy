import type { ReactNode } from "react";

export function StepCard({ label, text, children }: { label: string; text: string; children?: ReactNode }) {
  return (
    <div className="step-card">
      <p className="eyebrow">{label}</p>
      <p className="step-text">{text}</p>
      {children}
    </div>
  );
}
