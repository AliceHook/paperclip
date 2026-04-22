import { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "@/lib/router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useCompany } from "../context/CompanyContext";
import { useDialog } from "../context/DialogContext";
import { useSidebar } from "../context/SidebarContext";
import { issuesApi } from "../api/issues";
import { agentsApi } from "../api/agents";
import { projectsApi } from "../api/projects";
import { queryKeys } from "../lib/queryKeys";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import {
  CircleDot,
  Bot,
  Hexagon,
  Target,
  LayoutDashboard,
  Inbox,
  DollarSign,
  History,
  SquarePen,
  Plus,
  Zap,
  Clock,
} from "lucide-react";
import { Identity } from "./Identity";
import { agentUrl, projectUrl } from "../lib/utils";

/* ------------------------------------------------------------------ */
/*  Recent Items (localStorage)                                        */
/* ------------------------------------------------------------------ */

interface RecentItem {
  type: "agent" | "issue" | "project";
  id: string;
  label: string;
  path: string;
}

const RECENT_KEY = "paperclip.recentItems";
const MAX_RECENT = 5;

function getRecentItems(): RecentItem[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const items = JSON.parse(raw);
    return Array.isArray(items) ? items.slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

function addRecentItem(item: RecentItem) {
  const items = getRecentItems().filter((i) => i.path !== item.path);
  items.unshift(item);
  localStorage.setItem(RECENT_KEY, JSON.stringify(items.slice(0, MAX_RECENT)));
}

const recentIcons: Record<RecentItem["type"], typeof Bot> = {
  agent: Bot,
  issue: CircleDot,
  project: Hexagon,
};

/* ------------------------------------------------------------------ */
/*  Command Palette                                                    */
/* ------------------------------------------------------------------ */

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { selectedCompanyId } = useCompany();
  const { openNewIssue, openNewAgent } = useDialog();
  const { isMobile, setSidebarOpen } = useSidebar();
  const searchQuery = query.trim();

  const [recentItems, setRecentItems] = useState<RecentItem[]>([]);

  useEffect(() => {
    if (open) setRecentItems(getRecentItems());
  }, [open]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen(true);
        if (isMobile) setSidebarOpen(false);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isMobile, setSidebarOpen]);

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const { data: issues = [] } = useQuery({
    queryKey: queryKeys.issues.list(selectedCompanyId!),
    queryFn: () => issuesApi.list(selectedCompanyId!),
    enabled: !!selectedCompanyId && open,
  });

  const { data: searchedIssues = [] } = useQuery({
    queryKey: queryKeys.issues.search(selectedCompanyId!, searchQuery),
    queryFn: () => issuesApi.list(selectedCompanyId!, { q: searchQuery }),
    enabled: !!selectedCompanyId && open && searchQuery.length > 0,
  });

  const { data: agents = [] } = useQuery({
    queryKey: queryKeys.agents.list(selectedCompanyId!),
    queryFn: () => agentsApi.list(selectedCompanyId!),
    enabled: !!selectedCompanyId && open,
  });

  const { data: projects = [] } = useQuery({
    queryKey: queryKeys.projects.list(selectedCompanyId!),
    queryFn: () => projectsApi.list(selectedCompanyId!),
    enabled: !!selectedCompanyId && open,
  });

  const go = useCallback(
    (path: string, recent?: RecentItem) => {
      if (recent) addRecentItem(recent);
      setOpen(false);
      navigate(path);
    },
    [navigate],
  );

  const agentName = (id: string | null) => {
    if (!id) return null;
    return agents.find((a) => a.id === id)?.name ?? null;
  };

  const visibleIssues = useMemo(
    () => (searchQuery.length > 0 ? searchedIssues : issues),
    [issues, searchedIssues, searchQuery],
  );

  const wakeAgent = useCallback(
    (agentId: string) => {
      setOpen(false);
      agentsApi.wakeup(agentId, { source: "on_demand", triggerDetail: "manual" });
    },
    [],
  );

  return (
    <CommandDialog open={open} onOpenChange={(v) => {
        setOpen(v);
        if (v && isMobile) setSidebarOpen(false);
      }}>
      <CommandInput
        placeholder={t("commandPalette.searchPlaceholder")}
        value={query}
        onValueChange={setQuery}
      />
      <CommandList>
        <CommandEmpty>{t("commandPalette.noResults")}</CommandEmpty>

        {/* Recent items — only when no search query */}
        {searchQuery.length === 0 && recentItems.length > 0 && (
          <>
            <CommandGroup heading={t("commandPalette.recent")}>
              {recentItems.map((item) => {
                const Icon = recentIcons[item.type] ?? Clock;
                return (
                  <CommandItem key={item.path} onSelect={() => go(item.path)}>
                    <Icon className="mr-2 h-4 w-4 text-muted-foreground" />
                    <span className="flex-1 truncate">{item.label}</span>
                    <Clock className="ml-auto h-3 w-3 text-muted-foreground/50" />
                  </CommandItem>
                );
              })}
            </CommandGroup>
            <CommandSeparator />
          </>
        )}

        <CommandGroup heading={t("commandPalette.actions")}>
          <CommandItem
            onSelect={() => {
              setOpen(false);
              openNewIssue();
            }}
          >
            <SquarePen className="mr-2 h-4 w-4" />
            {t("commandPalette.createNewIssue")}
            <span className="ml-auto text-xs text-muted-foreground">C</span>
          </CommandItem>
          <CommandItem
            onSelect={() => {
              setOpen(false);
              openNewAgent();
            }}
          >
            <Plus className="mr-2 h-4 w-4" />
            {t("commandPalette.createNewAgent")}
          </CommandItem>
          <CommandItem onSelect={() => go("/projects")}>
            <Plus className="mr-2 h-4 w-4" />
            {t("commandPalette.createNewProject")}
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading={t("commandPalette.pages")}>
          <CommandItem onSelect={() => go("/dashboard")}>
            <LayoutDashboard className="mr-2 h-4 w-4" />
            {t("sidebar.dashboard")}
          </CommandItem>
          <CommandItem onSelect={() => go("/inbox")}>
            <Inbox className="mr-2 h-4 w-4" />
            {t("sidebar.inbox")}
          </CommandItem>
          <CommandItem onSelect={() => go("/issues")}>
            <CircleDot className="mr-2 h-4 w-4" />
            {t("sidebar.issues")}
          </CommandItem>
          <CommandItem onSelect={() => go("/projects")}>
            <Hexagon className="mr-2 h-4 w-4" />
            {t("sidebar.projects")}
          </CommandItem>
          <CommandItem onSelect={() => go("/goals")}>
            <Target className="mr-2 h-4 w-4" />
            {t("sidebar.goals")}
          </CommandItem>
          <CommandItem onSelect={() => go("/agents")}>
            <Bot className="mr-2 h-4 w-4" />
            {t("sidebar.agents")}
          </CommandItem>
          <CommandItem onSelect={() => go("/costs")}>
            <DollarSign className="mr-2 h-4 w-4" />
            {t("sidebar.costs")}
          </CommandItem>
          <CommandItem onSelect={() => go("/activity")}>
            <History className="mr-2 h-4 w-4" />
            {t("sidebar.activity")}
          </CommandItem>
        </CommandGroup>

        {visibleIssues.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading={t("sidebar.issues")}>
              {visibleIssues.slice(0, 10).map((issue) => {
                const path = `/issues/${issue.identifier ?? issue.id}`;
                return (
                  <CommandItem
                    key={issue.id}
                    value={
                      searchQuery.length > 0
                        ? `${searchQuery} ${issue.identifier ?? ""} ${issue.title}`
                        : undefined
                    }
                    onSelect={() =>
                      go(path, {
                        type: "issue",
                        id: issue.id,
                        label: `${issue.identifier ?? issue.id.slice(0, 8)} ${issue.title}`,
                        path,
                      })
                    }
                  >
                    <CircleDot className="mr-2 h-4 w-4" />
                    <span className="text-muted-foreground mr-2 font-mono text-xs">
                      {issue.identifier ?? issue.id.slice(0, 8)}
                    </span>
                    <span className="flex-1 truncate">{issue.title}</span>
                    {issue.assigneeAgentId && (() => {
                      const name = agentName(issue.assigneeAgentId);
                      return name ? <Identity name={name} size="sm" className="ml-2 hidden sm:inline-flex" /> : null;
                    })()}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </>
        )}

        {agents.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading={t("sidebar.agents")}>
              {agents.slice(0, 10).map((agent) => {
                const path = agentUrl(agent);
                return (
                  <CommandItem
                    key={agent.id}
                    onSelect={() =>
                      go(path, {
                        type: "agent",
                        id: agent.id,
                        label: agent.name,
                        path,
                      })
                    }
                  >
                    <Bot className="mr-2 h-4 w-4" />
                    <span className="flex-1">{agent.name}</span>
                    <span className="text-xs text-muted-foreground mr-2">{agent.role}</span>
                    <button
                      type="button"
                      className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium text-amber-700 bg-amber-100 hover:bg-amber-200 dark:text-amber-300 dark:bg-amber-900/50 dark:hover:bg-amber-900/80 transition-colors"
                      onClick={(e) => {
                        e.stopPropagation();
                        wakeAgent(agent.id);
                      }}
                      title={t("commandPalette.wakeAgentTitle", { name: agent.name })}
                    >
                      <Zap className="h-3 w-3 mr-0.5" />
                      {t("commandPalette.wake")}
                    </button>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </>
        )}

        {projects.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading={t("sidebar.projects")}>
              {projects.slice(0, 10).map((project) => {
                const path = projectUrl(project);
                return (
                  <CommandItem
                    key={project.id}
                    onSelect={() =>
                      go(path, {
                        type: "project",
                        id: project.id,
                        label: project.name,
                        path,
                      })
                    }
                  >
                    <Hexagon className="mr-2 h-4 w-4" />
                    {project.name}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
}
