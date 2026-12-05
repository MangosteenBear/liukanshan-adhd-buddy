import { app, BrowserWindow } from "electron";
import { createInitialAppState, type AppState } from "../shared/types";
import { registerIpcHandlers } from "./ipc";
import { userConfigPath } from "./services/ai-config";
import { loadState, stateFilePath } from "./services/storage-service";
import { createMainWindow, getMainWindow } from "./window";

const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else {
  let appState: AppState = createInitialAppState();
  let loadNotice: string | null = null;

  app.on("second-instance", () => {
    const window = getMainWindow();
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.show();
  });

  app.whenReady().then(async () => {
    const loaded = await loadState();
    appState = loaded.state;
    loadNotice = loaded.notice;
    console.log(`[buddy] state: ${stateFilePath()}`);
    console.log(`[buddy] config: ${userConfigPath()}`);
    registerIpcHandlers({
      getState: () => appState,
      getNotice: () => loadNotice,
      setState: (next) => {
        appState = next;
      },
    });
    createMainWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
