import { ShieldCheck } from "lucide-react";
import type { Verdict } from "../types";
import { getRuleOwaspTag } from "../utils/owasp";

interface VerdictBadgeProps {
  verdict: Partial<Verdict>;
  toolName?: string;
}

function getAttributionLabel(verdict: Partial<Verdict>): { text: string; cls: string } | null {
  if (verdict.blocked_by === "rules") {
    return {
      text: "Policy Rules",
      cls: "bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300",
    };
  }
  if (verdict.blocked_by === "model") {
    return {
      text: verdict.requires_human_approval
        ? "ML Classifier · Human Approval"
        : "ML Classifier",
      cls: "bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300",
    };
  }
  if (verdict.blocked_by === "both") {
    return {
      text: "Rules + ML",
      cls: "bg-emerald-500/20 border-emerald-500/50 text-emerald-700 dark:text-emerald-300",
    };
  }
  return null;
}

function formatGuardSource(source?: string): { text: string; isLive: boolean } | null {
  if (!source) return null;
  if (source.startsWith("groq:") || source.startsWith("hf:")) {
    return { text: `Live ML · ${source}`, isLive: true };
  }
  if (source.includes("fallback") || source.startsWith("fake:")) {
    return { text: `Fallback/Offline · ${source}`, isLive: false };
  }
  return { text: source, isLive: false };
}

export function VerdictBadge({ verdict, toolName }: VerdictBadgeProps) {
  const risk = typeof verdict.risk === "number" ? verdict.risk.toFixed(2) : "—";
  const modelRisk =
    typeof verdict.model_risk === "number" ? verdict.model_risk.toFixed(2) : "—";
  const latency =
    typeof verdict.latency_ms === "number" ? `${verdict.latency_ms.toFixed(2)}ms` : "—";
  const label = verdict.label ?? "unknown";
  const ruleHits = Array.isArray(verdict.rule_hits) ? verdict.rule_hits : [];
  const attribution = getAttributionLabel(verdict);
  const sourceMeta = formatGuardSource(verdict.guard_source);

  return (
    <div className="mt-2 rounded border border-emerald-500/35 bg-emerald-950/15 dark:bg-[#09090B]/80 px-3 py-2 font-mono text-[11px] tabular-nums space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-emerald-700 dark:text-emerald-300">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
        {attribution && (
          <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${attribution.cls}`}>
            {attribution.text}
          </span>
        )}
        {sourceMeta && (
          <span
            className={`px-1.5 py-0.5 rounded border text-[10px] ${
              sourceMeta.isLive
                ? "bg-sky-500/12 border-sky-500/35 text-sky-700 dark:text-sky-300"
                : "bg-slate-500/12 border-slate-400/35 text-slate-600 dark:text-zinc-400"
            }`}
          >
            {sourceMeta.text}
          </span>
        )}
        {toolName && (
          <span>
            tool: <strong className="text-slate-900 dark:text-white">{toolName}</strong>
          </span>
        )}
        <span>
          risk: <strong className="text-emerald-600 dark:text-emerald-400">{risk}</strong>
        </span>
        <span>
          label: <strong className="text-slate-900 dark:text-white">{label}</strong>
        </span>
        <span>
          model_risk: <strong>{modelRisk}</strong>
        </span>
        <span>
          latency: <strong>{latency}</strong>
        </span>
      </div>
      {ruleHits.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-slate-500 dark:text-zinc-400">rule_hits:</span>
          {ruleHits.map((hit) => (
            <span
              key={hit}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
            >
              <span>{hit}</span>
              <span className="text-[9px] opacity-75">[{getRuleOwaspTag(hit)}]</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
