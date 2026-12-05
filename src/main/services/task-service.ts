import type { AppState } from "../../shared/types";
import { normalize } from "../../shared/task";

export function prepareForSave(state: AppState): AppState {
  return normalize(state);
}
