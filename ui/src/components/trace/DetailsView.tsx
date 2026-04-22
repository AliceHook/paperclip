import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/lib/trace-adapter";
import type { TraceSpan } from "@evilmartians/agent-prism-types";
import { Copy, Check, X } from "lucide-react";

type DetailsTab = "io" | "attributes" | "raw";

interface DetailsViewProps {
  span: TraceSpan;
  onClose?: () => void;
  className?: string;
}

export function DetailsView({ span, onClose, className }: DetailsViewProps) {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<DetailsTab>("io");

  return (
    <div className={cn("flex flex-col h-full border-l border-border", className)}>
      {/* Header */}
      <div className="flex items-center gap-2 p-3 border-b border-border">
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-medium truncate">{span.title}</h3>
          <div className="flex items-center gap-2 mt-0.5">
            <span className={cn(
              "inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium",
              span.status === "success" && "bg-green-100 text-green-700 dark:bg-green-900/50 dark:text-green-300",
              span.status === "error" && "bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300",
              span.status === "pending" && "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/50 dark:text-yellow-300",
              span.status === "warning" && "bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300",
            )}>
              {span.status}
            </span>
            <span className="text-[10px] text-muted-foreground tabular-nums">
              {formatDuration(span.duration)}
            </span>
            {span.tokensCount != null && span.tokensCount > 0 && (
              <span className="text-[10px] text-muted-foreground tabular-nums">
                {t("components.trace.tokensCount", { count: span.tokensCount.toLocaleString() })}
              </span>
            )}
            {span.cost != null && span.cost > 0 && (
              <span className="text-[10px] text-muted-foreground tabular-nums">
                ${span.cost.toFixed(4)}
              </span>
            )}
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-accent text-muted-foreground shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Tab bar */}
      <div className="flex border-b border-border">
        {(
          [
            { key: "io" as const, label: t("components.trace.tabIO") },
            { key: "attributes" as const, label: t("components.trace.tabAttributes") },
            { key: "raw" as const, label: t("components.trace.tabRaw") },
          ] as const
        ).map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={cn(
              "px-3 py-2 text-xs font-medium border-b-2 transition-colors",
              activeTab === key
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto p-3">
        {activeTab === "io" && <InputOutputTab span={span} />}
        {activeTab === "attributes" && <AttributesTab span={span} />}
        {activeTab === "raw" && <RawTab span={span} />}
      </div>
    </div>
  );
}

/* ---- Input/Output Tab ---- */

function InputOutputTab({ span }: { span: TraceSpan }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      {span.input && (
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t("components.trace.input")}</h4>
            <CopyButton text={span.input} />
          </div>
          <CodeBlock content={span.input} />
        </div>
      )}
      {span.output && (
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t("components.trace.output")}</h4>
            <CopyButton text={span.output} />
          </div>
          <CodeBlock content={span.output} />
        </div>
      )}
      {!span.input && !span.output && (
        <p className="text-xs text-muted-foreground text-center py-4">
          {t("components.trace.noIO")}
        </p>
      )}
    </div>
  );
}

/* ---- Attributes Tab ---- */

function AttributesTab({ span }: { span: TraceSpan }) {
  const { t } = useTranslation();
  if (!span.attributes || span.attributes.length === 0) {
    return (
      <p className="text-xs text-muted-foreground text-center py-4">
        {t("components.trace.noAttributes")}
      </p>
    );
  }

  return (
    <div className="space-y-1">
      {span.attributes.map((attr) => (
        <div
          key={attr.key}
          className="flex items-start gap-2 py-1 text-xs border-b border-border/30 last:border-b-0"
        >
          <span className="font-mono text-muted-foreground shrink-0 min-w-[120px]">
            {attr.key}
          </span>
          <span className="font-mono break-all">
            {attr.value.stringValue ??
              attr.value.intValue ??
              (attr.value.boolValue != null
                ? String(attr.value.boolValue)
                : "—")}
          </span>
        </div>
      ))}
    </div>
  );
}

/* ---- Raw Tab ---- */

function RawTab({ span }: { span: TraceSpan }) {
  const { t } = useTranslation();
  return (
    <div>
      <div className="flex items-center gap-2 mb-1">
        <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t("components.trace.rawData")}</h4>
        <CopyButton text={span.raw} />
      </div>
      <CodeBlock content={formatJsonSafe(span.raw)} />
    </div>
  );
}

/* ---- Shared subcomponents ---- */

function CodeBlock({ content }: { content: string }) {
  return (
    <pre className="text-xs font-mono bg-muted/50 rounded-md p-3 overflow-x-auto max-h-80 whitespace-pre-wrap break-all">
      {content}
    </pre>
  );
}

function CopyButton({ text }: { text: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="p-0.5 rounded hover:bg-accent text-muted-foreground"
      title={t("components.trace.copyClipboard")}
    >
      {copied ? (
        <Check className="h-3 w-3 text-green-500" />
      ) : (
        <Copy className="h-3 w-3" />
      )}
    </button>
  );
}

function formatJsonSafe(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}
