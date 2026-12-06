import { z } from "zod";
import { normalize } from "./task";
import { HELP_INTENTS, createDefaultPetSettings, type AppState, type PetSettings } from "./types";

const taskSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  status: z.enum(["active", "paused", "completed"]),
  currentStep: z.string(),
  stepId: z.string().min(1).optional(),
  completedSteps: z.array(z.string()),
  lastUserNote: z.string().optional(),
  bookmark: z.object({
    done: z.string(),
    difficulty: z.string().optional(),
    nextAction: z.string(),
  }).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const parkedNoteSchema = z.object({
  id: z.string().min(1),
  text: z.string(),
  createdAt: z.string(),
});

export const appStateSchema = z.object({
  schemaVersion: z.literal(1),
  activeTaskId: z.string().nullable(),
  tasks: z.array(taskSchema),
  notes: z.array(parkedNoteSchema).optional(),
  buddyState: z.enum(["idle", "working", "paused", "completed"]),
  updatedAt: z.string(),
});

export const proposeStepSchema = z.object({
  requestId: z.string().min(1),
  taskTitle: z.string(),
  currentStep: z.string().optional(),
  userMessage: z.string(),
  mode: z.enum(["start", "shrink", "unstick"]),
  intent: z.enum(HELP_INTENTS).optional(),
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

const petSettingsSchema = z.object({
  reduceMotion: z.boolean(),
  doNotDisturb: z.boolean(),
  hidden: z.boolean(),
  companion: z.enum(["quiet", "arranged"]).optional(),
});

export function readPetSettings(value: unknown): PetSettings | null {
  const parsed = petSettingsSchema.safeParse(value);
  if (!parsed.success) return null;
  return { ...createDefaultPetSettings(), ...parsed.data, companion: parsed.data.companion ?? "arranged" };
}

export const reminderDraftSchema = z.object({
  kind: z.enum(["return", "departure"]),
  purpose: z.string().trim().min(1).max(80),
  eventAt: z.string().min(1),
  leadMinutes: z.number().int().min(0).max(180).optional(),
});

export const reminderActivitySchema = z.object({
  composing: z.boolean(),
  still: z.boolean(),
});

export function parseModelPayload(text: string): z.infer<typeof modelResultSchema> {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("模型没有返回 JSON");
  return modelResultSchema.parse(JSON.parse(match[0]));
}
