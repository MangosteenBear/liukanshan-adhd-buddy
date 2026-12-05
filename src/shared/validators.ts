import { z } from "zod";
import { normalize } from "./task";
import type { AppState } from "./types";

const taskSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  status: z.enum(["active", "paused", "completed"]),
  currentStep: z.string(),
  completedSteps: z.array(z.string()),
  lastUserNote: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const appStateSchema = z.object({
  schemaVersion: z.literal(1),
  activeTaskId: z.string().nullable(),
  tasks: z.array(taskSchema),
  buddyState: z.enum(["idle", "working", "paused", "completed"]),
  updatedAt: z.string(),
});

export const proposeStepSchema = z.object({
  requestId: z.string().min(1),
  taskTitle: z.string(),
  currentStep: z.string().optional(),
  userMessage: z.string(),
  mode: z.enum(["start", "shrink", "unstick"]),
});

export const modelResultSchema = z.object({
  message: z.string().min(1),
  nextStep: z.string().min(1),
  suggestedAction: z.enum(["start", "continue", "pause"]),
});

export function readAppState(text: string): AppState | null {
  try {
    const parsed = appStateSchema.safeParse(JSON.parse(text));
    if (!parsed.success) return null;
    return normalize(parsed.data);
  } catch {
    return null;
  }
}

export function parseModelPayload(text: string): z.infer<typeof modelResultSchema> {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("模型没有返回 JSON");
  return modelResultSchema.parse(JSON.parse(match[0]));
}
