export type Aggressiveness = "low" | "normal" | "high";

export interface TrimConfig {
  aggressiveness: Aggressiveness;
  preserveBlankLines: boolean;
  removeBoxDrawing: boolean;
  flattenClaudeCodePrompts: boolean;
}

export interface TrimResult {
  original: string;
  trimmed: string;
  wasTransformed: boolean;
}
