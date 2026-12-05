import type { DesktopBuddyApi } from "./types";

declare global {
  interface Window {
    desktopBuddy: DesktopBuddyApi;
  }
}

export {};
