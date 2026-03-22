import { useEffect, useMemo, useState } from "react";
import { Link } from "@/lib/router";
import { useQuery } from "@tanstack/react-query";
import type { CostDashboardBucket, CostDashboardPeriod, CostEfficiencyPoint, LiveCostRun } from "@paperclipai/shared";
import { costsApi } from "../api/costs";
import { EmptyState } from "../components/EmptyState";
import { Identity } from "../components/Identity";
import { PageSkeleton } from "../components/PageSkeleton";
import { useBreadcrumbs } from "../context/BreadcrumbContext";
import { useCompany } from "../context/CompanyContext";
import { queryKeys } from "../lib/queryKeys";
import { agentUrl, cn, formatCents, formatDateTime, formatTokens, issueUrl, relativeTime } from "../lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Activity, DollarSign, TrendingUp, Zap } from "lucide-react";

const PERIOD_OPTIONS: Array<{ value: CostDashboardPeriod; label: string; subtitle: string }> = [
  { value: "day", label: "Daily", subtitle: "Last 14 days" },
  { value: "week", label: "Weekly", subtitle: "Last 12 weeks" },
  { value: "month", label: "Monthly", subtitle: "Last 12 months" },
];

function hashColor(input: string) {
  let hash = 0;
  for (let index = 0; index < input.length; index += 1) {
    hash = (hash * 31 + input.charCodeAt(index)) | 0;
  }
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue} 72% 56%)`;
}

function buildSparkline(values: number[], width: number, height: number) {
  if (values.length === 0) return "";
  const max = Math.max(...values, 1);
  return values
    .map((value, index) => {
      const x = values.length === 1 ? width / 2 : (index / (values.length - 1)) * width;
      const y = height - (value / max) * height;
      return `${x},${y}`;
    })
    .join(" ");
}

function formatRate(centsPerHour: number) {
  return `${formatCents(centsPerHour)}/hr`;
}

function SummaryCard(props: {
  icon: typeof DollarSign;
  label: string;
  value: string;
  detail: string;
  accent?: string;
}) {
  const Icon = props.icon;
  return (
    <Card className="overflow-hidden">
      <CardContent className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">{props.label}</span>
          <span
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border"
            style={{ backgroundColor: props.accent ?? "color-mix(in srgb, var(--muted) 65%, white 35%)" }}
          >
            <Icon className="h-4 w-4" />
          </span>
        </div>
        <div className="text-2xl font-semibold tracking-tight">{props.value}</div>
        <div className="mt-2 text-sm text-muted-foreground">{props.detail}</div>
      </CardContent>
    </Card>
  );
}

function StackedCostChart(props: { buckets: CostDashboardBucket[]; colors: Map<string, string> }) {
  const maxTotal = Math.max(...props.buckets.map((bucket) => bucket.totalCostCents), 1);

  return (
    <div className="space-y-3">
      <div className="flex h-64 items-end gap-2">
        {props.buckets.map((bucket) => {
          let consumed = 0;
          return (
            <div key={bucket.bucketStart} className="flex min-w-0 flex-1 flex-col items-center gap-2">
              <div className="relative flex h-52 w-full items-end overflow-hidden rounded-t-xl rounded-b-md border border-border/70 bg-muted/35">
                {bucket.agents.length === 0 ? (
                  <div className="h-2 w-full bg-border/50" />
                ) : (
                  bucket.agents.map((agent) => {
                    const height = `${(agent.costCents / maxTotal) * 100}%`;
                    const bottom = `${(consumed / maxTotal) * 100}%`;
                    consumed += agent.costCents;
                    return (
                      <div
                        key={`${bucket.bucketStart}-${agent.agentId}`}
                        className="absolute inset-x-0 rounded-sm"
                        style={{
                          height,
                          bottom,
                          backgroundColor: props.colors.get(agent.agentId) ?? hashColor(agent.agentId),
                        }}
                        title={`${agent.agentName ?? agent.agentId}: ${formatCents(agent.costCents)}`}
                      />
                    );
                  })
                )}
              </div>
              <div className="text-center text-[11px] leading-tight text-muted-foreground">{bucket.bucketLabel}</div>
              <div className="text-xs font-medium">{bucket.totalCostCents > 0 ? formatCents(bucket.totalCostCents) : "-"}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TrendLineCard(props: {
  title: string;
  description: string;
  points: Array<{ label: string; value: number }>;
  valueFormatter: (value: number) => string;
  stroke: string;
}) {
  const values = props.points.map((point) => point.value);
  const polyline = buildSparkline(values, 320, 104);
  const latest = props.points.at(-1)?.value ?? 0;

  return (
    <Card>
      <CardContent className="p-4">
        <div className="mb-3 flex items-start justify-between gap-4">
          <div>
            <div className="text-sm font-semibold">{props.title}</div>
            <div className="text-xs text-muted-foreground">{props.description}</div>
          </div>
          <div className="text-right">
            <div className="text-sm font-semibold">{props.valueFormatter(latest)}</div>
            <div className="text-[11px] text-muted-foreground">{props.points.at(-1)?.label ?? "No data"}</div>
          </div>
        </div>
        <svg viewBox="0 0 320 120" className="h-32 w-full overflow-visible">
          <path d="M0 104 H320" stroke="var(--border)" strokeDasharray="4 4" />
          {polyline ? (
            <>
              <polyline
                fill="none"
                points={polyline}
                stroke={props.stroke}
                strokeWidth="3"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {props.points.length > 0 && (
                <circle
                  cx={polyline.split(" ").at(-1)?.split(",")[0]}
                  cy={polyline.split(" ").at(-1)?.split(",")[1]}
                  r="4"
                  fill={props.stroke}
                />
              )}
            </>
          ) : null}
        </svg>
      </CardContent>
    </Card>
  );
}

function TaxiMeter(props: { snapshotAt: string; runs: LiveCostRun[] }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const snapshotMs = new Date(props.snapshotAt).getTime();
  const currentEstimate = Math.round(
    props.runs.reduce((sum, run) => {
      const deltaMs = Math.max(0, now - snapshotMs);
      return sum + run.estimatedCostCents + (run.estimatedRateCentsPerHour / 3_600_000) * deltaMs;
    }, 0),
  );
  const totalRate = props.runs.reduce((sum, run) => sum + run.estimatedRateCentsPerHour, 0);

  return (
    <Card className="border-l-4 border-l-emerald-500">
      <CardContent className="p-4">
        <div className="mb-2 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Live Taxi Meter</div>
            <div className="mt-1 text-3xl font-semibold tracking-tight">{formatCents(currentEstimate)}</div>
          </div>
          <div className="rounded-full bg-emerald-500/12 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            {props.runs.length} active {props.runs.length === 1 ? "run" : "runs"}
          </div>
        </div>
        <div className="text-sm text-muted-foreground">
          Estimated live burn: {formatRate(totalRate)}. Snapshot {relativeTime(props.snapshotAt)}.
        </div>
      </CardContent>
    </Card>
  );
}

export function Costs() {
  const { selectedCompanyId } = useCompany();
  const { setBreadcrumbs } = useBreadcrumbs();
  const [period, setPeriod] = useState<CostDashboardPeriod>("day");

  useEffect(() => {
    setBreadcrumbs([{ label: "Costs" }]);
  }, [setBreadcrumbs]);

  const { data, isLoading, error } = useQuery({
    queryKey: queryKeys.costs(selectedCompanyId!, period),
    queryFn: () => costsApi.dashboard(selectedCompanyId!, period),
    enabled: !!selectedCompanyId,
  });

  const agentTotals = useMemo(() => {
    const totals = new Map<string, { agentId: string; agentName: string | null; costCents: number }>();
    for (const bucket of data?.breakdown ?? []) {
      for (const agent of bucket.agents) {
        const existing = totals.get(agent.agentId) ?? {
          agentId: agent.agentId,
          agentName: agent.agentName,
          costCents: 0,
        };
        existing.costCents += agent.costCents;
        totals.set(agent.agentId, existing);
      }
    }
    return Array.from(totals.values()).sort((a, b) => b.costCents - a.costCents);
  }, [data]);

  const colors = useMemo(() => {
    return new Map(agentTotals.map((agent) => [agent.agentId, hashColor(agent.agentId)]));
  }, [agentTotals]);

  if (!selectedCompanyId) {
    return <EmptyState icon={DollarSign} message="Select a company to view costs." />;
  }

  if (isLoading) {
    return <PageSkeleton variant="costs" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        {PERIOD_OPTIONS.map((option) => (
          <Button
            key={option.value}
            variant={period === option.value ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setPeriod(option.value)}
            className="gap-2"
          >
            <span>{option.label}</span>
            <span className={cn("text-xs", period === option.value ? "text-foreground/70" : "text-muted-foreground")}>
              {option.subtitle}
            </span>
          </Button>
        ))}
      </div>

      {error && <p className="text-sm text-destructive">{error.message}</p>}

      {data && (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <SummaryCard
              icon={DollarSign}
              label="Selected Range"
              value={formatCents(data.summary.selectedRangeSpendCents)}
              detail={`${data.pricing.pricedRunCount} priced runs, ${data.pricing.unpricedRunCount} unpriced`}
              accent="color-mix(in srgb, rgb(251 191 36) 28%, white 72%)"
            />
            <SummaryCard
              icon={TrendingUp}
              label="Month Spend"
              value={formatCents(data.summary.monthSpendCents)}
              detail={
                data.summary.budgetCents > 0
                  ? `${data.summary.utilizationPercent}% of ${formatCents(data.summary.budgetCents)} budget`
                  : "Unlimited monthly budget"
              }
              accent="color-mix(in srgb, rgb(14 165 233) 24%, white 76%)"
            />
            <SummaryCard
              icon={Activity}
              label="All Time"
              value={formatCents(data.summary.allTimeSpendCents)}
              detail={`${data.breakdown.length} visible buckets in ${period} view`}
              accent="color-mix(in srgb, rgb(236 72 153) 22%, white 78%)"
            />
            <SummaryCard
              icon={Zap}
              label="Active Runs"
              value={String(data.summary.activeRunCount)}
              detail={`${formatCents(data.summary.activeRunEstimateCents)} estimated at snapshot`}
              accent="color-mix(in srgb, rgb(16 185 129) 22%, white 78%)"
            />
          </div>

          <TaxiMeter snapshotAt={data.snapshotAt} runs={data.liveRuns} />

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,0.9fr)]">
            <Card>
              <CardContent className="p-4">
                <div className="mb-4 flex items-start justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold">Cost Per Agent</div>
                    <div className="text-xs text-muted-foreground">Stacked cost bars from `heartbeat_runs.usage_json` plus `cost_events`.</div>
                  </div>
                  <div className="text-right text-xs text-muted-foreground">
                    <div>{PERIOD_OPTIONS.find((option) => option.value === period)?.subtitle}</div>
                    <div>{agentTotals.length} contributing agents</div>
                  </div>
                </div>
                <StackedCostChart buckets={data.breakdown} colors={colors} />
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="mb-4 text-sm font-semibold">Agent Mix</div>
                <div className="space-y-3">
                  {agentTotals.length === 0 ? (
                    <div className="text-sm text-muted-foreground">No cost data in this period.</div>
                  ) : (
                    agentTotals.slice(0, 8).map((agent) => (
                      <div key={agent.agentId} className="flex items-center justify-between gap-3 text-sm">
                        <Link to={agentUrl({ id: agent.agentId, name: agent.agentName ?? agent.agentId })} className="min-w-0 no-underline">
                          <div className="flex items-center gap-2">
                            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: colors.get(agent.agentId) }} />
                            <Identity name={agent.agentName ?? agent.agentId} size="sm" />
                          </div>
                        </Link>
                        <div className="font-medium">{formatCents(agent.costCents)}</div>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <TrendLineCard
              title="Spend Trend"
              description="Bucketed cost over the selected period."
              points={data.breakdown.map((bucket) => ({ label: bucket.bucketLabel, value: bucket.totalCostCents }))}
              valueFormatter={formatCents}
              stroke="rgb(249 115 22)"
            />
            <TrendLineCard
              title="Efficiency Trend"
              description="Output tokens per dollar over time."
              points={data.efficiency.map((point: CostEfficiencyPoint) => ({ label: point.bucketLabel, value: point.outputTokensPerDollar }))}
              valueFormatter={(value) => `${Math.round(value)} tok/$`}
              stroke="rgb(59 130 246)"
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.95fr)]">
            <Card>
              <CardContent className="p-4">
                <div className="mb-4 flex items-start justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold">Top-5 Expensive Runs</div>
                    <div className="text-xs text-muted-foreground">Highest-cost completed runs in the selected period.</div>
                  </div>
                </div>
                {data.topRuns.length === 0 ? (
                  <div className="text-sm text-muted-foreground">No priced runs in this period.</div>
                ) : (
                  <div className="space-y-3">
                    {data.topRuns.map((run, index) => (
                      <div key={run.runId} className="rounded-lg border border-border/80 px-3 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                              <span className="font-mono">#{index + 1}</span>
                              <span>{run.model ?? "Unknown model"}</span>
                              <span>{relativeTime(run.finishedAt ?? run.startedAt ?? data.snapshotAt)}</span>
                            </div>
                            <div className="mt-1 flex items-center gap-2">
                              <Link to={agentUrl({ id: run.agentId, name: run.agentName ?? run.agentId })} className="no-underline">
                                <Identity name={run.agentName ?? run.agentId} size="sm" />
                              </Link>
                              {run.issueId ? (
                                <Link to={issueUrl({ id: run.issueId, identifier: run.issueIdentifier })} className="truncate text-sm text-muted-foreground hover:text-foreground">
                                  {run.issueIdentifier ?? run.issueId}
                                  {run.issueTitle ? ` · ${run.issueTitle}` : ""}
                                </Link>
                              ) : null}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-base font-semibold">{formatCents(run.costCents)}</div>
                            <div className="text-xs text-muted-foreground">
                              {formatTokens(run.inputTokens)} in / {formatTokens(run.outputTokens)} out
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {run.durationMs != null ? `${Math.round(run.durationMs / 60000)} min` : run.status}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="mb-4 text-sm font-semibold">Live Runs</div>
                {data.liveRuns.length === 0 ? (
                  <div className="text-sm text-muted-foreground">No active heartbeat runs.</div>
                ) : (
                  <div className="space-y-3">
                    {data.liveRuns.map((run) => (
                      <div key={run.runId} className="rounded-lg border border-border/80 px-3 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <Link to={agentUrl({ id: run.agentId, name: run.agentName ?? run.agentId })} className="no-underline">
                              <Identity name={run.agentName ?? run.agentId} size="sm" />
                            </Link>
                            <div className="mt-1 text-xs text-muted-foreground">
                              {run.model ?? "Unknown model"} · {run.status}
                            </div>
                            {run.issueId ? (
                              <Link to={issueUrl({ id: run.issueId, identifier: run.issueIdentifier })} className="mt-1 block truncate text-sm text-muted-foreground hover:text-foreground">
                                {run.issueIdentifier ?? run.issueId}
                                {run.issueTitle ? ` · ${run.issueTitle}` : ""}
                              </Link>
                            ) : null}
                          </div>
                          <div className="text-right">
                            <div className="text-sm font-semibold">{formatCents(run.estimatedCostCents)}</div>
                            <div className="text-xs text-muted-foreground">{formatRate(run.estimatedRateCentsPerHour)}</div>
                            <div className="text-xs text-muted-foreground">
                              {run.startedAt ? formatDateTime(run.startedAt) : "Waiting to start"}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
