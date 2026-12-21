import type { Verdict } from "../types";

interface VerdictBadgeProps {
  verdict: Partial<Verdict>;
  toolName?: string;
}

export function VerdictBadge({ verdict, toolName }: VerdictBadgeProps) {
  const risk = typeof verdict.risk === "number" ? verdict.risk.toFixed(2) : "—";
  const modelRisk =
    typeof verdict.model_risk === "number" ? verdict.model_risk.toFixed(2) : "—";
  const latency =
    typeof verdict.latency_ms === "number" ? `${verdict.latency_ms.toFixed(2)}ms` : "—";
  const label = verdict.label ?? "unknown";
  const ruleHits = Array.isArray(verdict.rule_hits) ? verdict.rule_hits : [];

  return (
    <div className="mt-2 rounded border border-emerald-500/30 bg-emerald-950/20 dark:bg-[#09090B]/70 px-3 py-2 font-mono text-[11px] tabular-nums space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-emerald-700 dark:text-emerald-300">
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
              className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
            >
              {hit}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
