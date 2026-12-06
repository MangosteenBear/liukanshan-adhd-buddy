import { useEffect, useRef, useState } from "react";
import type { ChatChoice } from "../../shared/chat-tool";
import type { ChatFocus } from "../../shared/chat-tool";
import type { ChatLine } from "../hooks/useTaskStore";
import { LONG_WAIT_MESSAGE, LONG_WAIT_MS, WAIT_MESSAGE, type ChatWelcome, type WelcomeAction } from "../../shared/chat-care";

export function ChatPanel({
  lines,
  timerText,
  busy,
  onSubmit,
  onChoose,
  welcome,
  onWelcome,
  focus,
}: {
  lines: ChatLine[];
  timerText: string | null;
  busy: boolean;
  onSubmit: (text: string) => void;
  onChoose: (option: ChatChoice) => void;
  welcome: ChatWelcome | null;
  onWelcome: (action: WelcomeAction) => void;
  focus?: ChatFocus | null;
}) {
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const followRef = useRef(true);
  const [longWait, setLongWait] = useState(false);

  useEffect(() => {
    if (!busy && document.activeElement === document.body) inputRef.current?.focus();
  }, [busy]);

  useEffect(() => {
    setLongWait(false);
    if (!busy) return;
    const timer = window.setTimeout(() => setLongWait(true), LONG_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [busy]);

  useEffect(() => {
    const log = logRef.current;
    if (log && followRef.current) log.scrollTop = log.scrollHeight;
  }, [lines, busy, longWait, welcome, focus]);

  return (
    <section className="chat-panel" aria-label="和刘看山聊天">
      <div className="chat-log" ref={logRef} onScroll={(event) => {
        const log = event.currentTarget;
        followRef.current = log.scrollHeight - log.scrollTop - log.clientHeight < 48;
      }}>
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
                    disabled={busy || line.consumed === true}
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
        {welcome && (
          <div className="chat-choices" aria-label="现在想怎样">
            <button type="button" className="chat-choice" disabled={busy} onClick={() => {
              onWelcome(welcome.step ? "continue" : "start");
              inputRef.current?.focus();
            }}>
              {welcome.step ? "继续这一步" : "帮我起个头"}
            </button>
            <button type="button" className="chat-choice" disabled={busy} onClick={() => onWelcome("quiet")}>先陪我待会儿</button>
          </div>
        )}
        {busy && <p className="chat-wait" role="status" aria-live="polite" aria-atomic="true">
          <span aria-hidden="true">🐾 </span>{longWait ? LONG_WAIT_MESSAGE : WAIT_MESSAGE}
        </p>}
        {!busy && focus && <div className="chat-focus" aria-label="当前建议，尚未确认完成">
          <p className="chat-focus-label">现在只做</p>
          <p>{focus.action}</p>
          <p className="chat-focus-stop">做到这里就停：{focus.stopWhen}</p>
        </div>}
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
