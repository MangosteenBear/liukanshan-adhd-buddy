import {
  MAX_NOTES,
  MAX_TASKS,
  type AppState,
  type BuddyState,
  type ParkedNote,
  type Task,
  type TaskBookmark,
} from "./types";

export function buddyForTask(task: Task | null): BuddyState {
  if (!task) return "idle";
  if (task.status === "paused") return "paused";
  if (task.status === "completed") return "completed";
  return "working";
}

export function activeTask(state: AppState | null): Task | null {
  if (!state?.activeTaskId) return null;
  return state.tasks.find((task) => task.id === state.activeTaskId) ?? null;
}

function cleanNotes(notes: ParkedNote[] | undefined): ParkedNote[] | undefined {
  if (!notes?.length) return undefined;
  const cleaned = notes
    .map((note) => ({ id: note.id, text: note.text.trim(), createdAt: note.createdAt }))
    .filter((note) => note.id && note.text)
    .slice(0, MAX_NOTES);
  return cleaned.length ? cleaned : undefined;
}

export function normalize(state: AppState): AppState {
  const tasks = state.tasks.slice(0, MAX_TASKS);
  const active = tasks.find((task) => task.id === state.activeTaskId) ?? null;
  const notes = cleanNotes(state.notes);
  return {
    schemaVersion: 1,
    activeTaskId: active?.id ?? null,
    tasks,
    ...(notes ? { notes } : {}),
    buddyState: buddyForTask(active),
    updatedAt: state.updatedAt,
  };
}

export function sameTaskMachine(left: AppState, right: AppState): boolean {
  if ((left.activeTaskId ?? null) !== (right.activeTaskId ?? null)) return false;
  if (left.tasks.length !== right.tasks.length) return false;
  return left.tasks.every((task, index) => {
    const other = right.tasks[index];
    return !!other
      && task.id === other.id
      && task.status === other.status
      && task.currentStep === other.currentStep
      && (task.stepId ?? "") === (other.stepId ?? "")
      && task.completedSteps.length === other.completedSteps.length
      && task.completedSteps.every((step, stepIndex) => step === other.completedSteps[stepIndex]);
  });
}

export function addParkedNote(state: AppState, note: ParkedNote): AppState {
  const text = note.text.trim();
  if (!text) return normalize(state);
  const notes = [
    { id: note.id, text, createdAt: note.createdAt },
    ...(state.notes ?? []).filter((item) => item.id !== note.id),
  ];
  return normalize({ ...state, notes, updatedAt: note.createdAt });
}

export function removeParkedNote(state: AppState, id: string, now: string): AppState {
  return normalize({
    ...state,
    notes: (state.notes ?? []).filter((note) => note.id !== id),
    updatedAt: now,
  });
}

export function createTask(id: string, title: string, step: string, now: string): Task {
  return {
    id,
    title: title.trim(),
    status: "active",
    currentStep: step.trim(),
    completedSteps: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function taskBookmark(task: Task): TaskBookmark {
  const difficulty = task.lastUserNote?.trim();
  return {
    done: task.completedSteps[task.completedSteps.length - 1] ?? "",
    ...(difficulty ? { difficulty } : {}),
    nextAction: task.currentStep.trim() || task.title,
  };
}

function withBookmark(task: Task): Task {
  return { ...task, bookmark: taskBookmark(task) };
}

export function confirmStep(task: Task, step: string, now: string, stepId = globalThis.crypto?.randomUUID?.() ?? `step-${Date.now()}`): Task {
  return withBookmark({
    ...task,
    status: "active",
    currentStep: step.trim(),
    stepId,
    updatedAt: now,
  });
}

export function completeStep(task: Task, now: string): Task {
  const step = task.currentStep.trim();
  return {
    ...task,
    status: "active",
    currentStep: "",
    stepId: undefined,
    completedSteps: step ? [...task.completedSteps, step] : task.completedSteps,
    updatedAt: now,
  };
}

export function pauseTask(task: Task, now: string): Task {
  return withBookmark({ ...task, status: "paused", updatedAt: now });
}

export function resumeTask(task: Task, now: string): Task {
  return { ...task, status: "active", updatedAt: now };
}

export function finishTask(task: Task, now: string): Task {
  return withBookmark({ ...task, status: "completed", updatedAt: now });
}

export function withNote(task: Task, note: string, now: string): Task {
  const text = note.trim();
  if (!text) return task;
  return { ...task, lastUserNote: text, updatedAt: now };
}

export function upsertTask(state: AppState, task: Task, now: string): AppState {
  const tasks = [task, ...state.tasks.filter((item) => item.id !== task.id)].slice(0, MAX_TASKS);
  return normalize({
    schemaVersion: 1,
    activeTaskId: task.id,
    tasks,
    notes: state.notes,
    buddyState: buddyForTask(task),
    updatedAt: now,
  });
}

export function releaseActive(state: AppState, now: string): AppState {
  return normalize({
    ...state,
    activeTaskId: null,
    buddyState: "idle",
    updatedAt: now,
  });
}

export function latestDone(task: Task): string {
  return task.completedSteps[task.completedSteps.length - 1] || task.currentStep || task.title;
}

function sentence(text: string): string {
  return `${text.trim().replace(/[。．.]+$/u, "")}。`;
}

export function resumeSummary(task: Task): string {
  const done = task.completedSteps[task.completedSteps.length - 1];
  const step = task.currentStep.trim();
  if (done && step) return `上次完成了${sentence(done)}下一步是${sentence(step)}`;
  if (step) return `上次停在这一步：${sentence(step)}`;
  if (done) return `上次完成了${sentence(done)}`;
  return `上次的任务是：${sentence(task.title)}`;
}
