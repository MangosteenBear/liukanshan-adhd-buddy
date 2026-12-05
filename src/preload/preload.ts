import { contextBridge, ipcRenderer } from "electron";
import type { AppState, BuddyState, DesktopBuddyApi, LoadResult, ProposeStepInput, WindowLayout } from "../shared/types";

const IPC_CHANNELS = {
  stateLoad: "state:load",
  stateSave: "state:save",
  aiProposeStep: "ai:propose-step",
  aiShrinkStep: "ai:shrink-step",
  aiUnstick: "ai:unstick",
  buddySetState: "buddy:set-state",
  windowClosePanel: "window:close-panel",
  windowSetLayout: "window:set-layout",
  windowSetIgnoreMouse: "window:set-ignore-mouse",
  windowMoveBy: "window:move-by",
} as const;

const api: DesktopBuddyApi = {
  loadState: () => ipcRenderer.invoke(IPC_CHANNELS.stateLoad) as Promise<LoadResult>,
  saveState: (state: AppState) => ipcRenderer.invoke(IPC_CHANNELS.stateSave, state) as Promise<AppState>,
  proposeStep: (input: ProposeStepInput) => ipcRenderer.invoke(IPC_CHANNELS.aiProposeStep, input),
  shrinkStep: (input: ProposeStepInput) => ipcRenderer.invoke(IPC_CHANNELS.aiShrinkStep, input),
  unstick: (input: ProposeStepInput) => ipcRenderer.invoke(IPC_CHANNELS.aiUnstick, input),
  setBuddyState: (state: BuddyState) => ipcRenderer.invoke(IPC_CHANNELS.buddySetState, state),
  closePanel: () => ipcRenderer.invoke(IPC_CHANNELS.windowClosePanel),
  setLayout: (layout: WindowLayout) => ipcRenderer.invoke(IPC_CHANNELS.windowSetLayout, layout),
  setIgnoreMouseEvents: (ignore: boolean) => ipcRenderer.invoke(IPC_CHANNELS.windowSetIgnoreMouse, ignore),
  moveBy: (dx: number, dy: number) => ipcRenderer.invoke(IPC_CHANNELS.windowMoveBy, dx, dy),
};

contextBridge.exposeInMainWorld("desktopBuddy", api);
