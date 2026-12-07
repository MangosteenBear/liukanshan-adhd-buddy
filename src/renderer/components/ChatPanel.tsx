import { useEffect, useRef, useState } from "react";
import type { ChatChoice, ChatFocus } from "../../shared/chat-tool";
import type { AiConfigSummary, AiReasoningEffort } from "../../shared/types";
import type { ChatLine } from "../hooks/useTaskStore";
import { LONG_WAIT_MESSAGE, LONG_WAIT_MS, WAIT_MESSAGE, type ChatWelcome, type WelcomeAction } from "../../shared/chat-care";

function protocolBadge(aiConfig: AiConfigSummary | null | undefined): string {
  if (!aiConfig?.hasApiKey) return "本地模式";
  if (aiConfig.apiFormat === "responses") return `${aiConfig.activeProfileName} · Responses`;
  if (aiConfig.apiFormat === "anthropic_messages") return `${aiConfig.activeProfileName} · Anthropic`;
  return `${aiConfig.activeProfileName} · Chat`;
}

export function ChatPanel({
  lines,
  timerText,
  busy,
  aiConfig,
  onSubmit,
  onChoose,
  onSwitchProfile,
  onSelectEffort,
  onOpenConfig,
  welcome,
  onWelcome,
  focus,
}: {
  lines: ChatLine[];
  timerText: string | null;
  busy: boolean;
  aiConfig?: AiConfigSummary | null;
  onSubmit: (text: string) => void;
  onChoose: (option: ChatChoice) => void;
  onSwitchProfile?: (profileId: string) => void;
  onSelectEffort?: (effort: AiReasoningEffort) => void;
  onOpenConfig?: () => void;
  welcome?: ChatWelcome | null;
  onWelcome?: (action: WelcomeAction) => void;
  focus?: ChatFocus | null;
}) {
  const [draft, setDraft] = useState("");
  const [effortMenuOpen, setEffortMenuOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const effortWrapRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    if (!aiConfig?.hasApiKey || !aiConfig.supportsThinking || busy) {
      setEffortMenuOpen(false);
    }
  }, [aiConfig?.hasApiKey, aiConfig?.supportsThinking, busy]);

  useEffect(() => {
    if (!effortMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (effortWrapRef.current && !effortWrapRef.current.contains(event.target as Node)) {
        setEffortMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setEffortMenuOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [effortMenuOpen]);

  return (
    <section className="chat-panel" aria-label="和刘看山聊天">
      <div className="chat-header">
        <div className="chat-header-left">
          {aiConfig && aiConfig.profiles.length > 1 ? (
            <select
              className="chat-profile-select"
              aria-label="切换模型配置"
              value={aiConfig.activeProfileId}
              disabled={busy}
              onChange={(event) => onSwitchProfile?.(event.target.value)}
            >
              {aiConfig.profiles.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          ) : (
            <span className={`chat-badge${aiConfig?.hasApiKey ? " connected" : ""}`}>
              {protocolBadge(aiConfig)}
            </span>
          )}
          {aiConfig?.hasApiKey && aiConfig.supportsThinking && (
            <div className="chat-effort-wrap" ref={effortWrapRef}>
              <button
                type="button"
                className={`chat-effort-btn${aiConfig.reasoningEffort !== "none" ? " active" : ""}`}
                aria-haspopup="menu"
                aria-expanded={effortMenuOpen}
                title="选择思考档位"
                disabled={busy}
                onClick={() => setEffortMenuOpen((prev) => !prev)}
              >
                {`思考 · ${aiConfig.reasoningEffort}`}
              </button>
              {effortMenuOpen && (
                <div className="ai-effort-menu ai-effort-popover" role="menu" aria-label="思考档位">
                  {aiConfig.reasoningEfforts.map((tier) => {
                    const active = aiConfig.reasoningEffort === tier;
                    return (
                      <button
                        key={tier}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        className={`ai-effort-option${active ? " is-active" : ""}`}
                        onClick={() => {
                          setEffortMenuOpen(false);
                          if (tier !== aiConfig.reasoningEffort) onSelectEffort?.(tier);
                        }}
                      >
                        <span className="ai-effort-check" aria-hidden="true">{active ? "✓" : ""}</span>
                        <span className="ai-effort-name">{tier}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
        <button type="button" className="text-button chat-config-btn" onClick={onOpenConfig}>
          模型设置
        </button>
      </div>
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
              onWelcome?.(welcome.step ? "continue" : "start");
              inputRef.current?.focus();
            }}>
              {welcome.step ? "继续这一步" : "帮我起个头"}
            </button>
            <button type="button" className="chat-choice" disabled={busy} onClick={() => onWelcome?.("quiet")}>先陪我待会儿</button>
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
