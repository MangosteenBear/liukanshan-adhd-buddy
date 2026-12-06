import { app, BrowserWindow, screen } from "electron";
import path from "node:path";
import type { WindowLayout } from "../shared/types";

const DEV_SERVER_URL = "http://127.0.0.1:5173";
const COLLAPSED = { width: 156, height: 176 };
const EXPANDED = { width: 392, height: 640 };

let mainWindow: BrowserWindow | null = null;

export function getMainWindow(): BrowserWindow | null {
  return mainWindow;
}

export function createMainWindow(visible = true): BrowserWindow {
  const workArea = screen.getPrimaryDisplay().workArea;
  const window = new BrowserWindow({
    x: workArea.x + workArea.width - COLLAPSED.width - 16,
    y: workArea.y + workArea.height - COLLAPSED.height - 16,
    width: COLLAPSED.width,
    height: COLLAPSED.height,
    frame: false,
    transparent: true,
    resizable: false,
    movable: true,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    thickFrame: false,
    roundedCorners: false,
    show: false,
    backgroundColor: "#00000000",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, "../preload/preload.js"),
    },
  });

  mainWindow = window;
  window.setAlwaysOnTop(true, "floating");
  window.once("ready-to-show", () => {
    window.setIgnoreMouseEvents(true, { forward: true });
    if (visible) window.show();
  });
  window.on("closed", () => {
    if (mainWindow === window) mainWindow = null;
  });

  if (!app.isPackaged) {
    void window.loadURL(DEV_SERVER_URL);
  } else {
    void window.loadFile(path.join(__dirname, "../../renderer/index.html"));
  }

  return window;
}

export function setWindowLayout(layout: WindowLayout): void {
  const window = mainWindow;
  if (!window) return;
  const size = layout === "expanded" ? EXPANDED : COLLAPSED;
  const bounds = window.getBounds();
  const workArea = screen.getDisplayMatching(bounds).workArea;
  let x = bounds.x + bounds.width - size.width;
  let y = bounds.y + bounds.height - size.height;
  if (x < workArea.x) x = workArea.x;
  if (y < workArea.y) y = workArea.y;
  if (x + size.width > workArea.x + workArea.width) x = workArea.x + workArea.width - size.width;
  if (y + size.height > workArea.y + workArea.height) y = workArea.y + workArea.height - size.height;
  window.setBounds({ x: Math.round(x), y: Math.round(y), width: size.width, height: size.height });
}

export function moveWindowBy(dx: number, dy: number): void {
  const window = mainWindow;
  if (!window || !Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) return;
  const [x, y] = window.getPosition();
  window.setPosition(Math.round(x + dx), Math.round(y + dy));
}

export function setWindowIgnoreMouse(ignore: boolean): void {
  mainWindow?.setIgnoreMouseEvents(ignore, { forward: true });
}
