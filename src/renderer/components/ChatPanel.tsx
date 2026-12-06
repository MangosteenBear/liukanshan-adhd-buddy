import { useEffect, useRef, useState } from "react";
import type { ChatChoice } from "../../shared/chat-tool";
import type { ChatLine } from "../hooks/useTaskStore";

export function ChatPanel({
  lines,
  timerText,
  busy,
  onSubmit,
  onChoose,
}: {
  lines: ChatLine[];
  timerText: string | null;
  busy: boolean;
  onSubmit: (text: string) => void;
  onChoose: (option: ChatChoice) => void;
}) {
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [lines, timerText]);

  return (
    <section className="chat-panel" aria-label="和刘看山聊天">
      <div className="chat-log" ref={logRef}>
        {lines.map((line) => {
          if (line.kind === "plan") {
            return <p key={line.id} className="chat-plan">{line.text}</p>;
          }
          if (line.kind === "choices") {
            return (
              <div key={line.id} className="chat-choices">
                {line.options.map((option) => (
                  <button
                    key={option.label}
                    type="button"
                    className="chat-choice"
                    disabled={busy}
                    onClick={() => onChoose(option)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            );
          }
          return <p key={line.id} className={line.role === "user" ? "chat-user" : "chat-buddy"}>{line.text}</p>;
        })}
        {timerText && <p className="chat-timer" role="timer">{timerText}</p>}
      </div>
      <form
        className="chat-form"
        onSubmit={(event) => {
          event.preventDefault();
          const text = draft.trim();
          if (!text || busy) return;
          setDraft("");
          onSubmit(text);
        }}
      >
        <input
          ref={inputRef}
          value={draft}
          aria-label="跟刘看山说"
          placeholder="跟刘看山说"
          disabled={busy}
          onChange={(event) => setDraft(event.target.value)}
        />
      </form>
    </section>
  );
}
