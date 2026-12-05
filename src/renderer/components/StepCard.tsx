export function StepCard({ label, text }: { label: string; text: string }) {
  return (
    <div className="step-card">
      <p className="eyebrow">{label}</p>
      <p className="step-text">{text}</p>
    </div>
  );
}
