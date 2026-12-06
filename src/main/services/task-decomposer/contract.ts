export type StepMode = "start" | "shrink" | "unstick";

export type HelpIntent = "auto" | "refuse" | "support" | "resume" | "clarify" | "tooMany" | "explain" | "prepare" | "shrink" | "draft" | "alternative";

export interface ProposeStepInput {
  requestId: string;
  taskTitle: string;
  currentStep?: string;
  userMessage: string;
  mode: StepMode;
  intent?: HelpIntent;
}

export interface AiStepResult {
  requestId: string;
  message: string;
  nextStep: string;
  suggestedAction: "start" | "continue" | "pause";
  source: "model" | "fallback" | "demo";
}

export interface ChatMessage {
  role: "system" | "user";
  content: string;
}
