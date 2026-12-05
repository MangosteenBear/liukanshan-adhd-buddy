export const IPC_CHANNELS = {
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

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];
