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
      cls: "bg-[#2B1B14] text-[#FBF8F3] dark:bg-[rgba(163,230,53,0.14)] dark:text-[#BEF264]",
    };
  }
  if (verdict.blocked_by === "model") {
    return {
      text: verdict.requires_human_approval
        ? "ML Classifier · Human Approval"
        : "ML Classifier",
      cls: "bg-[#FEF3C7] text-[#92400E] dark:bg-[rgba(245,158,11,0.16)] dark:text-[#FCD34D]",
    };
  }
  if (verdict.blocked_by === "both") {
    return {
      text: "Rules + ML",
      cls: "bg-[#FFFFFF] text-[#075985] dark:bg-[rgba(37,99,235,0.18)] dark:text-[#60A5FA]",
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
    <div className="mt-2.5 pt-2.5 border-t border-[#7DD3FC]/60 dark:border-[rgba(190,242,100,0.22)] font-mono text-[11px] tabular-nums space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#634C41] dark:text-[#A6B3CC]">
        <ShieldCheck className="h-3.5 w-3.5 text-[#0369A1] dark:text-[#BEF264] shrink-0" aria-hidden="true" />
        {attribution && (
          <span
            className={`px-1.5 py-0.5 rounded-[4px] text-[10px] font-semibold whitespace-nowrap ${attribution.cls}`}
          >
            {attribution.text}
          </span>
        )}
        {toolName && (
          <span>
            tool <strong className="text-[#2B1B14] dark:text-[#F1F5FF]">{toolName}</strong>
          </span>
        )}
        <span>
          risk <strong className="text-[#0369A1] dark:text-[#BEF264]">{risk}</strong>
        </span>
        <span>
          label <strong className="text-[#2B1B14] dark:text-[#F1F5FF]">{label}</strong>
        </span>
        <span>
          model <strong className="text-[#2B1B14] dark:text-[#F1F5FF]">{modelRisk}</strong>
        </span>
        <span>
          latency <strong className="text-[#2B1B14] dark:text-[#F1F5FF]">{latency}</strong>
        </span>
      </div>
      {(ruleHits.length > 0 || sourceMeta) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px]">
          {ruleHits.length > 0 && (
            <span className="text-[#9F1239] dark:text-[#BEF264]">
              <span className="text-[#755E53] dark:text-[#7A88A6] mr-1">rules:</span>
              {ruleHits.map((hit, idx) => (
                <span key={hit}>
                  {idx > 0 && <span className="text-[#755E53] dark:text-[#7A88A6]"> · </span>}
                  <span className="font-semibold">{hit}</span>
                  <span className="opacity-75 ml-1">{getRuleOwaspTag(hit)}</span>
                </span>
              ))}
            </span>
          )}
          {sourceMeta && (
            <span
              className={
                sourceMeta.isLive
                  ? "text-[#075985] dark:text-[#60A5FA]"
                  : "text-[#755E53] dark:text-[#A6B3CC]"
              }
            >
              {sourceMeta.text}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
