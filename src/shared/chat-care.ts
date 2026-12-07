import type { PetSettings, Task } from "./types";

export type WelcomeAction = "start" | "quiet" | "continue";

export interface ChatWelcome {
  message: string;
  step: string | null;
}

export function welcomeFor(task: Task | null): ChatWelcome {
  const step = task?.status !== "completed" ? task?.currentStep.trim() : "";
  return step
    ? { message: "你回来啦，我在呢。上次停在这里，想接着来，还是先歇一会儿？", step }
    : { message: "你来啦，我在呢。现在想先理一件事，还是先歇一会儿？", step: null };
}

export function shouldAutoWelcome(settings: PetSettings): boolean {
  return !settings.hidden && !settings.doNotDisturb && settings.companion !== "quiet";
}

export const WAIT_MESSAGE = "收到啦，让我捋一捋小思路。你不用一直盯着我。";
export const LONG_WAIT_MESSAGE = "这次想得久一点，我还在。你可以先歇一会儿。";
export const LONG_WAIT_MS = 8000;
