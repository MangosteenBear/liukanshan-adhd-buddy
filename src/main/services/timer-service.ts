import { randomUUID } from "node:crypto";
import { uptime } from "node:os";
import { performance } from "node:perf_hooks";
import {
  sameStep, timerStep, type TimerCommand, type TimerEvent, type TimerSession,
  type TimerSnapshot, type TimerStep, type TimerUpdate, type TimerView,
} from "../../shared/timer";
import type { AppState } from "../../shared/types";

const focusDurations = { 5: 300_000, 10: 600_000, 15: 900_000 } as const;
const checkpointMs = 5_000;
const maxRecoveryAgeMs = 15_000;
const snapshotLifetimeMs = 7 * 24 * 60 * 60 * 1000;

interface TimerClock {
  now(): number;
  wall(): number;
  uptimeMs(): number;
}

const systemClock: TimerClock = {
  now: () => performance.now(),
  wall: () => Date.now(),
  uptimeMs: () => uptime() * 1000,
};

interface TimerPersistence {
  load(): TimerSnapshot | null;
  save(snapshot: TimerSnapshot | null): void;
}

export class TimerService {
  private view: TimerView = { revision: 0, session: null, notice: null, saveFailed: false };
  private deadline = 0;
  private lastObserved = 0;
  private lastCheckpoint = 0;
  private taskSaving = false;

  constructor(
    private readonly storage: TimerPersistence,
    private readonly notify: (update: TimerUpdate) => void,
    private readonly clock: TimerClock = systemClock,
  ) {}

  restore(state: AppState): void {
    try {
      const saved = this.storage.load();
      if (!saved) return;
      const { session } = saved;
      const age = this.clock.wall() - saved.savedAt;
      const uptimeAge = this.clock.uptimeMs() - saved.uptimeMs;
      // Windows reports uptime in whole seconds. Leave room for its rounding.
      const freshCheckpoint = age >= 0 && age <= maxRecoveryAgeMs && uptimeAge >= 0
        && uptimeAge < maxRecoveryAgeMs && Math.abs(uptimeAge - age) <= 1_000;
      if (!sameStep(session.step, timerStep(state, true)) || age > snapshotLifetimeMs
          || (session.status === "running" && !freshCheckpoint)) {
        this.commit(null, "discarded");
        return;
      }
      if (session.status === "elapsed") {
        this.commit(session);
        return;
      }
      this.commit({ ...session, status: "paused" }, "restored");
    } catch {
      this.publish({ notice: "discarded" });
    }
  }

  read(): TimerView {
    this.tick();
    return this.view;
  }

  tick(): void {
    const session = this.view.session;
    if (session?.status !== "running") return;
    const now = this.clock.now();
    const remainingMs = this.remaining(now);
    this.lastObserved = now;
    if (remainingMs === 0) {
      this.expire(session, true);
      return;
    }
    let saveFailed = this.view.saveFailed;
    if (now - this.lastCheckpoint >= checkpointMs) {
      saveFailed = !this.persist({ ...session, remainingMs });
    }
    if (Math.ceil(remainingMs / 1000) !== Math.ceil(session.remainingMs / 1000) || saveFailed !== this.view.saveFailed) {
      this.publish({ session: { ...session, remainingMs }, saveFailed });
    }
  }

  command(command: TimerCommand, state: AppState): TimerView {
    if (this.taskSaving) return this.view;
    this.tick();
    const session = this.view.session;
    const current = timerStep(state);
    if (command.type === "start") {
      if (!session && sameStep(command.step, current)) {
        this.start(command.step, "focus", focusDurations[command.minutes]);
      }
      return this.view;
    }
    if (command.type === "hold") {
      if (session && sameStep(command.step, current) && sameStep(command.step, session.step)) this.interrupt();
      return this.view;
    }
    if (!session || session.id !== command.sessionId || !sameStep(current, session.step)) return this.view;

    switch (command.type) {
      case "pause":
        this.interrupt();
        break;
      case "resume":
        if (session.status === "paused") this.run(session);
        break;
      case "end":
        this.commit(null, session.phase === "break" ? "break-ended" : null);
        break;
      case "extend":
        if (session.status === "elapsed") this.start(session.step, "focus", focusDurations[5]);
        break;
      case "break":
        if (session.status === "elapsed") this.start(session.step, "break", 180_000);
        break;
    }
    return this.view;
  }

  interrupt(useLastObservation = false): void {
    const session = this.view.session;
    if (session?.status !== "running") return;
    const remainingMs = this.remaining(useLastObservation ? this.lastObserved : this.clock.now());
    if (remainingMs === 0) this.expire(session, false);
    else this.commit({ ...session, remainingMs, status: "paused" });
  }

  async saveTaskChange(
    next: AppState,
    save: () => Promise<AppState>,
    accept: (state: AppState) => void,
  ): Promise<AppState> {
    if (this.taskSaving) throw new Error("还没能保存，请再试一次");
    const session = this.view.session;
    const nextStep = timerStep(next, true);
    const replacesStep = !!session && !sameStep(session.step, nextStep);
    this.taskSaving = true;
    if (session?.status === "running") this.interrupt();
    try {
      const saved = await save();
      accept(saved);
      if (replacesStep || (!sameStep(nextStep, this.noticeStep) && this.view.notice === "break-ended")) {
        this.commit(null);
      }
      return saved;
    } catch (error) {
      this.interrupt();
      throw error;
    } finally {
      this.taskSaving = false;
    }
  }

  private noticeStep: TimerStep | null = null;

  private remaining(now: number): number {
    return Math.max(0, this.deadline - now);
  }

  private start(step: TimerStep, phase: TimerSession["phase"], durationMs: TimerSession["durationMs"]): void {
    this.run({ id: randomUUID(), step, phase, durationMs, remainingMs: durationMs, status: "running" });
  }

  private run(session: TimerSession): void {
    this.lastObserved = this.clock.now();
    this.deadline = this.lastObserved + session.remainingMs;
    this.commit({ ...session, status: "running" });
  }

  private expire(session: TimerSession, alert: boolean): void {
    if (session.phase === "break") this.commit(null, "break-ended", alert ? "break-ended" : undefined);
    else this.commit({ ...session, remainingMs: 0, status: "elapsed" }, null, alert ? "focus-ended" : undefined);
  }

  private persist(session: TimerSession | null): boolean {
    this.lastCheckpoint = this.clock.now();
    try {
      this.storage.save(session ? {
        version: 1, session, savedAt: this.clock.wall(), uptimeMs: this.clock.uptimeMs(),
      } : null);
      return true;
    } catch {
      return false;
    }
  }

  private commit(session: TimerSession | null, notice: TimerView["notice"] = null, event?: TimerEvent): void {
    this.noticeStep = notice === "break-ended" ? this.view.session?.step ?? null : null;
    this.publish({ session, notice, saveFailed: !this.persist(session) }, event);
  }

  private publish(changes: Partial<TimerView>, event?: TimerEvent): void {
    this.view = { ...this.view, ...changes, revision: this.view.revision + 1 };
    this.notify({ view: this.view, event });
  }
}
