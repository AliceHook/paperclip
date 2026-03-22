export interface CostEvent {
  id: string;
  companyId: string;
  agentId: string;
  issueId: string | null;
  projectId: string | null;
  goalId: string | null;
  billingCode: string | null;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costCents: number;
  occurredAt: Date;
  createdAt: Date;
}

export interface CostSummary {
  companyId: string;
  spendCents: number;
  budgetCents: number;
  utilizationPercent: number;
}

export interface CostByAgent {
  agentId: string;
  agentName: string | null;
  agentStatus: string | null;
  costCents: number;
  inputTokens: number;
  outputTokens: number;
  apiRunCount: number;
  subscriptionRunCount: number;
  subscriptionInputTokens: number;
  subscriptionOutputTokens: number;
}

export type CostDashboardPeriod = "day" | "week" | "month";

export interface CostDashboardBucketAgent {
  agentId: string;
  agentName: string | null;
  costCents: number;
}

export interface CostDashboardBucket {
  bucketStart: string;
  bucketLabel: string;
  totalCostCents: number;
  agents: CostDashboardBucketAgent[];
}

export interface CostEfficiencyPoint {
  bucketStart: string;
  bucketLabel: string;
  totalCostCents: number;
  successfulRuns: number;
  totalRuns: number;
  outputTokensPerDollar: number;
  successfulRunsPerDollar: number;
}

export interface LiveCostRun {
  runId: string;
  agentId: string;
  agentName: string | null;
  issueId: string | null;
  issueIdentifier: string | null;
  issueTitle: string | null;
  model: string | null;
  startedAt: Date | string | null;
  status: string;
  estimatedCostCents: number;
  estimatedRateCentsPerHour: number;
}

export interface CostDashboardTopRun {
  runId: string;
  agentId: string;
  agentName: string | null;
  issueId: string | null;
  issueIdentifier: string | null;
  issueTitle: string | null;
  model: string | null;
  status: string;
  startedAt: Date | string | null;
  finishedAt: Date | string | null;
  durationMs: number | null;
  inputTokens: number;
  outputTokens: number;
  costCents: number;
  pricedFrom: "usage" | "pricing_table" | "unknown";
}

export interface CostDashboard {
  companyId: string;
  period: CostDashboardPeriod;
  snapshotAt: string;
  summary: {
    selectedRangeSpendCents: number;
    monthSpendCents: number;
    allTimeSpendCents: number;
    budgetCents: number;
    utilizationPercent: number;
    activeRunEstimateCents: number;
    activeRunCount: number;
  };
  breakdown: CostDashboardBucket[];
  efficiency: CostEfficiencyPoint[];
  liveRuns: LiveCostRun[];
  topRuns: CostDashboardTopRun[];
  pricing: {
    pricedRunCount: number;
    unpricedRunCount: number;
  };
}

export interface CostDashboardRunSummary {
  runId: string;
  agentId: string;
  agentName: string | null;
  issueId: string | null;
  model: string | null;
  provider: string | null;
  billingType: string | null;
  status: string;
  startedAt: Date | null;
  finishedAt: Date | null;
  createdAt: Date;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  costCents: number;
}

export interface CostDashboardPoint {
  bucketStart: string;
  costCents: number;
  runCount: number;
  inputTokens: number;
  outputTokens: number;
  cumulativeCostCents: number;
}

export interface CostDashboardBarSegment {
  agentId: string;
  agentName: string | null;
  costCents: number;
}

export interface CostDashboardBarBucket {
  bucketStart: string;
  totalCostCents: number;
  segments: CostDashboardBarSegment[];
}

export interface CostDashboardLiveMeter {
  currentSpendCents: number;
  budgetCents: number;
  utilizationPercent: number;
  activeRunCount: number;
  queuedRunCount: number;
  burnRateCentsPerHour: number;
  lastCostAt: Date | null;
}

export interface CostDashboardData {
  companyId: string;
  range: {
    from: Date | null;
    to: Date | null;
    bucketSize: "hour" | "day" | "week";
  };
  totals: {
    spendCents: number;
    budgetCents: number;
    utilizationPercent: number;
    runCount: number;
    inputTokens: number;
    outputTokens: number;
  };
  liveMeter: CostDashboardLiveMeter;
  agentTotals: Array<{
    agentId: string;
    agentName: string | null;
    costCents: number;
  }>;
  stackedBarBuckets: CostDashboardBarBucket[];
  trendPoints: CostDashboardPoint[];
  topRuns: CostDashboardRunSummary[];
}
