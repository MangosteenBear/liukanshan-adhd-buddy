import {
  MAX_TASKS,
  type AppState,
  type BuddyState,
  type Task,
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

export function normalize(state: AppState): AppState {
  const tasks = state.tasks.slice(0, MAX_TASKS);
  const active = tasks.find((task) => task.id === state.activeTaskId) ?? null;
  return {
    schemaVersion: 1,
    activeTaskId: active?.id ?? null,
    tasks,
    buddyState: buddyForTask(active),
    updatedAt: state.updatedAt,
  };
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

export function confirmStep(task: Task, step: string, now: string): Task {
  return {
    ...task,
    status: "active",
    currentStep: step.trim(),
    updatedAt: now,
  };
}

export function completeStep(task: Task, now: string): Task {
  const step = task.currentStep.trim();
  return {
    ...task,
    status: "active",
    currentStep: "",
    completedSteps: step ? [...task.completedSteps, step] : task.completedSteps,
    updatedAt: now,
  };
}

export function pauseTask(task: Task, now: string): Task {
  return { ...task, status: "paused", updatedAt: now };
}

export function resumeTask(task: Task, now: string): Task {
  return { ...task, status: "active", updatedAt: now };
}

export function finishTask(task: Task, now: string): Task {
  return { ...task, status: "completed", updatedAt: now };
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
