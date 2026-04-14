export type ContextLayerLevel = "L0" | "L1" | "L2" | "L3";

export interface ContextSection {
  key: string;
  content: string;
  tokenCount: number;
  priority: number;
  source: string;
}

export interface ContextLayer {
  level: ContextLayerLevel;
  label: string;
  tokenBudget: number;
  tokenCount: number;
  sections: ContextSection[];
}

export interface ContextAssemblyResult {
  layers: ContextLayer[];
  totalTokens: number;
  truncatedSections: string[];
  warnings: string[];
}

export interface ContextPolicy {
  maxTokenBudget?: number;
  enabledLayers?: ContextLayerLevel[];
}
