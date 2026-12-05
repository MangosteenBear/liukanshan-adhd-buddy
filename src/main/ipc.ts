import { ipcMain } from "electron";
import { IPC_CHANNELS } from "../shared/ipc";
import type { AppState, BuddyState, StepMode, WindowLayout } from "../shared/types";
import { appStateSchema, proposeStepSchema } from "../shared/validators";
import { loadAiConfig } from "./services/ai-config";
import { createProposal, fallbackProposal } from "./services/ai-gateway";
import { saveState } from "./services/storage-service";
import { prepareForSave } from "./services/task-service";
import { moveWindowBy, setWindowIgnoreMouse, setWindowLayout } from "./window";

interface StateStore {
  getState(): AppState;
  getNotice(): string | null;
  setState(state: AppState): void;
}

const BUDDY_STATES = new Set<BuddyState>(["idle", "working", "paused", "completed"]);

function asRecord(payload: unknown): Record<string, unknown> {
  return payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
}

async function propose(mode: StepMode, payload: unknown) {
  const source = asRecord(payload);
  const parsed = proposeStepSchema.safeParse({ ...source, mode });
  if (!parsed.success) {
    return fallbackProposal({
      requestId: typeof source.requestId === "string" ? source.requestId : "invalid",
      taskTitle: typeof source.taskTitle === "string" ? source.taskTitle : "",
      currentStep: typeof source.currentStep === "string" ? source.currentStep : undefined,
      userMessage: typeof source.userMessage === "string" ? source.userMessage : "",
      mode,
    });
  }
  return createProposal(parsed.data, loadAiConfig());
}

export function registerIpcHandlers(store: StateStore): void {
  ipcMain.handle(IPC_CHANNELS.stateLoad, () => ({ state: store.getState(), notice: store.getNotice() }));

  ipcMain.handle(IPC_CHANNELS.stateSave, async (_event, payload: unknown) => {
    const parsed = appStateSchema.safeParse(payload);
    if (!parsed.success) throw new Error("还没能保存，请再试一次");
    const saved = await saveState(prepareForSave(parsed.data));
    store.setState(saved);
    return saved;
  });

  ipcMain.handle(IPC_CHANNELS.buddySetState, async (_event, state: BuddyState) => {
    if (!BUDDY_STATES.has(state)) throw new Error("无法切换角色状态");
    const saved = await saveState(
      prepareForSave({
        ...store.getState(),
        buddyState: state,
        updatedAt: new Date().toISOString(),
      }),
    );
    store.setState(saved);
  });

  ipcMain.handle(IPC_CHANNELS.aiProposeStep, (_event, payload: unknown) => propose("start", payload));
  ipcMain.handle(IPC_CHANNELS.aiShrinkStep, (_event, payload: unknown) => propose("shrink", payload));
  ipcMain.handle(IPC_CHANNELS.aiUnstick, (_event, payload: unknown) => propose("unstick", payload));

  ipcMain.handle(IPC_CHANNELS.windowClosePanel, () => {
    setWindowLayout("collapsed");
  });

  ipcMain.handle(IPC_CHANNELS.windowSetLayout, (_event, layout: WindowLayout) => {
    if (layout !== "collapsed" && layout !== "expanded") return;
    setWindowLayout(layout);
  });

  ipcMain.handle(IPC_CHANNELS.windowSetIgnoreMouse, (_event, ignore: unknown) => {
    if (typeof ignore !== "boolean") return;
    setWindowIgnoreMouse(ignore);
  });

  ipcMain.handle(IPC_CHANNELS.windowMoveBy, (_event, dx: unknown, dy: unknown) => {
    if (typeof dx !== "number" || typeof dy !== "number") return;
    moveWindowBy(dx, dy);
  });
}
