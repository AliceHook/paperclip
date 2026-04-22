import { useState, useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { agentsApi } from "../api/agents";
import { queryKeys } from "../lib/queryKeys";
import { Button } from "@/components/ui/button";
import { MarkdownBody } from "./MarkdownBody";
import { Loader2, Save, Eye, Pencil, FileText } from "lucide-react";

interface DocsTabProps {
  agentId: string;
  companyId?: string;
}

export function DocsTab({ agentId, companyId }: DocsTabProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const {
    data: handbook,
    isLoading,
    error,
  } = useQuery({
    queryKey: queryKeys.agents.handbook(agentId),
    queryFn: () => agentsApi.getHandbook(agentId, companyId),
  });

  const updateHandbook = useMutation({
    mutationFn: (content: string) =>
      agentsApi.updateHandbook(agentId, content, companyId),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.agents.handbook(agentId), updated);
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
      <div className="text-sm text-muted-foreground text-center py-12">
        {t("components.docsTab.failedLoad")}
      </div>
    );
  }

  if (!handbook?.filePath) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-2">
        <FileText className="h-8 w-8 text-muted-foreground/50" />
        <p className="text-sm text-muted-foreground">
          {t("components.docsTab.noInstructionsFile")}
        </p>
        <p className="text-xs text-muted-foreground/70">
          {t("components.docsTab.setInstructionsPrefix")} <code className="font-mono bg-muted px-1 rounded">instructionsFilePath</code> {t("components.docsTab.setInstructionsSuffix")}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <FileText className="h-3.5 w-3.5" />
        <span className="font-mono truncate">{handbook.filePath}</span>
      </div>
      <HandbookEditor
        value={handbook.content}
        onSave={(content) => updateHandbook.mutate(content)}
        saving={updateHandbook.isPending}
      />
    </div>
  );
}

function HandbookEditor({
  value,
  onSave,
  saving,
}: {
  value: string | null;
  onSave: (value: string) => void;
  saving: boolean;
}) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<"edit" | "preview">("preview");
  const [draft, setDraft] = useState(value ?? "");
  const [dirty, setDirty] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!dirty) setDraft(value ?? "");
  }, [value, dirty]);

  const handleChange = useCallback((newValue: string) => {
    setDraft(newValue);
    setDirty(true);
  }, []);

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
        <h3 className="text-sm font-semibold">AGENTS.md</h3>
        <div className="flex items-center gap-1">
          <Button
            variant={mode === "edit" ? "secondary" : "ghost"}
            size="xs"
            onClick={() => setMode("edit")}
          >
            <Pencil className="h-3 w-3 mr-1" />
            {t("components.docsTab.edit")}
          </Button>
          <Button
            variant={mode === "preview" ? "secondary" : "ghost"}
            size="xs"
            onClick={() => setMode("preview")}
          >
            <Eye className="h-3 w-3 mr-1" />
            {t("components.docsTab.preview")}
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
            placeholder={t("components.docsTab.handbookPlaceholder")}
            className="w-full min-h-[300px] p-4 bg-transparent text-sm font-mono resize-y outline-none placeholder:text-muted-foreground/50"
            spellCheck={false}
          />
        ) : (
          <div className="p-4">
            {draft ? (
              <MarkdownBody>{draft}</MarkdownBody>
            ) : (
              <p className="text-sm text-muted-foreground italic">
                {t("components.docsTab.noContent")}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      {dirty && (
        <div className="flex items-center justify-end gap-2 px-4 py-2 border-t border-border bg-muted/30">
          <Button variant="ghost" size="sm" onClick={handleDiscard} disabled={saving}>
            {t("components.docsTab.discard")}
          </Button>
          <Button size="sm" onClick={handleSave} disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                {t("components.docsTab.saving")}
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5 mr-1" />
                {t("components.docsTab.save")}
              </>
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
