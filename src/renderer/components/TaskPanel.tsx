import { sameStep } from "../../shared/timer";
import type { TaskPanelModel } from "../hooks/useTaskStore";
import type { TimerStore } from "../hooks/useTimerStore";
import { StatusMessage } from "./StatusMessage";
import { StepCard } from "./StepCard";
import { StepTimer } from "./StepTimer";

export function TaskPanel({ model, timer }: { model: TaskPanelModel; timer: TimerStore }) {
  const { session, notice, saveFailed } = timer.view;
  return (
    <section className="panel" data-interactive aria-label="学习步骤">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!model.primary?.disabled) model.primary?.onClick();
        }}
      >
        <header className="panel-bar">
          <div>
            <p className="eyebrow">刘看山</p>
            <h1>{model.title}</h1>
          </div>
          <button type="button" className="text-button" onClick={model.onCollapse}>
            收起
          </button>
        </header>

        {model.entries.length > 0 && (
          <div className="entries">
            {model.entries.map((entry) => (
              <button key={entry.label} type="button" className="entry" onClick={entry.onClick} disabled={entry.disabled}>
                {entry.label}
              </button>
            ))}
          </div>
        )}

        {model.extraFields?.map((field) => (
          <input
            key={field.aria}
            className="field"
            type={field.type ?? "text"}
            min={field.type === "number" ? 0 : undefined}
            max={field.type === "number" ? 180 : undefined}
            value={field.value}
            placeholder={field.placeholder}
            aria-label={field.aria}
            onChange={(event) => field.onChange(event.target.value)}
          />
        ))}
        {model.field && (
          <input
            className="field"
            value={model.field.value}
            placeholder={model.field.placeholder}
            aria-label={model.field.aria}
            onChange={(event) => model.field?.onChange(event.target.value)}
          />
        )}

        {model.summary && <p className="summary">{model.summary}</p>}
        {model.message && <p className="message">{model.message}</p>}
        {model.ack && <p className="message">{model.ack}</p>}
        {model.stepLabel && model.stepText && (
          <StepCard label={model.stepLabel} text={model.stepText}>
            {model.timerStep && timer.available && (
              <StepTimer step={model.timerStep} session={sameStep(model.timerStep, session?.step ?? null) ? session : null}
                breakEnded={notice === "break-ended"} disabled={model.timerDisabled} command={timer.command} />
            )}
          </StepCard>
        )}
        {model.notes && model.notes.length > 0 && (
          <ul className="note-list">
            {model.notes.map((note) => (
              <li key={note.id} className="note-item">
                <p className="note-text">{note.text}</p>
                <div className="secondary">
                  <button type="button" className="text-button" onClick={note.onStart} disabled={note.disabled}>
                    有件事想开始
                  </button>
                  <button type="button" className="text-button" onClick={note.onDelete} disabled={note.disabled}>
                    删除
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {model.reminders && model.reminders.length > 0 && (
          <ul className="note-list">
            {model.reminders.map((item) => (
              <li key={item.id} className="note-item">
                <p className="note-text">{item.text}</p>
                <div className="secondary">
                  <button type="button" className="text-button" onClick={item.onAction} disabled={item.disabled}>
                    {item.action}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {model.plan && (
          <div className="plan">
            <input className="field" type="time" value={model.plan.until} aria-label="今天守到几点"
              onChange={(event) => model.plan?.onUntil(event.target.value)} />
            {model.plan.lines.length > 0 && (
              <ul className="note-list">
                {model.plan.lines.map((line) => (
                  <li key={line.id} className="note-item">
                    <p className="note-text">{line.text}</p>
                    {line.onRemove && (
                      <div className="secondary">
                        <button type="button" className="text-button" onClick={line.onRemove}>去掉</button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <input className="field" value={model.plan.name} placeholder="这段时间在做什么" aria-label="占用名称"
              onChange={(event) => model.plan?.onName(event.target.value)} />
            <input className="field" type="time" value={model.plan.start} aria-label="占用开始"
              onChange={(event) => model.plan?.onStart(event.target.value)} />
            <input className="field" type="time" value={model.plan.end} aria-label="占用结束"
              onChange={(event) => model.plan?.onEnd(event.target.value)} />
            <div className="secondary">
              <button type="button" className="text-button" onClick={model.plan.onImportant}>
                {model.plan.important ? "重要" : "普通"}
              </button>
              <button type="button" className="text-button" onClick={model.plan.onAdd}>加上这段</button>
            </div>
            <input className="field" value={model.plan.wish} placeholder="现在最想做的一件事" aria-label="现在最想做的一件事"
              onChange={(event) => model.plan?.onWish(event.target.value)} />
          </div>
        )}
        {model.status && <StatusMessage status={model.status} />}
        {notice === "restored" && <p className="status status-info">上次计时已暂停，要继续吗？</p>}
        {notice === "discarded" && <p className="status status-info">上次计时已结束，可以重新开始。</p>}
        {saveFailed && <StatusMessage status={{ tone: "warn", text: "本轮计时可能无法恢复。" }} />}
        {timer.error && <StatusMessage status={{ tone: "warn", text: timer.error }} />}

        {model.primary && (
          <button type="button" className="primary" disabled={model.primary.disabled} onClick={model.primary.onClick}>
            {model.primary.label}
          </button>
        )}
        {model.secondary.length > 0 && (
          <div className="secondary">
            {model.secondary.map((action) => (
              <button key={action.label} type="button" className="text-button" onClick={action.onClick} disabled={action.disabled}>
                {action.label}
              </button>
            ))}
          </div>
        )}
        <div className="settings-row">
          <button type="button" className="text-button" onClick={model.settings.onToggleMotion}>
            {model.settings.reduceMotion ? "恢复动画" : "少动画"}
          </button>
          <button type="button" className="text-button" onClick={model.settings.onToggleDnd}>
            {model.settings.doNotDisturb ? "取消勿扰" : "临时勿扰"}
          </button>
          <button type="button" className="text-button" onClick={model.settings.onToggleCompanion}>
            {model.settings.companion === "quiet" ? "按约定提醒" : "安静陪伴"}
          </button>
          {model.settings.canHide && (
            <button type="button" className="text-button" onClick={model.settings.onHide}>
              隐藏到托盘
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
