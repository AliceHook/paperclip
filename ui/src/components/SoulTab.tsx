import { useState, useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { agentsApi, type SoulData } from "../api/agents";
import { queryKeys } from "../lib/queryKeys";
import { cn } from "../lib/utils";
import { Button } from "@/components/ui/button";
import { MarkdownBody } from "./MarkdownBody";
import { Loader2, Save, Eye, Pencil, Globe, Briefcase, MessageCircle } from "lucide-react";
import type { Agent } from "@paperclipai/shared";

interface SoulTabProps {
  agent: Agent;
  agentId: string;
  companyId?: string;
}

const DEBOUNCE_MS = 1500;

export function SoulTab({ agent, agentId, companyId }: SoulTabProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const { data: soul, isLoading, error } = useQuery({
    queryKey: queryKeys.agents.soul(agentId),
    queryFn: () => agentsApi.getSoul(agentId, companyId),
  });

  const updateSoul = useMutation({
    mutationFn: (data: Partial<SoulData>) =>
      agentsApi.updateSoul(agentId, data, companyId),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.agents.soul(agentId), updated);
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-8">
        <IdentityCard agent={agent} soul={null} onUpdate={() => {}} saving={false} />
        <InstructionsEditor value={null} onSave={() => {}} saving={false} />
        <p className="text-xs text-muted-foreground text-center">
          {t("components.soulTab.apiNotAvailable")}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <IdentityCard
        agent={agent}
        soul={soul ?? null}
        onUpdate={(data) => updateSoul.mutate(data)}
        saving={updateSoul.isPending}
      />
      <InstructionsEditor
        value={soul?.instructionsMd ?? null}
        onSave={(md) => updateSoul.mutate({ instructionsMd: md })}
        saving={updateSoul.isPending}
      />
    </div>
  );
}

/* ---- Identity Card ---- */

function IdentityCard({
  agent,
  soul,
  onUpdate,
  saving,
}: {
  agent: Agent;
  soul: SoulData | null;
  onUpdate: (data: Partial<SoulData>) => void;
  saving: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="border border-border rounded-lg p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{t("components.soulTab.soul")}</h3>
        {saving && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <IdentityField
          icon={<Globe className="h-3.5 w-3.5" />}
          label={t("components.soulTab.language")}
          value={soul?.language ?? null}
          placeholder="en"
          onSave={(v) => onUpdate({ language: v || null })}
        />
        <IdentityField
          icon={<Briefcase className="h-3.5 w-3.5" />}
          label={t("components.soulTab.domain")}
          value={soul?.domain ?? null}
          placeholder={t("components.soulTab.domainPlaceholder")}
          onSave={(v) => onUpdate({ domain: v || null })}
        />
        <IdentityField
          icon={<MessageCircle className="h-3.5 w-3.5" />}
          label={t("components.soulTab.tone")}
          value={soul?.tone ?? null}
          placeholder={t("components.soulTab.tonePlaceholder")}
          onSave={(v) => onUpdate({ tone: v || null })}
          className="sm:col-span-2"
        />
      </div>

      {agent.capabilities && (
        <div className="pt-1">
          <span className="text-xs text-muted-foreground">{t("components.soulTab.capabilities")}</span>
          <p className="text-sm mt-0.5">{agent.capabilities}</p>
        </div>
      )}
    </div>
  );
}

/* ---- Identity Field (inline edit) ---- */

function IdentityField({
  icon,
  label,
  value,
  placeholder,
  onSave,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | null;
  placeholder: string;
  onSave: (value: string) => void;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? "");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(value ?? "");
  }, [value]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  function commit() {
    const trimmed = draft.trim();
    if (trimmed !== (value ?? "")) {
      onSave(trimmed);
    }
    setEditing(false);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      commit();
    }
    if (e.key === "Escape") {
      setDraft(value ?? "");
      setEditing(false);
    }
  }

  return (
    <div className={cn("flex items-center gap-2 min-w-0", className)}>
      <span className="text-muted-foreground shrink-0">{icon}</span>
      <span className="text-xs text-muted-foreground shrink-0 w-16">{label}</span>
      {editing ? (
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="flex-1 min-w-0 bg-transparent text-sm outline-none border-b border-border focus:border-primary transition-colors"
        />
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className={cn(
            "flex-1 min-w-0 text-left text-sm truncate rounded px-1 -mx-1 hover:bg-accent/50 transition-colors",
            !value && "text-muted-foreground italic",
          )}
        >
          {value || placeholder}
        </button>
      )}
    </div>
  );
}

/* ---- Instructions Editor ---- */

function InstructionsEditor({
  value,
  onSave,
  saving,
}: {
  value: string | null;
  onSave: (value: string) => void;
  saving: boolean;
}) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [draft, setDraft] = useState(value ?? "");
  const [dirty, setDirty] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!dirty) setDraft(value ?? "");
  }, [value, dirty]);

  const handleChange = useCallback(
    (newValue: string) => {
      setDraft(newValue);
      setDirty(true);
      if (debounceRef.current) clearTimeout(debounceRef.current);
    },
    [],
  );

  function handleSave() {
    onSave(draft);
    setDirty(false);
  }

  function handleDiscard() {
    setDraft(value ?? "");
    setDirty(false);
  }

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-muted/30">
        <h3 className="text-sm font-semibold">{t("components.soulTab.instructions")}</h3>
        <div className="flex items-center gap-1">
          <Button
            variant={mode === "edit" ? "secondary" : "ghost"}
            size="xs"
            onClick={() => setMode("edit")}
          >
            <Pencil className="h-3 w-3 mr-1" />
            {t("components.soulTab.edit")}
          </Button>
          <Button
            variant={mode === "preview" ? "secondary" : "ghost"}
            size="xs"
            onClick={() => setMode("preview")}
          >
            <Eye className="h-3 w-3 mr-1" />
            {t("components.soulTab.preview")}
          </Button>
        </div>
      </div>

      {/* Content */}
      <div className="min-h-[300px]">
        {mode === "edit" ? (
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(e) => handleChange(e.target.value)}
            placeholder={t("components.soulTab.instructionsPlaceholder")}
            className="w-full min-h-[300px] p-4 bg-transparent text-sm font-mono resize-y outline-none placeholder:text-muted-foreground/50"
            spellCheck={false}
          />
        ) : (
          <div className="p-4">
            {draft ? (
              <MarkdownBody>{draft}</MarkdownBody>
            ) : (
              <p className="text-sm text-muted-foreground italic">{t("components.soulTab.noInstructions")}</p>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      {dirty && (
        <div className="flex items-center justify-end gap-2 px-4 py-2 border-t border-border bg-muted/30">
          <Button variant="ghost" size="sm" onClick={handleDiscard} disabled={saving}>
            {t("components.soulTab.discard")}
          </Button>
          <Button size="sm" onClick={handleSave} disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                {t("components.soulTab.saving")}
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5 mr-1" />
                {t("components.soulTab.save")}
              </>
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
