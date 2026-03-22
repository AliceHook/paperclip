import type { CostDashboardPeriod } from "./types/cost.js";

export interface ModelPricing {
  modelId: string;
  label: string;
  inputUsdPerMillion: number;
  outputUsdPerMillion: number;
  cachedInputUsdPerMillion?: number;
}

const MODEL_PRICING_TABLE: Record<string, ModelPricing> = {
  "claude-opus-4-6": {
    modelId: "claude-opus-4-6",
    label: "Claude Opus 4.6",
    inputUsdPerMillion: 15,
    outputUsdPerMillion: 75,
    cachedInputUsdPerMillion: 1.5,
  },
  "claude-sonnet-4-6": {
    modelId: "claude-sonnet-4-6",
    label: "Claude Sonnet 4.6",
    inputUsdPerMillion: 3,
    outputUsdPerMillion: 15,
    cachedInputUsdPerMillion: 0.3,
  },
  "claude-haiku-4-6": {
    modelId: "claude-haiku-4-6",
    label: "Claude Haiku 4.6",
    inputUsdPerMillion: 0.8,
    outputUsdPerMillion: 4,
    cachedInputUsdPerMillion: 0.08,
  },
  "claude-sonnet-4-5-20250929": {
    modelId: "claude-sonnet-4-5-20250929",
    label: "Claude Sonnet 4.5",
    inputUsdPerMillion: 3,
    outputUsdPerMillion: 15,
    cachedInputUsdPerMillion: 0.3,
  },
  "claude-haiku-4-5-20251001": {
    modelId: "claude-haiku-4-5-20251001",
    label: "Claude Haiku 4.5",
    inputUsdPerMillion: 0.8,
    outputUsdPerMillion: 4,
    cachedInputUsdPerMillion: 0.08,
  },
  "anthropic/claude-opus-4-1": {
    modelId: "anthropic/claude-opus-4-1",
    label: "Anthropic Claude Opus 4.1",
    inputUsdPerMillion: 15,
    outputUsdPerMillion: 75,
    cachedInputUsdPerMillion: 1.5,
  },
  "anthropic/claude-sonnet-4-5": {
    modelId: "anthropic/claude-sonnet-4-5",
    label: "Anthropic Claude Sonnet 4.5",
    inputUsdPerMillion: 3,
    outputUsdPerMillion: 15,
    cachedInputUsdPerMillion: 0.3,
  },
  "anthropic/claude-haiku-4-5": {
    modelId: "anthropic/claude-haiku-4-5",
    label: "Anthropic Claude Haiku 4.5",
    inputUsdPerMillion: 0.8,
    outputUsdPerMillion: 4,
    cachedInputUsdPerMillion: 0.08,
  },
  "gpt-5": {
    modelId: "gpt-5",
    label: "OpenAI GPT-5",
    inputUsdPerMillion: 1.25,
    outputUsdPerMillion: 10,
    cachedInputUsdPerMillion: 0.125,
  },
  "gpt-5-mini": {
    modelId: "gpt-5-mini",
    label: "OpenAI GPT-5 mini",
    inputUsdPerMillion: 0.25,
    outputUsdPerMillion: 2,
    cachedInputUsdPerMillion: 0.025,
  },
  "gpt-5-nano": {
    modelId: "gpt-5-nano",
    label: "OpenAI GPT-5 nano",
    inputUsdPerMillion: 0.05,
    outputUsdPerMillion: 0.4,
    cachedInputUsdPerMillion: 0.005,
  },
  "openai/gpt-5": {
    modelId: "openai/gpt-5",
    label: "OpenAI GPT-5",
    inputUsdPerMillion: 1.25,
    outputUsdPerMillion: 10,
    cachedInputUsdPerMillion: 0.125,
  },
  "openai/gpt-5-mini": {
    modelId: "openai/gpt-5-mini",
    label: "OpenAI GPT-5 mini",
    inputUsdPerMillion: 0.25,
    outputUsdPerMillion: 2,
    cachedInputUsdPerMillion: 0.025,
  },
  "openai/gpt-5-nano": {
    modelId: "openai/gpt-5-nano",
    label: "OpenAI GPT-5 nano",
    inputUsdPerMillion: 0.05,
    outputUsdPerMillion: 0.4,
    cachedInputUsdPerMillion: 0.005,
  },
};

const MODEL_ALIASES: Record<string, string> = {
  "claude-opus-4.6": "claude-opus-4-6",
  "claude-sonnet-4.6": "claude-sonnet-4-6",
  "claude-haiku-4.6": "claude-haiku-4-6",
  "claude-sonnet-4.5": "claude-sonnet-4-5-20250929",
  "claude-haiku-4.5": "claude-haiku-4-5-20251001",
};

export interface UsageMetrics {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  totalTokens: number;
  model: string | null;
  costUsd: number | null;
}

function readNumber(record: Record<string, unknown> | null | undefined, ...keys: string[]) {
  if (!record) return 0;
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim()) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return 0;
}

function readString(record: Record<string, unknown> | null | undefined, ...keys: string[]) {
  if (!record) return null;
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

export function normalizeModelId(model: string | null | undefined) {
  if (!model) return null;
  const normalized = model.trim().toLowerCase();
  if (!normalized) return null;
  return MODEL_ALIASES[normalized] ?? normalized;
}

export function getModelPricing(model: string | null | undefined): ModelPricing | null {
  const normalized = normalizeModelId(model);
  if (!normalized) return null;
  return MODEL_PRICING_TABLE[normalized] ?? null;
}

export function extractUsageMetrics(
  usage: Record<string, unknown> | null | undefined,
  result?: Record<string, unknown> | null | undefined,
): UsageMetrics {
  const inputTokens = readNumber(usage, "inputTokens", "input_tokens");
  const outputTokens = readNumber(usage, "outputTokens", "output_tokens");
  const cachedInputTokens = readNumber(
    usage,
    "cachedInputTokens",
    "cached_input_tokens",
    "cacheReadInputTokens",
    "cache_read_input_tokens",
  );
  const totalTokens =
    readNumber(usage, "totalTokens", "total_tokens") || inputTokens + outputTokens + cachedInputTokens;
  const costUsd =
    readNumber(usage, "costUsd", "cost_usd", "total_cost_usd") ||
    readNumber(result, "costUsd", "cost_usd", "total_cost_usd") ||
    0;
  const model = readString(usage, "model", "modelId") ?? readString(result, "model", "modelId");
  return {
    inputTokens,
    outputTokens,
    cachedInputTokens,
    totalTokens,
    model,
    costUsd: costUsd > 0 ? costUsd : null,
  };
}

export function estimateUsageCostUsd(input: {
  model: string | null | undefined;
  inputTokens?: number;
  outputTokens?: number;
  cachedInputTokens?: number;
}) {
  const pricing = getModelPricing(input.model);
  if (!pricing) return null;
  const inputCost = ((input.inputTokens ?? 0) / 1_000_000) * pricing.inputUsdPerMillion;
  const outputCost = ((input.outputTokens ?? 0) / 1_000_000) * pricing.outputUsdPerMillion;
  const cachedRate = pricing.cachedInputUsdPerMillion ?? pricing.inputUsdPerMillion;
  const cachedCost = ((input.cachedInputTokens ?? 0) / 1_000_000) * cachedRate;
  return inputCost + outputCost + cachedCost;
}

export function estimateUsageCostCents(input: {
  model: string | null | undefined;
  inputTokens?: number;
  outputTokens?: number;
  cachedInputTokens?: number;
}) {
  const usd = estimateUsageCostUsd(input);
  return usd == null ? null : Math.max(0, Math.round(usd * 100));
}

export function resolveRunCost(input: {
  usageJson?: Record<string, unknown> | null;
  resultJson?: Record<string, unknown> | null;
}) {
  const metrics = extractUsageMetrics(input.usageJson, input.resultJson);
  if (metrics.costUsd != null) {
    return {
      ...metrics,
      costCents: Math.max(0, Math.round(metrics.costUsd * 100)),
      pricedFrom: "usage" as const,
    };
  }
  const pricedCostCents = estimateUsageCostCents(metrics);
  if (pricedCostCents != null) {
    return {
      ...metrics,
      costCents: pricedCostCents,
      pricedFrom: "pricing_table" as const,
    };
  }
  return {
    ...metrics,
    costCents: 0,
    pricedFrom: "unknown" as const,
  };
}

export function periodWindowCount(period: CostDashboardPeriod) {
  if (period === "day") return 14;
  if (period === "week") return 12;
  return 12;
}

export function startOfPeriod(date: Date, period: CostDashboardPeriod) {
  const utc = new Date(date);
  if (period === "day") {
    return new Date(Date.UTC(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate()));
  }
  if (period === "week") {
    const day = utc.getUTCDay();
    const diff = (day + 6) % 7;
    return new Date(Date.UTC(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate() - diff));
  }
  return new Date(Date.UTC(utc.getUTCFullYear(), utc.getUTCMonth(), 1));
}

export function addPeriods(date: Date, period: CostDashboardPeriod, count: number) {
  if (period === "day") return new Date(date.getTime() + count * 24 * 60 * 60 * 1000);
  if (period === "week") return new Date(date.getTime() + count * 7 * 24 * 60 * 60 * 1000);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + count, 1));
}

export function formatBucketLabel(date: Date, period: CostDashboardPeriod) {
  if (period === "day") {
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  }
  if (period === "week") {
    const end = addPeriods(date, "week", 1);
    const endLabel = new Date(end.getTime() - 24 * 60 * 60 * 1000);
    return `${date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}-${endLabel.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}`;
  }
  return date.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
}

export const modelPricingTable = MODEL_PRICING_TABLE;
