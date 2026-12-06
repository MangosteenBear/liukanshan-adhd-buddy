import { formatTimer, focusMinutes, type TimerCommand, type TimerSession, type TimerStep } from "../../shared/timer";

interface StepTimerProps {
  step: TimerStep;
  session: TimerSession | null;
  breakEnded: boolean;
  disabled: boolean;
  command: (action: TimerCommand) => Promise<void>;
}

export function StepTimer({ step, session, breakEnded, disabled, command }: StepTimerProps) {
  if (!session) {
    return (
      <div className="step-timer">
        {breakEnded && <p className="timer-note">回来后，从这里接着做。</p>}
        <div className="timer-actions" role="group" aria-label="开始计时">
          {focusMinutes.map((minutes) => (
            <button key={minutes} type="button" className={minutes === 5 ? "timer-button" : "text-button"}
              disabled={disabled} onClick={() => void command({ type: "start", step, minutes })}>
              {minutes === 5 ? "先做 5 分钟" : `${minutes} 分钟`}
            </button>
          ))}
        </div>
      </div>
    );
  }

  const { id: sessionId, phase, status, remainingMs, durationMs } = session;
  const rest = phase === "break";
  const ended = status === "elapsed";
  const paused = status === "paused";
  const act = (type: "pause" | "resume" | "end" | "extend" | "break") => void command({ type, sessionId });

  return (
    <section className="step-timer" aria-label={rest ? "休息计时" : "专注计时"}>
      <p className="timer-clock">
        {rest ? "休息一下 · " : "剩余 "}<span role="timer" aria-live="off">{formatTimer(remainingMs)}</span>
      </p>
      <progress className="timer-progress" value={durationMs - remainingMs} max={durationMs} aria-label="本轮时间进度" />
      {paused && <p className="timer-note">已暂停，准备好再继续。</p>}
      {ended && <p className="timer-note">这轮时间到了。接着做，还是歇一下？</p>}
      <div className="timer-actions">
        {ended ? (
          <>
            <button type="button" className="timer-button" disabled={disabled} onClick={() => act("extend")}>再做 5 分钟</button>
            <button type="button" className="text-button" disabled={disabled} onClick={() => act("break")}>休息 3 分钟</button>
          </>
        ) : (
          <button type="button" className="timer-button" disabled={disabled} onClick={() => act(paused ? "resume" : "pause")}>
            {paused ? (rest ? "继续休息" : "继续计时") : (rest ? "暂停休息" : "暂停计时")}
          </button>
        )}
        <button type="button" className="text-button" disabled={disabled} onClick={() => act("end")}>
          {rest ? "结束休息" : "结束本轮"}
        </button>
      </div>
    </section>
  );
}
