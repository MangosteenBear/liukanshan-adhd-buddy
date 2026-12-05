export type BuddyState = "idle" | "working" | "paused" | "completed";

export type TaskStatus = "active" | "paused" | "completed";

export type StepMode = "start" | "shrink" | "unstick";

export type SuggestedAction = "start" | "continue" | "pause";

export type AiSource = "model" | "fallback" | "demo";

export type WindowLayout = "collapsed" | "expanded";

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  currentStep: string;
  completedSteps: string[];
  lastUserNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppState {
  schemaVersion: 1;
  activeTaskId: string | null;
  tasks: Task[];
  buddyState: BuddyState;
  updatedAt: string;
}

export interface ProposeStepInput {
  requestId: string;
  taskTitle: string;
  currentStep?: string;
  userMessage: string;
  mode: StepMode;
}

export interface AiStepResult {
  requestId: string;
  message: string;
  nextStep: string;
  suggestedAction: SuggestedAction;
  source: AiSource;
}

export interface LoadResult {
  state: AppState;
  notice: string | null;
}

export interface DesktopBuddyApi {
  loadState(): Promise<LoadResult>;
  saveState(state: AppState): Promise<AppState>;
  proposeStep(input: ProposeStepInput): Promise<AiStepResult>;
  shrinkStep(input: ProposeStepInput): Promise<AiStepResult>;
  unstick(input: ProposeStepInput): Promise<AiStepResult>;
  setBuddyState(state: BuddyState): Promise<void>;
  closePanel(): Promise<void>;
  setLayout(layout: WindowLayout): Promise<void>;
  setIgnoreMouseEvents(ignore: boolean): Promise<void>;
  moveBy(dx: number, dy: number): Promise<void>;
}

export const MAX_TASKS = 8;

export const createInitialAppState = (): AppState => ({
  schemaVersion: 1,
  activeTaskId: null,
  tasks: [],
  buddyState: "idle",
  updatedAt: new Date().toISOString(),
});
