import { useEffect, useRef, useState } from "react";
import {
  activeTask,
  completeStep,
  confirmStep,
  createTask,
  finishTask,
  latestDone,
  pauseTask,
  releaseActive,
  resumeSummary,
  resumeTask,
  upsertTask,
  withNote,
} from "../../shared/task";
import { createInitialAppState, type AiStepResult, type AppState, type BuddyState, type StepMode } from "../../shared/types";

export interface StatusNote {
  text: string;
  tone: "info" | "saved" | "warn";
}

export interface PanelAction {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

export type PanelPhase = "idle" | "thinking" | "proposal" | "working" | "next" | "stuck" | "resume" | "completed";

export interface TaskPanelModel {
  phase: PanelPhase;
  title: string | null;
  titleInput: string;
  noteInput: string;
  message: string | null;
  stepLabel: string | null;
  stepText: string | null;
  summary: string | null;
  status: StatusNote | null;
  primary: PanelAction | null;
  secondary: PanelAction[];
  onTitle: (value: string) => void;
  onNote: (value: string) => void;
  onCollapse: () => void;
}

function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `task-${Date.now()}`;
}

export function useTaskStore() {
  const [appState, setAppState] = useState<AppState | null>(null);
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const [ready, setReady] = useState(false);
  const [proposal, setProposal] = useState<AiStepResult | null>(null);
  const [stuck, setStuck] = useState(false);
  const [awaitingProposal, setAwaitingProposal] = useState(false);
  const [awaitingContinue, setAwaitingContinue] = useState(false);
  const [titleInput, setTitleInput] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<StatusNote | null>(null);
  const stateRef = useRef<AppState | null>(null);
  const requestRef = useRef(0);

  const remember = (next: AppState) => {
    stateRef.current = next;
    setAppState(next);
  };

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const loaded = window.desktopBuddy
          ? await window.desktopBuddy.loadState()
          : { state: createInitialAppState(), notice: null };
        if (cancelled) return;
        remember(loaded.state);
        if (loaded.notice) setStatus({ text: loaded.notice, tone: "warn" });
        const current = activeTask(loaded.state);
        if (loaded.notice) {
          setExpanded(true);
        } else if (current && (current.status === "active" || current.status === "paused" || current.status === "completed")) {
          if (current.status !== "completed") setAwaitingContinue(true);
          setExpanded(true);
        } else {
          setExpanded(false);
        }
      } catch {
        if (!cancelled) {
          remember(createInitialAppState());
          setExpanded(false);
          setStatus({ text: "上次的进度没能读出来，可以从一个新任务开始。", tone: "warn" });
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready || expanded === null || !window.desktopBuddy) return;
    void window.desktopBuddy.setLayout(expanded ? "expanded" : "collapsed");
  }, [expanded, ready]);

  const persist = async (next: AppState, message?: string) => {
    if (!window.desktopBuddy) {
      remember(next);
      return next;
    }
    const saved = await window.desktopBuddy.saveState(next);
    remember(saved);
    if (message) setStatus({ text: message, tone: "saved" });
    return saved;
  };

  const saveError = () => setStatus({ text: "还没能保存，请再试一次", tone: "warn" });

  const ask = async (
    mode: StepMode,
    fields: { taskTitle: string; currentStep?: string; userMessage: string },
  ) => {
    const bridge = window.desktopBuddy;
    if (!bridge) {
      setStatus({ text: "请在桌面窗口里使用刘看山。", tone: "warn" });
      return;
    }
    const token = ++requestRef.current;
    const requestId = `${Date.now()}-${token}`;
    setBusy(true);
    setAwaitingProposal(true);
    setStatus({ text: "正在想一个小步骤…", tone: "info" });
    try {
      const input = { ...fields, mode, requestId };
      const result =
        mode === "shrink"
          ? await bridge.shrinkStep(input)
          : mode === "unstick"
            ? await bridge.unstick(input)
            : await bridge.proposeStep(input);
      if (token !== requestRef.current) return;
      setProposal(result);
      setStuck(false);
      setAwaitingContinue(false);
      if (result.source === "fallback") {
        setStatus({ text: "模型暂不可用，先用这个小步骤继续。", tone: "warn" });
      } else if (result.suggestedAction === "pause") {
        setStatus({ text: "这一步可以先做，也可以先暂停。", tone: "info" });
      } else {
        setStatus(null);
      }
    } catch {
      if (token !== requestRef.current) return;
      setStatus({ text: "模型暂不可用，先用这个小步骤继续。", tone: "warn" });
    } finally {
      if (token === requestRef.current) {
        setBusy(false);
        setAwaitingProposal(false);
      }
    }
  };

  const start = () => {
    const title = titleInput.trim();
    if (!title || busy) return;
    void ask("start", { taskTitle: title, userMessage: title });
  };

  const shrink = () => {
    const current = activeTask(stateRef.current);
    const title = current?.title || titleInput.trim();
    const step = proposal?.nextStep || current?.currentStep || "";
    if (!title || busy) return;
    void ask("shrink", { taskTitle: title, currentStep: step, userMessage: "再小一点" });
  };

  const confirm = async () => {
    if (!proposal || busy) return;
    const state = stateRef.current ?? createInitialAppState();
    const current = activeTask(state);
    const title = current?.title || titleInput.trim();
    if (!title) return;
    const now = new Date().toISOString();
    const base = current ?? createTask(newId(), title, "", now);
    const nextTask = withNote(confirmStep(base, proposal.nextStep, now), noteInput, now);
    try {
      await persist(upsertTask(state, nextTask, now), "已保存");
      setProposal(null);
      setStuck(false);
      setAwaitingContinue(false);
      setNoteInput("");
      setTitleInput("");
    } catch {
      saveError();
    }
  };

  const complete = async () => {
    const state = stateRef.current;
    const current = activeTask(state);
    if (!state || !current?.currentStep || busy) return;
    const now = new Date().toISOString();
    try {
      await persist(upsertTask(state, completeStep(current, now), now), "已保存");
    } catch {
      saveError();
      return;
    }
    await ask("start", {
      taskTitle: current.title,
      currentStep: current.currentStep,
      userMessage: `我完成了：${current.currentStep}`,
    });
  };

  const askNext = () => {
    const current = activeTask(stateRef.current);
    if (!current || busy) return;
    const last = current.completedSteps[current.completedSteps.length - 1] ?? "";
    void ask("start", {
      taskTitle: current.title,
      currentStep: last,
      userMessage: last ? `我完成了：${last}` : current.title,
    });
  };

  const pause = async () => {
    const state = stateRef.current;
    const current = activeTask(state);
    if (!state || !current || busy) return;
    const now = new Date().toISOString();
    try {
      await persist(upsertTask(state, pauseTask(current, now), now), "已保存");
      setProposal(null);
      setStuck(false);
      setAwaitingContinue(true);
    } catch {
      saveError();
    }
  };

  const continueTask = async () => {
    const state = stateRef.current;
    const current = activeTask(state);
    if (!state || !current) return;
    if (current.status === "paused") {
      const now = new Date().toISOString();
      try {
        await persist(upsertTask(state, resumeTask(current, now), now), "已保存");
      } catch {
        saveError();
        return;
      }
    }
    setAwaitingContinue(false);
  };

  const finish = async () => {
    const state = stateRef.current;
    const current = activeTask(state);
    if (!state || !current || busy) return;
    const now = new Date().toISOString();
    try {
      await persist(upsertTask(state, finishTask(current, now), now), "已保存");
      setProposal(null);
      setStuck(false);
      setAwaitingContinue(false);
    } catch {
      saveError();
    }
  };

  const endSession = async () => {
    const state = stateRef.current ?? createInitialAppState();
    const now = new Date().toISOString();
    try {
      await persist(releaseActive(state, now));
      setProposal(null);
      setStuck(false);
      setAwaitingContinue(false);
      setStatus(null);
      setExpanded(false);
    } catch {
      saveError();
    }
  };

  const submitStuck = () => {
    const current = activeTask(stateRef.current);
    const note = noteInput.trim();
    if (!current || !note || busy) return;
    void ask("unstick", {
      taskTitle: current.title,
      currentStep: current.currentStep,
      userMessage: note,
    });
  };

  const task = activeTask(appState);
  const phase: PanelPhase = awaitingProposal && !proposal
    ? "thinking"
    : proposal
      ? "proposal"
      : stuck
        ? "stuck"
        : !task
          ? "idle"
          : task.status === "completed"
            ? "completed"
            : awaitingContinue || task.status === "paused"
              ? "resume"
              : task.currentStep.trim()
                ? "working"
                : "next";

  const panel: TaskPanelModel = (() => {
    const summary = task ? resumeSummary(task) : null;
    let primary: PanelAction | null = null;
    const secondary: PanelAction[] = [];

    if (phase === "idle") {
      primary = { label: "开始", onClick: start, disabled: busy || !titleInput.trim() };
    } else if (phase === "proposal") {
      primary = { label: "确认这一步", onClick: () => void confirm(), disabled: busy };
      secondary.push({ label: "再小一点", onClick: shrink, disabled: busy });
      if ((task?.completedSteps.length ?? 0) > 0) {
        secondary.push({ label: "先到这里", onClick: () => void finish(), disabled: busy });
      }
    } else if (phase === "working") {
      primary = { label: "完成", onClick: () => void complete(), disabled: busy };
      secondary.push(
        { label: "卡住了", onClick: () => { setProposal(null); setStuck(true); setNoteInput(""); }, disabled: busy },
        { label: "暂停", onClick: () => void pause(), disabled: busy },
      );
    } else if (phase === "next") {
      primary = { label: "下一步", onClick: askNext, disabled: busy };
      secondary.push({ label: "暂停", onClick: () => void pause(), disabled: busy });
    } else if (phase === "stuck") {
      primary = { label: "看看这一步", onClick: submitStuck, disabled: busy || !noteInput.trim() };
      secondary.push({ label: "返回", onClick: () => { setStuck(false); setNoteInput(""); } });
    } else if (phase === "resume") {
      primary = { label: "继续", onClick: () => void continueTask(), disabled: busy };
    } else if (phase === "completed") {
      primary = { label: "结束", onClick: () => void endSession(), disabled: busy };
    }

    return {
      phase,
      title: task?.title ?? null,
      titleInput,
      noteInput,
      message:
        phase === "proposal" && proposal && proposal.message !== proposal.nextStep
          ? proposal.message
          : phase === "completed" && task
            ? `你完成了：${latestDone(task)}`
            : null,
      stepLabel: phase === "proposal" ? "建议的一步" : phase === "working" ? "当前一步" : null,
      stepText: phase === "proposal" ? proposal?.nextStep ?? null : phase === "working" ? task?.currentStep ?? null : null,
      summary: phase === "resume" ? summary : null,
      status,
      primary,
      secondary,
      onTitle: setTitleInput,
      onNote: setNoteInput,
      onCollapse: () => setExpanded(false),
    };
  })();

  return {
    buddyState: (appState?.buddyState ?? "idle") as BuddyState,
    expanded: expanded === true,
    togglePanel: () => setExpanded((open) => !open),
    panel,
  };
}
