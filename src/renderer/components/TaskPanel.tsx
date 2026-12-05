import type { TaskPanelModel } from "../hooks/useTaskStore";
import { StatusMessage } from "./StatusMessage";
import { StepCard } from "./StepCard";

export function TaskPanel({ model }: { model: TaskPanelModel }) {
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
            <h1>{model.title ?? "想开始哪一件？"}</h1>
          </div>
          <button type="button" className="text-button" onClick={model.onCollapse}>
            收起
          </button>
        </header>

        {model.phase === "idle" && (
          <input
            className="field"
            value={model.titleInput}
            placeholder="想做什么，一句话就行"
            aria-label="任务"
            onChange={(event) => model.onTitle(event.target.value)}
          />
        )}

        {model.phase === "stuck" && (
          <input
            className="field"
            value={model.noteInput}
            placeholder="卡在哪里？一句话就行"
            aria-label="卡点"
            onChange={(event) => model.onNote(event.target.value)}
          />
        )}

        {model.summary && <p className="summary">{model.summary}</p>}
        {model.message && <p className="message">{model.message}</p>}
        {model.stepLabel && model.stepText && <StepCard label={model.stepLabel} text={model.stepText} />}
        {model.status && <StatusMessage status={model.status} />}

        {model.primary && (
          <button
            type="button"
            className="primary"
            disabled={model.primary.disabled}
            onClick={model.primary.onClick}
          >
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
      </form>
    </section>
  );
}
