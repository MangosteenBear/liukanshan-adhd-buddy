import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { timerSnapshotSchema, type TimerSnapshot } from "../../shared/timer";

export class TimerStorage {
  constructor(private readonly file: string) {}

  load(): TimerSnapshot | null {
    try {
      return timerSnapshotSchema.parse(JSON.parse(readFileSync(this.file, "utf8")));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      try {
        renameSync(this.file, `${this.file}.corrupt-${Date.now()}`);
      } catch {
        // An inaccessible timer file must never prevent the task file from loading.
      }
      throw error;
    }
  }

  save(snapshot: TimerSnapshot | null): void {
    if (!snapshot) {
      rmSync(this.file, { force: true });
      return;
    }

    const temporary = `${this.file}.tmp`;
    try {
      mkdirSync(path.dirname(this.file), { recursive: true });
      writeFileSync(temporary, JSON.stringify(snapshot), { encoding: "utf8", flush: true });
      renameSync(temporary, this.file);
    } catch (error) {
      // A previous checkpoint can describe an already ended or restarted round.
      for (const file of [temporary, this.file]) {
        try {
          rmSync(file, { force: true });
        } catch {
          // Report the write failure to the UI, even if cleanup is also unavailable.
        }
      }
      throw error;
    }
  }
}
