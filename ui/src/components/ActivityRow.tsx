import { Link } from "@/lib/router";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { Identity } from "./Identity";
import { timeAgo } from "../lib/timeAgo";
import { cn } from "../lib/utils";
import { deriveProjectUrlKey, type ActivityEvent, type Agent } from "@paperclipai/shared";

const ACTION_VERB_KEYS: Record<string, string> = {
  "issue.created": "activityRow.verb.issue_created",
  "issue.updated": "activityRow.verb.issue_updated",
  "issue.checked_out": "activityRow.verb.issue_checked_out",
  "issue.released": "activityRow.verb.issue_released",
  "issue.comment_added": "activityRow.verb.issue_comment_added",
  "issue.attachment_added": "activityRow.verb.issue_attachment_added",
  "issue.attachment_removed": "activityRow.verb.issue_attachment_removed",
  "issue.commented": "activityRow.verb.issue_commented",
  "issue.deleted": "activityRow.verb.issue_deleted",
  "agent.created": "activityRow.verb.agent_created",
  "agent.updated": "activityRow.verb.agent_updated",
  "agent.paused": "activityRow.verb.agent_paused",
  "agent.resumed": "activityRow.verb.agent_resumed",
  "agent.terminated": "activityRow.verb.agent_terminated",
  "agent.key_created": "activityRow.verb.agent_key_created",
  "agent.budget_updated": "activityRow.verb.agent_budget_updated",
  "agent.runtime_session_reset": "activityRow.verb.agent_runtime_session_reset",
  "heartbeat.invoked": "activityRow.verb.heartbeat_invoked",
  "heartbeat.cancelled": "activityRow.verb.heartbeat_cancelled",
  "approval.created": "activityRow.verb.approval_created",
  "approval.approved": "activityRow.verb.approval_approved",
  "approval.rejected": "activityRow.verb.approval_rejected",
  "project.created": "activityRow.verb.project_created",
  "project.updated": "activityRow.verb.project_updated",
  "project.deleted": "activityRow.verb.project_deleted",
  "goal.created": "activityRow.verb.goal_created",
  "goal.updated": "activityRow.verb.goal_updated",
  "goal.deleted": "activityRow.verb.goal_deleted",
  "cost.reported": "activityRow.verb.cost_reported",
  "cost.recorded": "activityRow.verb.cost_recorded",
  "company.created": "activityRow.verb.company_created",
  "company.updated": "activityRow.verb.company_updated",
  "company.archived": "activityRow.verb.company_archived",
  "company.budget_updated": "activityRow.verb.company_budget_updated",
};

function humanizeValue(value: unknown, t: TFunction): string {
  if (typeof value !== "string") return String(value ?? t("common.none"));
  const key = `status.${value}`;
  const translated = t(key);
  if (translated !== key) return translated;
  const priorityKey = `priority.${value}`;
  const priorityTranslated = t(priorityKey);
  if (priorityTranslated !== priorityKey) return priorityTranslated;
  return value.replace(/_/g, " ");
}

function formatVerb(
  action: string,
  t: TFunction,
  details?: Record<string, unknown> | null,
): string {
  if (action === "issue.updated" && details) {
    const previous = (details._previous ?? {}) as Record<string, unknown>;
    if (details.status !== undefined) {
      const from = previous.status;
      return from
        ? t("activityRow.verb.status_changed_from_to", {
            from: humanizeValue(from, t),
            to: humanizeValue(details.status, t),
          })
        : t("activityRow.verb.status_changed_to", {
            to: humanizeValue(details.status, t),
          });
    }
    if (details.priority !== undefined) {
      const from = previous.priority;
      return from
        ? t("activityRow.verb.priority_changed_from_to", {
            from: humanizeValue(from, t),
            to: humanizeValue(details.priority, t),
          })
        : t("activityRow.verb.priority_changed_to", {
            to: humanizeValue(details.priority, t),
          });
    }
  }
  const key = ACTION_VERB_KEYS[action];
  if (key) {
    const translated = t(key);
    if (translated !== key) return translated;
  }
  return action.replace(/[._]/g, " ");
}

function entityLink(entityType: string, entityId: string, name?: string | null): string | null {
  switch (entityType) {
    case "issue": return `/issues/${name ?? entityId}`;
    case "agent": return `/agents/${entityId}`;
    case "project": return `/projects/${deriveProjectUrlKey(name, entityId)}`;
    case "goal": return `/goals/${entityId}`;
    case "approval": return `/approvals/${entityId}`;
    default: return null;
  }
}

interface ActivityRowProps {
  event: ActivityEvent;
  agentMap: Map<string, Agent>;
  entityNameMap: Map<string, string>;
  entityTitleMap?: Map<string, string>;
  className?: string;
}

export function ActivityRow({ event, agentMap, entityNameMap, entityTitleMap, className }: ActivityRowProps) {
  const { t } = useTranslation();
  const verb = formatVerb(event.action, t, event.details);

  const isHeartbeatEvent = event.entityType === "heartbeat_run";
  const heartbeatAgentId = isHeartbeatEvent
    ? (event.details as Record<string, unknown> | null)?.agentId as string | undefined
    : undefined;

  const name = isHeartbeatEvent
    ? (heartbeatAgentId ? entityNameMap.get(`agent:${heartbeatAgentId}`) : null)
    : entityNameMap.get(`${event.entityType}:${event.entityId}`);

  const entityTitle = entityTitleMap?.get(`${event.entityType}:${event.entityId}`);

  const link = isHeartbeatEvent && heartbeatAgentId
    ? `/agents/${heartbeatAgentId}/runs/${event.entityId}`
    : entityLink(event.entityType, event.entityId, name);

  const actor = event.actorType === "agent" ? agentMap.get(event.actorId) : null;
  const actorName =
    actor?.name ??
    (event.actorType === "system"
      ? t("pages.issueDetail.systemActor")
      : event.actorType === "user"
        ? t("pages.issueDetail.boardActor")
        : event.actorId || t("common.unknown"));

  const inner = (
    <div className="flex gap-3">
      <p className="flex-1 min-w-0 truncate">
        <Identity
          name={actorName}
          size="xs"
          className="align-baseline"
        />
        <span className="text-muted-foreground ml-1">{verb} </span>
        {name && <span className="font-medium">{name}</span>}
        {entityTitle && <span className="text-muted-foreground ml-1">— {entityTitle}</span>}
      </p>
      <span className="text-xs text-muted-foreground shrink-0 pt-0.5">{timeAgo(event.createdAt)}</span>
    </div>
  );

  const classes = cn(
    "px-4 py-2 text-sm",
    link && "cursor-pointer hover:bg-accent/50 transition-colors",
    className,
  );

  if (link) {
    return (
      <Link to={link} className={cn(classes, "no-underline text-inherit block")}>
        {inner}
      </Link>
    );
  }

  return (
    <div className={classes}>
      {inner}
    </div>
  );
}
