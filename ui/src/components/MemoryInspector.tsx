import { useState, useMemo, lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { memoriesApi, type MemoryStats } from "../api/memories";
import type { AgentMemory, AgentMemorySearchResult } from "@paperclipai/shared";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Search,
  Plus,
  Archive,
  ArchiveRestore,
  Trash2,
  Pencil,
  X,
  Brain,
  ChevronDown,
  ChevronRight,
  Activity,
  Clock,
  Coins,
  Hash,
  Network,
  List,
} from "lucide-react";

const MemoryGraph = lazy(() =>
  import("./MemoryGraph").then((m) => ({ default: m.MemoryGraph })),
);

/* ------------------------------------------------------------------ */
/*  Source badge colors                                                 */
/* ------------------------------------------------------------------ */

const sourceBadgeColors: Record<string, string> = {
  manual: "bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300",
  heartbeat_run: "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/50 dark:text-cyan-300",
  session_summary: "bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300",
  issue: "bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300",
  tool: "bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300",
  retrieval: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300",
  system: "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300",
};

function SourceBadge({ source }: { source: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium",
        sourceBadgeColors[source] ?? sourceBadgeColors.system,
      )}
    >
      {source}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  Main component                                                     */
/* ------------------------------------------------------------------ */

interface MemoryInspectorProps {
  agentId: string;
  companyId?: string;
  className?: string;
  latestRunId?: string;
}

export function MemoryInspector({ agentId, className, latestRunId }: MemoryInspectorProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<string | undefined>();
  const [showArchived, setShowArchived] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"list" | "graph">("list");

  // Fetch memories list
  const { data: memories, isLoading } = useQuery({
    queryKey: ["agent-memories", agentId, sourceFilter, showArchived],
    queryFn: () =>
      memoriesApi.list(agentId, {
        source: sourceFilter,
        includeArchived: showArchived,
        limit: 100,
      }),
  });

  // Search memories
  const { data: searchResults, isLoading: searchLoading } = useQuery({
    queryKey: ["agent-memories-search", agentId, searchQuery],
    queryFn: () => memoriesApi.search(agentId, searchQuery, 30, showArchived),
    enabled: isSearching && searchQuery.length > 0,
  });

  // Stats
  const { data: stats } = useQuery<MemoryStats>({
    queryKey: ["agent-memories-stats", agentId],
    queryFn: () => memoriesApi.stats(agentId),
  });

  // Create mutation
  const createMutation = useMutation({
    mutationFn: (data: { content: string; source?: string }) =>
      memoriesApi.create(agentId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["agent-memories", agentId] });
      queryClient.invalidateQueries({ queryKey: ["agent-memories-stats", agentId] });
      setShowCreateForm(false);
    },
  });

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: ({ memoryId, data }: { memoryId: string; data: { content?: string; archived?: boolean } }) =>
      memoriesApi.update(agentId, memoryId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["agent-memories", agentId] });
      queryClient.invalidateQueries({ queryKey: ["agent-memories-stats", agentId] });
      setEditingId(null);
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: (memoryId: string) => memoriesApi.delete(agentId, memoryId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["agent-memories", agentId] });
      queryClient.invalidateQueries({ queryKey: ["agent-memories-stats", agentId] });
    },
  });

  const displayItems: (AgentMemory | AgentMemorySearchResult)[] = useMemo(() => {
    if (isSearching && searchResults) return searchResults;
    return memories ?? [];
  }, [isSearching, searchResults, memories]);

  const handleSearch = () => {
    if (searchQuery.trim()) {
      setIsSearching(true);
    }
  };

  const clearSearch = () => {
    setSearchQuery("");
    setIsSearching(false);
  };

  return (
    <div className={cn("space-y-4", className)}>
      {/* Stats bar */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard label="Total" value={stats.total} />
          <StatCard label="Archived" value={stats.archived} />
          <StatCard label="Tokens" value={stats.totalTokens} />
          <StatCard
            label="Sources"
            value={Object.keys(stats.bySource ?? {}).length}
          />
        </div>
      )}

      {/* Toolbar */}
      <div className="flex items-center gap-2 flex-wrap">
        {/* Search */}
        <div className="flex items-center gap-1 flex-1 min-w-[200px]">
          <Input
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (!e.target.value) clearSearch();
            }}
            onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            placeholder={t("components.memoryInspector.searchPlaceholder")}
            className="h-7 text-xs"
          />
          {isSearching ? (
            <Button variant="ghost" size="sm" onClick={clearSearch} className="h-7 px-2">
              <X className="h-3 w-3" />
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={handleSearch} className="h-7 px-2" disabled={!searchQuery.trim()}>
              <Search className="h-3 w-3" />
            </Button>
          )}
        </div>

        {/* Source filter */}
        <select
          value={sourceFilter ?? ""}
          onChange={(e) => setSourceFilter(e.target.value || undefined)}
          className="h-7 text-xs rounded-md border border-border bg-background px-2 py-1"
        >
          <option value="">{t("components.memoryInspector.allSources")}</option>
          <option value="manual">manual</option>
          <option value="heartbeat_run">heartbeat_run</option>
          <option value="session_summary">session_summary</option>
          <option value="issue">issue</option>
          <option value="tool">tool</option>
          <option value="retrieval">retrieval</option>
          <option value="system">system</option>
        </select>

        {/* Archive toggle */}
        <Button
          variant={showArchived ? "secondary" : "ghost"}
          size="sm"
          onClick={() => setShowArchived(!showArchived)}
          className="h-7 px-2 text-xs"
        >
          <Archive className="h-3 w-3 mr-1" />
          {showArchived ? t("components.memoryInspector.hideArchived") : t("components.memoryInspector.showArchived")}
        </Button>

        {/* View mode toggle */}
        <div className="flex items-center border border-border rounded-md overflow-hidden">
          <button
            onClick={() => setViewMode("list")}
            className={cn(
              "h-7 px-2 text-xs flex items-center gap-1 transition-colors",
              viewMode === "list" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <List className="h-3 w-3" />
          </button>
          <button
            onClick={() => setViewMode("graph")}
            className={cn(
              "h-7 px-2 text-xs flex items-center gap-1 transition-colors",
              viewMode === "graph" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Network className="h-3 w-3" />
          </button>
        </div>

        {/* Create */}
        <Button
          variant="default"
          size="sm"
          onClick={() => setShowCreateForm(!showCreateForm)}
          className="h-7 px-2 text-xs"
        >
          <Plus className="h-3 w-3 mr-1" />
          {t("components.memoryInspector.add")}
        </Button>
      </div>

      {/* Create form */}
      {showCreateForm && (
        <CreateMemoryForm
          onSubmit={(data) => createMutation.mutate(data)}
          onCancel={() => setShowCreateForm(false)}
          isLoading={createMutation.isPending}
        />
      )}

      {/* Search info */}
      {isSearching && (
        <p className="text-xs text-muted-foreground">
          {searchLoading ? t("components.memoryInspector.searching") : t("components.memoryInspector.resultsFor", { count: searchResults?.length ?? 0, query: searchQuery })}
        </p>
      )}

      {/* Graph view */}
      {viewMode === "graph" && (
        <Suspense fallback={<p className="text-sm text-muted-foreground">{t("components.memoryInspector.loadingGraph")}</p>}>
          <MemoryGraph memories={(memories ?? []) as AgentMemory[]} />
        </Suspense>
      )}

      {/* Memory list */}
      {viewMode === "list" && (
        <>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">{t("components.memoryInspector.loading")}</p>
          ) : displayItems.length === 0 ? (
            <div className="text-center py-8">
              <Brain className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">
                {isSearching ? t("components.memoryInspector.noResults") : t("components.memoryInspector.empty")}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {displayItems.map((memory) => (
                <MemoryCard
                  key={memory.id}
                  memory={memory}
                  isEditing={editingId === memory.id}
                  onEdit={() => setEditingId(memory.id)}
                  onCancelEdit={() => setEditingId(null)}
                  onSave={(content) =>
                    updateMutation.mutate({ memoryId: memory.id, data: { content } })
                  }
                  onArchive={() =>
                    updateMutation.mutate({
                      memoryId: memory.id,
                      data: { archived: !memory.archived },
                    })
                  }
                  onDelete={() => deleteMutation.mutate(memory.id)}
                  isSaving={updateMutation.isPending}
                  relevance={"relevance" in memory ? (memory as AgentMemorySearchResult).relevance : undefined}
                  isFromLatestRun={!!latestRunId && memory.sourceId === latestRunId}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Stat Card                                                          */
/* ------------------------------------------------------------------ */

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-border p-2.5">
      <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">{label}</p>
      <p className="text-sm font-medium tabular-nums">{value.toLocaleString()}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Create Memory Form                                                 */
/* ------------------------------------------------------------------ */

function CreateMemoryForm({
  onSubmit,
  onCancel,
  isLoading,
}: {
  onSubmit: (data: { content: string; source?: string }) => void;
  onCancel: () => void;
  isLoading: boolean;
}) {
  const { t } = useTranslation();
  const [content, setContent] = useState("");
  const [source, setSource] = useState("manual");

  return (
    <div className="border border-border rounded-lg p-3 space-y-2 bg-muted/20">
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder={t("components.memoryInspector.contentPlaceholder")}
        className="w-full min-h-[80px] text-xs font-mono bg-background border border-border rounded-md p-2 resize-y"
        autoFocus
      />
      <div className="flex items-center gap-2">
        <select
          value={source}
          onChange={(e) => setSource(e.target.value)}
          className="h-7 text-xs rounded-md border border-border bg-background px-2 py-1"
        >
          <option value="manual">manual</option>
          <option value="system">system</option>
        </select>
        <div className="flex-1" />
        <Button variant="ghost" size="sm" onClick={onCancel} className="h-7 text-xs">
          {t("components.memoryInspector.cancel")}
        </Button>
        <Button
          variant="default"
          size="sm"
          onClick={() => content.trim() && onSubmit({ content: content.trim(), source })}
          disabled={!content.trim() || isLoading}
          className="h-7 text-xs"
        >
          {isLoading ? t("components.memoryInspector.saving") : t("components.memoryInspector.save")}
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Memory Card                                                        */
/* ------------------------------------------------------------------ */

function MemoryCard({
  memory,
  isEditing,
  onEdit,
  onCancelEdit,
  onSave,
  onArchive,
  onDelete,
  isSaving,
  relevance,
  isFromLatestRun,
}: {
  memory: AgentMemory;
  isEditing: boolean;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSave: (content: string) => void;
  onArchive: () => void;
  onDelete: () => void;
  isSaving: boolean;
  relevance?: number;
  isFromLatestRun?: boolean;
}) {
  const [editContent, setEditContent] = useState(memory.content);
  const [expanded, setExpanded] = useState(false);
  const isLong = memory.content.length > 200;
  const displayContent = !expanded && isLong ? memory.content.slice(0, 200) + "..." : memory.content;

  return (
    <div
      className={cn(
        "border border-border rounded-lg p-3 space-y-2",
        memory.archived && "opacity-60",
        isFromLatestRun && "border-l-2 border-l-green-500 dark:border-l-green-400",
      )}
    >
      {/* Header */}
      <div className="flex items-center gap-2 flex-wrap">
        <SourceBadge source={memory.source} />
        {memory.archived && (
          <span className="inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium bg-neutral-200 text-neutral-600 dark:bg-neutral-700 dark:text-neutral-300">
            archived
          </span>
        )}
        {isFromLatestRun && (
          <span className="inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium bg-green-100 text-green-700 dark:bg-green-900/50 dark:text-green-300">
            latest run
          </span>
        )}
        {memory.tokenCount != null && memory.tokenCount > 0 && (
          <span className="text-[10px] text-muted-foreground font-mono">
            {memory.tokenCount.toLocaleString()} tokens
          </span>
        )}
        {relevance != null && relevance > 0 && (
          <span className="text-[10px] text-muted-foreground">
            relevance: {(relevance * 100).toFixed(0)}%
          </span>
        )}
        <span className="text-[10px] text-muted-foreground ml-auto">
          {formatRelativeTime(memory.createdAt)}
        </span>
      </div>

      {/* Run metadata (for auto-captured heartbeat_run memories) */}
      {memory.source === "heartbeat_run" && memory.metadata && (
        <RunMetadataBar metadata={memory.metadata as Record<string, unknown>} />
      )}
      {memory.source === "session_summary" && memory.metadata && (
        <SessionSummaryBar metadata={memory.metadata as Record<string, unknown>} />
      )}

      {/* Content */}
      {isEditing ? (
        <div className="space-y-2">
          <textarea
            value={editContent}
            onChange={(e) => setEditContent(e.target.value)}
            className="w-full min-h-[80px] text-xs font-mono bg-background border border-border rounded-md p-2 resize-y"
          />
          <div className="flex items-center gap-2 justify-end">
            <Button variant="ghost" size="sm" onClick={onCancelEdit} className="h-6 text-xs px-2">
              Cancel
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={() => editContent.trim() && onSave(editContent.trim())}
              disabled={!editContent.trim() || isSaving}
              className="h-6 text-xs px-2"
            >
              {isSaving ? "Saving..." : "Save"}
            </Button>
          </div>
        </div>
      ) : (
        <div>
          <pre className="text-xs font-mono whitespace-pre-wrap break-words text-foreground/90">
            {displayContent}
          </pre>
          {isLong && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-0.5 mt-1"
            >
              {expanded ? (
                <><ChevronDown className="h-3 w-3" /> Show less</>
              ) : (
                <><ChevronRight className="h-3 w-3" /> Show more</>
              )}
            </button>
          )}
        </div>
      )}

      {/* Summary */}
      {memory.summary && (
        <p className="text-[10px] text-muted-foreground italic">{memory.summary}</p>
      )}

      {/* Actions */}
      {!isEditing && (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={onEdit} className="h-6 px-1.5 text-[10px]">
            <Pencil className="h-3 w-3" />
          </Button>
          <Button variant="ghost" size="sm" onClick={onArchive} className="h-6 px-1.5 text-[10px]">
            {memory.archived ? <ArchiveRestore className="h-3 w-3" /> : <Archive className="h-3 w-3" />}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onDelete}
            className="h-6 px-1.5 text-[10px] text-red-600 hover:text-red-700"
          >
            <Trash2 className="h-3 w-3" />
          </Button>
          {memory.sourceId && (
            <span className="text-[10px] text-muted-foreground ml-auto font-mono">
              src: {memory.sourceId.slice(0, 8)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Run Metadata Bar (for auto-captured heartbeat_run memories)        */
/* ------------------------------------------------------------------ */

function RunMetadataBar({ metadata }: { metadata: Record<string, unknown> }) {
  const outcome = metadata.outcome as string | undefined;
  const durationMs = metadata.durationMs as number | undefined;
  const inputTokens = metadata.inputTokens as number | undefined;
  const outputTokens = metadata.outputTokens as number | undefined;
  const costUsd = metadata.costUsd as number | undefined;
  const issueIdentifier = metadata.issueIdentifier as string | undefined;

  const outcomeColor =
    outcome === "succeeded"
      ? "text-emerald-600 dark:text-emerald-400"
      : outcome === "failed"
        ? "text-red-600 dark:text-red-400"
        : "text-amber-600 dark:text-amber-400";

  return (
    <div className="flex items-center gap-3 flex-wrap text-[10px] text-muted-foreground py-1 px-2 rounded bg-muted/30 border border-border/50">
      {outcome && (
        <span className={cn("flex items-center gap-0.5 font-medium", outcomeColor)}>
          <Activity className="h-2.5 w-2.5" />
          {outcome}
        </span>
      )}
      {issueIdentifier && (
        <span className="flex items-center gap-0.5">
          <Hash className="h-2.5 w-2.5" />
          {issueIdentifier}
        </span>
      )}
      {durationMs != null && (
        <span className="flex items-center gap-0.5">
          <Clock className="h-2.5 w-2.5" />
          {formatDuration(durationMs)}
        </span>
      )}
      {(inputTokens != null || outputTokens != null) && (
        <span className="flex items-center gap-0.5 font-mono">
          {(inputTokens ?? 0).toLocaleString()} / {(outputTokens ?? 0).toLocaleString()} tok
        </span>
      )}
      {costUsd != null && (
        <span className="flex items-center gap-0.5 font-mono">
          <Coins className="h-2.5 w-2.5" />
          ${costUsd.toFixed(4)}
        </span>
      )}
    </div>
  );
}

function SessionSummaryBar({ metadata }: { metadata: Record<string, unknown> }) {
  const issueIdentifier = metadata.issueIdentifier as string | undefined;
  const sessionId = metadata.sessionId as string | undefined;
  const sourceMemoryCount = metadata.sourceMemoryCount as number | undefined;
  const totalInputTokens = metadata.totalInputTokens as number | undefined;
  const totalOutputTokens = metadata.totalOutputTokens as number | undefined;
  const totalCostUsd = metadata.totalCostUsd as number | undefined;
  const outcomeCounts = metadata.outcomeCounts as Record<string, number> | undefined;

  const outcomes = outcomeCounts
    ? Object.entries(outcomeCounts)
        .map(([outcome, count]) => `${outcome}=${count}`)
        .join(", ")
    : null;

  return (
    <div className="flex items-center gap-3 flex-wrap text-[10px] text-muted-foreground py-1 px-2 rounded bg-muted/30 border border-border/50">
      <span className="flex items-center gap-0.5 font-medium text-rose-700 dark:text-rose-300">
        <Brain className="h-2.5 w-2.5" />
        distilled session
      </span>
      {issueIdentifier && (
        <span className="flex items-center gap-0.5">
          <Hash className="h-2.5 w-2.5" />
          {issueIdentifier}
        </span>
      )}
      {sessionId && (
        <span className="font-mono">
          session {sessionId.slice(0, 8)}
        </span>
      )}
      {sourceMemoryCount != null && (
        <span>{sourceMemoryCount} runs</span>
      )}
      {(totalInputTokens != null || totalOutputTokens != null) && (
        <span className="font-mono">
          {(totalInputTokens ?? 0).toLocaleString()} / {(totalOutputTokens ?? 0).toLocaleString()} tok
        </span>
      )}
      {totalCostUsd != null && (
        <span className="flex items-center gap-0.5 font-mono">
          <Coins className="h-2.5 w-2.5" />
          ${totalCostUsd.toFixed(4)}
        </span>
      )}
      {outcomes && <span>{outcomes}</span>}
    </div>
  );
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const remainSec = sec % 60;
  return `${min}m ${remainSec}s`;
}

/* ------------------------------------------------------------------ */
/*  Utils                                                              */
/* ------------------------------------------------------------------ */

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffSec < 60) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHour < 24) return `${diffHour}h ago`;
  if (diffDay < 30) return `${diffDay}d ago`;
  return date.toLocaleDateString();
}
