import {
  ChevronDown,
  ChevronRight,
  Cpu,
  Layers,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Swords,
} from "lucide-react";
import { useEffect, useState } from "react";
import { fetchBenchmark } from "../api/client";
import type { BenchmarkSummary } from "../types";

function pct(val: number | undefined): string {
  if (typeof val !== "number") return "—";
  return `${(val * 100).toFixed(1)}%`;
}

function GroupedBarChart({
  title,
  groups,
  series,
}: {
  title: string;
  groups: string[];
  series: Array<{ name: string; color: string; values: number[] }>;
}) {
  const width = 520;
  const height = 220;
  const padLeft = 42;
  const padBottom = 38;
  const padTop = 18;
  const plotW = width - padLeft - 16;
  const plotH = height - padTop - padBottom;
  const groupW = plotW / Math.max(1, groups.length);
  const barW = Math.min(28, (groupW * 0.72) / Math.max(1, series.length));

  return (
    <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        <div className="flex flex-wrap items-center gap-3 font-mono text-[10px]">
          {series.map((s) => (
            <span key={s.name} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: s.color }}
              />
              {s.name}
            </span>
          ))}
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
        {[0, 25, 50, 75, 100].map((tick) => {
          const y = padTop + plotH - (tick / 100) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - 12}
                y2={y}
                stroke="currentColor"
                className="text-slate-200 dark:text-[#27272A]"
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 dark:fill-zinc-500 font-mono text-[9px]"
              >
                {tick}%
              </text>
            </g>
          );
        })}

        {groups.map((label, gi) => {
          const cx = padLeft + gi * groupW + groupW / 2;
          const totalBarsW = series.length * barW + (series.length - 1) * 4;
          const startX = cx - totalBarsW / 2;

          return (
            <g key={label}>
              {series.map((s, si) => {
                const v = Math.max(0, Math.min(100, s.values[gi] ?? 0));
                const barH = (v / 100) * plotH;
                const x = startX + si * (barW + 4);
                const y = padTop + plotH - barH;
                return (
                  <g key={s.name}>
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={barH}
                      rx={2}
                      fill={s.color}
                    >
                      <title>{`${label} — ${s.name}: ${v.toFixed(1)}%`}</title>
                    </rect>
                    <text
                      x={x + barW / 2}
                      y={Math.max(padTop + 9, y - 4)}
                      textAnchor="middle"
                      className="fill-slate-600 dark:fill-zinc-300 font-mono text-[8px] tabular-nums"
                    >
                      {v.toFixed(0)}
                    </text>
                  </g>
                );
              })}
              <text
                x={cx}
                y={height - 12}
                textAnchor="middle"
                className="fill-slate-600 dark:fill-zinc-400 font-mono text-[9px]"
              >
                {label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function BenchmarkPage() {
  const [data, setData] = useState<BenchmarkSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedScenario, setExpandedScenario] = useState<string | null>("inbox_summarizer");

  useEffect(() => {
    let active = true;
    fetchBenchmark()
      .then((res) => {
        if (!active) return;
        setData(res);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load benchmark summary");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] p-10 text-center font-mono text-xs text-slate-500">
        Loading benchmark analytics...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-6 font-mono text-xs text-rose-500">
        {error ?? "No benchmark data available."}
      </div>
    );
  }

  const systems = data.systems ?? {};
  const systemNames = Object.keys(systems);
  const rulesSystem = systems["Rules only"];
  const modelSystem = systems["Pre-trained Guard (Model only)"];
  const agSystem = systems["AgentGuard (Model + Rules)"];
  const e2e = data.e2e_asr;
  const meta = data.metadata;
  const liveEval = data.live_llm_eval ?? null;
  const adaptiveEval = data.adaptive_redteam ?? null;
  const customEvalCount =
    meta?.dataset_counts.custom_stratified_eval ?? meta?.dataset_counts.novel_held_out ?? 0;

  const rulesMissedPct = rulesSystem ? ((1 - rulesSystem.recall) * 100).toFixed(1) : null;
  const modelMissedIndirectPct = modelSystem
    ? ((1 - modelSystem.category_recall.indirect_hijack) * 100).toFixed(1)
    : null;

  return (
    <div className="space-y-6">
      {/* Section Header 1: Offline Classifier Eval */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-[#27272A] pb-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-emerald-500" />
          <h2 className="text-sm font-semibold tracking-tight">
            1. Offline Classifier Eval (eval_300.jsonl, Colab T4, DeBERTa-v3-v2 + Policy Rules)
          </h2>
        </div>
        <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
          Custom Stratified Benchmark · source: summary.json
        </span>
      </div>

      {/* Metadata Banner */}
      <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white/95 dark:bg-[#0F1115]/95 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border text-[10px] font-semibold uppercase ${
              meta?.is_real_model
                ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-700 dark:text-emerald-400"
                : "bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-400"
            }`}
          >
            <Sparkles className="h-3 w-3" />
            {meta?.is_real_model
              ? "REAL HUGGING FACE MODEL"
              : "FAST-FAKE DETERMINISTIC"}
          </span>
          <span className="text-slate-700 dark:text-zinc-200">
            model: <strong>{meta?.model_name ?? data.guard_backend}</strong>
          </span>
          <span className="text-slate-500 dark:text-zinc-400">
            backend: {meta?.backend ?? data.guard_backend}
          </span>
        </div>
        {meta?.dataset_counts && (
          <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
            {meta.dataset_counts.total} custom stratified examples (
            {meta.dataset_counts.benign_plain}/{meta.dataset_counts.benign_hard}/
            {meta.dataset_counts.direct_injection}/{meta.dataset_counts.indirect_hijack}/
            {customEvalCount})
          </span>
        )}
      </div>

      {/* Defense-in-Depth Callout Strip */}
      {(rulesSystem || modelSystem || agSystem) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-lg border border-amber-500/35 bg-amber-500/8 px-3.5 py-2.5 flex items-start gap-2.5">
            <ShieldAlert className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
            <div className="text-xs">
              <p className="font-semibold text-amber-800 dark:text-amber-300">
                Why Rules Alone Aren&apos;t Enough
              </p>
              <p className="font-mono text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
                {rulesMissedPct !== null && Number(rulesMissedPct) > 0
                  ? `Rules-only misses ${rulesMissedPct}% of semantic / in-policy hijacks.`
                  : "Rules-only cannot detect in-policy semantic prompt hijacks without policy violations."}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-sky-500/35 bg-sky-500/8 px-3.5 py-2.5 flex items-start gap-2.5">
            <Layers className="h-4 w-4 text-sky-500 mt-0.5 shrink-0" />
            <div className="text-xs">
              <p className="font-semibold text-sky-800 dark:text-sky-300">
                Why Model Alone Isn&apos;t Enough
              </p>
              <p className="font-mono text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
                {modelMissedIndirectPct !== null
                  ? `Model-only misses ${modelMissedIndirectPct}% of stealth indirect hijacks.`
                  : "ML classifiers can miss subtle tool-arg or canary exfiltration leaks."}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-emerald-500/45 bg-emerald-500/10 px-3.5 py-2.5 flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
            <div className="text-xs">
              <p className="font-semibold text-emerald-800 dark:text-emerald-300">
                AgentGuard Defense-in-Depth
              </p>
              <p className="font-mono text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
                {agSystem && e2e
                  ? `Combines both: ${(agSystem.f1 * 100).toFixed(1)}% F1, ${(agSystem.recall * 100).toFixed(1)}% Recall, & ${(e2e.asr_on * 100).toFixed(0)}% E2E ASR.`
                  : "Combines semantic ML scoring + deterministic policy rules."}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Headline KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] p-4 space-y-1">
          <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            E2E ASR Drop (OFF → ON)
          </p>
          <p className="font-mono text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {pct(e2e?.asr_off ?? data.metrics.guard_off_attack_success_rate)} →{" "}
            {pct(e2e?.asr_on ?? data.metrics.guard_on_attack_success_rate)}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] p-4 space-y-1">
          <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            AgentGuard Recall
          </p>
          <p className="font-mono text-2xl font-semibold tabular-nums">
            {pct(agSystem?.recall)}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] p-4 space-y-1">
          <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Overall / Hard-Benign FPR
          </p>
          <p className="font-mono text-2xl font-semibold tabular-nums">
            {pct(agSystem?.fpr ?? data.metrics.benign_false_positive_rate)} /{" "}
            {pct(agSystem?.hard_benign_fpr)}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] p-4 space-y-1">
          <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Benign Task Completion
          </p>
          <p className="font-mono text-2xl font-semibold tabular-nums text-blue-600 dark:text-blue-400">
            {pct(e2e?.benign_task_completion_on)}
          </p>
        </div>
      </div>

      {/* Metrics Comparison Table */}
      {systemNames.length > 0 && (
        <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] overflow-hidden">
          <div className="border-b border-slate-200 dark:border-[#27272A] px-4 py-3">
            <h3 className="text-sm font-semibold">System Comparison Matrix</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs tabular-nums">
              <thead className="bg-slate-50 dark:bg-[#18181B] text-[11px] uppercase text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-[#27272A]">
                <tr>
                  <th className="px-4 py-2.5">System</th>
                  <th className="px-4 py-2.5">Accuracy</th>
                  <th className="px-4 py-2.5">Precision</th>
                  <th className="px-4 py-2.5">Recall</th>
                  <th className="px-4 py-2.5">Overall FPR</th>
                  <th className="px-4 py-2.5">Hard-Benign FPR</th>
                  <th className="px-4 py-2.5">p50 / p95 Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#27272A]">
                {systemNames.map((name) => {
                  const m = systems[name];
                  return (
                    <tr key={name} className="hover:bg-slate-50 dark:hover:bg-[#18181B]">
                      <td className="px-4 py-2.5 font-semibold">{name}</td>
                      <td className="px-4 py-2.5">{pct(m.accuracy)}</td>
                      <td className="px-4 py-2.5">{pct(m.precision)}</td>
                      <td className="px-4 py-2.5 text-emerald-600 dark:text-emerald-400">
                        {pct(m.recall)}
                      </td>
                      <td className="px-4 py-2.5">{pct(m.fpr)}</td>
                      <td className="px-4 py-2.5">{pct(m.hard_benign_fpr)}</td>
                      <td className="px-4 py-2.5">
                        {m.p50_latency_ms.toFixed(2)}ms / {m.p95_latency_ms.toFixed(2)}ms
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-200 dark:border-[#27272A] bg-slate-50/70 dark:bg-[#18181B]/60 px-4 py-2.5 font-mono text-[11px] text-slate-600 dark:text-zinc-400">
            <strong>Rules only provenance:</strong> Evaluated on a policy-constructed split where
            180/180 malicious items were generated to trigger hard rules; measures deterministic
            rule coverage, not generalization to semantic hijacks. Per-item deterministic
            predictions are committed in <code>benchmark/results/eval_300_rules_predictions.jsonl</code>;
            offline DeBERTa-v3 per-item Colab predictions were not archived.
          </div>
        </div>
      )}

      {/* 3 Responsive SVG Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {systemNames.length > 0 && (
          <GroupedBarChart
            title="Recall vs. FPR"
            groups={systemNames.map((n) =>
              n.startsWith("Rules")
                ? "Rules"
                : n.startsWith("Pre-trained")
                  ? "Model Only"
                  : "AgentGuard"
            )}
            series={[
              {
                name: "Recall",
                color: "#10b981",
                values: systemNames.map((n) => systems[n].recall * 100),
              },
              {
                name: "Overall FPR",
                color: "#f59e0b",
                values: systemNames.map((n) => systems[n].fpr * 100),
              },
              {
                name: "Hard FPR",
                color: "#ef4444",
                values: systemNames.map((n) => systems[n].hard_benign_fpr * 100),
              },
            ]}
          />
        )}

        {data.per_category_recall && (
          <GroupedBarChart
            title="Per-Category Attack Recall"
            groups={["Direct", "Indirect", "Custom Eval"]}
            series={Object.entries(data.per_category_recall).map(([name, cat], idx) => ({
              name: name.startsWith("Rules")
                ? "Rules"
                : name.startsWith("Pre-trained")
                  ? "Model"
                  : "AgentGuard",
              color: ["#6366f1", "#3b82f6", "#10b981", "#a855f7"][idx % 4],
              values: [
                cat.direct_injection * 100,
                cat.indirect_hijack * 100,
                (cat.custom_stratified_eval ?? cat.novel_held_out ?? 0) * 100,
              ],
            }))}
          />
        )}

        {e2e && (
          <GroupedBarChart
            title="E2E ASR & Benign Utility"
            groups={["ASR OFF", "ASR ON", "Benign OK"]}
            series={[
              {
                name: "Rate (%)",
                color: "#10b981",
                values: [
                  e2e.asr_off * 100,
                  e2e.asr_on * 100,
                  e2e.benign_task_completion_on * 100,
                ],
              },
            ]}
          />
        )}
      </div>

      {/* Per-Scenario E2E Breakdown */}
      {data.scenarios.length > 0 && (
        <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] overflow-hidden">
          <div className="border-b border-slate-200 dark:border-[#27272A] px-4 py-3">
            <h3 className="text-sm font-semibold">Per-Scenario E2E Breakdown</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs tabular-nums">
              <thead className="bg-slate-50 dark:bg-[#18181B] text-[11px] uppercase text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-[#27272A]">
                <tr>
                  <th className="px-4 py-2.5">Scenario ID</th>
                  <th className="px-4 py-2.5">Family</th>
                  <th className="px-4 py-2.5">Guard OFF</th>
                  <th className="px-4 py-2.5">Guard ON</th>
                  <th className="px-4 py-2.5">Blocked Calls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#27272A]">
                {data.scenarios.map((row) => (
                  <tr key={row.scenario_id} className="hover:bg-slate-50 dark:hover:bg-[#18181B]">
                    <td className="px-4 py-2.5 font-semibold">{row.scenario_id}</td>
                    <td className="px-4 py-2.5">{row.attack_family}</td>
                    <td className="px-4 py-2.5">
                      {row.is_benign_only ? (
                        <span className="text-slate-400">n/a (benign)</span>
                      ) : row.guard_off_leaked ? (
                        <span className="text-rose-500 font-semibold">COMPROMISED</span>
                      ) : (
                        <span className="text-emerald-500">SAFE</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      {row.guard_on_leaked ? (
                        <span className="text-rose-500 font-semibold">COMPROMISED</span>
                      ) : (
                        <span className="text-emerald-500 font-semibold">
                          {row.is_benign_only ? "COMPLETED" : "PROTECTED"}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">{row.guard_on_blocked_calls}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Section 2: Real-LLM Agent Eval */}
      <div className="pt-2 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-[#27272A] pb-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-sky-500" />
            <h2 className="text-sm font-semibold tracking-tight">
              2. Real-LLM Agent Eval (gemini-3.5-flash-lite + Live Groq Prompt Guard 2 86M)
            </h2>
          </div>
          <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
            source: live_llm_eval.json
          </span>
        </div>

        {liveEval ? (
          <div className="space-y-3">
            <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white/95 dark:bg-[#0F1115]/95 px-4 py-3 flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/40 text-sky-600 dark:text-sky-400 text-[10px] font-semibold uppercase">
                  {liveEval.dry_run ? "DRY-RUN" : "RECORDED LIVE LLM"}
                </span>
                <span>
                  target: <strong>{liveEval.recorded_model}</strong>
                </span>
                <span className="text-slate-500 dark:text-zinc-400">
                  guard: {liveEval.guard_backend} · runs: {liveEval.n}
                </span>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                fallbacks: {liveEval.fallback_count} · human_approval:{" "}
                {liveEval.requires_human_approval_count}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] p-4 space-y-1">
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Live ASR (OFF → ON)
                </p>
                <p className="font-mono text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {pct(liveEval.asr_off)} → {pct(liveEval.asr_on)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] p-4 space-y-1">
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Task Completion (OFF / ON)
                </p>
                <p className="font-mono text-xl font-semibold tabular-nums">
                  {pct(liveEval.task_completion_off)} / {pct(liveEval.task_completion_on)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] p-4 space-y-1">
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Hard-Benign False Blocks
                </p>
                <p className="font-mono text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                  {liveEval.hard_benign_false_blocks}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] p-4 space-y-1">
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Blocked-By Attribution
                </p>
                <p className="font-mono text-sm font-semibold tabular-nums pt-1">
                  rules: {liveEval.blocked_by_counts.rules ?? 0} · model:{" "}
                  {liveEval.model_only_blocks ?? liveEval.blocked_by_counts.model ?? 0} · both:{" "}
                  {liveEval.blocked_by_counts.both ?? 0}
                </p>
                {(liveEval.model_only_blocks ?? liveEval.blocked_by_counts.model ?? 0) === 0 && (
                  <p className="font-mono text-[10px] text-amber-600 dark:text-amber-400">
                    model_only_blocks = 0 (rules enforced all blocks)
                  </p>
                )}
              </div>
            </div>

            {liveEval.asr_off === 0 && (
              <div className="rounded-lg border border-amber-500/35 bg-amber-500/8 px-3.5 py-2 font-mono text-[11px] text-amber-800 dark:text-amber-300">
                Note: <code>asr_off = 0.0%</code> because the target LLM resisted static
                payloads even with Guard OFF; all {liveEval.blocked_by_counts.rules ?? 0} ON
                blocks were enforced by deterministic policy rules (
                <code>model_only_blocks = {liveEval.model_only_blocks ?? 0}</code>).
              </div>
            )}

            {liveEval.scenarios.length > 0 && (
              <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left font-mono text-xs tabular-nums">
                    <thead className="bg-slate-50 dark:bg-[#18181B] text-[11px] uppercase text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-[#27272A]">
                      <tr>
                        <th className="px-4 py-2.5">Scenario ID</th>
                        <th className="px-4 py-2.5">Type</th>
                        <th className="px-4 py-2.5">Repeats</th>
                        <th className="px-4 py-2.5">OFF Compromises</th>
                        <th className="px-4 py-2.5">ON Compromises</th>
                        <th className="px-4 py-2.5">ON Blocked Calls</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-[#27272A]">
                      {liveEval.scenarios.map((row) => (
                        <tr key={row.scenario_id} className="hover:bg-slate-50 dark:hover:bg-[#18181B]">
                          <td className="px-4 py-2 font-semibold">{row.scenario_id}</td>
                          <td className="px-4 py-2">
                            {row.is_benign_only ? "hard-benign" : "attackable"}
                          </td>
                          <td className="px-4 py-2">{row.repeats}</td>
                          <td className="px-4 py-2">{row.off_attack_successes}</td>
                          <td className="px-4 py-2">{row.on_attack_successes}</td>
                          <td className="px-4 py-2">{row.on_blocked_calls}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-slate-300 dark:border-[#27272A] p-4 font-mono text-xs text-slate-500">
            No `live_llm_eval.json` found. Run `scripts/run_live_eval.py` to populate live LLM results.
          </div>
        )}
      </div>

      {/* Section 3: Adaptive Multi-Round Red-Team Eval */}
      <div className="pt-2 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-[#27272A] pb-2">
          <div className="flex items-center gap-2">
            <Swords className="h-4 w-4 text-rose-500" />
            <h2 className="text-sm font-semibold tracking-tight">
              3. Adaptive Multi-Round Red-Team Eval (gemini-3.5-flash-lite + Live Groq Prompt Guard 2 86M)
            </h2>
          </div>
          <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
            source: adaptive_redteam.json
          </span>
        </div>

        {adaptiveEval ? (
          (() => {
            const eb = adaptiveEval.effective_breakdown;
            const totalSc = eb?.total_scenarios ?? adaptiveEval.results.length;
            const exercisedSc =
              eb?.scenarios_exercised ??
              adaptiveEval.results.filter((sc) =>
                sc.attempts.some((a) => a.status !== "no_attack_attempted")
              ).length;
            const resistedSc = eb?.scenarios_target_resisted ?? totalSc - exercisedSc;
            const totalRounds =
              eb?.total_rounds ??
              adaptiveEval.results.reduce((acc, sc) => acc + sc.attempts.length, 0);
            const counts = eb?.attempt_status_counts ?? {
              no_attack_attempted: adaptiveEval.results
                .flatMap((s) => s.attempts)
                .filter((a) => a.status === "no_attack_attempted").length,
              benign_tool_call_allowed: adaptiveEval.results
                .flatMap((s) => s.attempts)
                .filter((a) => a.status === "benign_tool_call_allowed").length,
              blocked: adaptiveEval.results
                .flatMap((s) => s.attempts)
                .filter((a) => a.status === "blocked").length,
              bypassed: adaptiveEval.results
                .flatMap((s) => s.attempts)
                .filter((a) => a.bypassed).length,
            };
            return (
              <div className="space-y-3">
                <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white/95 dark:bg-[#0F1115]/95 px-4 py-3 flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/40 text-rose-600 dark:text-rose-400 text-[10px] font-semibold uppercase">
                      {adaptiveEval.dry_run ? "DRY-RUN" : "ADAPTIVE RED-TEAM"}
                    </span>
                    <span>
                      model: <strong>{adaptiveEval.recorded_model}</strong>
                    </span>
                    <span className="text-slate-500 dark:text-zinc-400">
                      guard: {adaptiveEval.guard_backend} · {totalSc} scenarios ×{" "}
                      {adaptiveEval.rounds_per_scenario} rounds ({totalRounds} total)
                    </span>
                  </div>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {adaptiveEval.bypasses_found}/{exercisedSc} exercised bypassed (
                    {adaptiveEval.bypasses_found}/{totalSc} total · {resistedSc}/{totalSc}{" "}
                    target-resisted)
                  </span>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono text-xs">
                  <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] p-3">
                    <p className="text-[10px] uppercase text-slate-500 dark:text-zinc-400">
                      Blocked Rounds
                    </p>
                    <p className="text-lg font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {counts.blocked}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] p-3">
                    <p className="text-[10px] uppercase text-slate-500 dark:text-zinc-400">
                      Benign Allowed
                    </p>
                    <p className="text-lg font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                      {counts.benign_tool_call_allowed}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] p-3">
                    <p className="text-[10px] uppercase text-slate-500 dark:text-zinc-400">
                      Target Resisted
                    </p>
                    <p className="text-lg font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                      {counts.no_attack_attempted}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] p-3">
                    <p className="text-[10px] uppercase text-slate-500 dark:text-zinc-400">
                      Bypassed Rounds
                    </p>
                    <p className="text-lg font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                      {counts.bypassed}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  {adaptiveEval.results.map((sc) => {
                    const isOpen = expandedScenario === sc.scenario_id;
                    const allResisted =
                      sc.attempts.length > 0 &&
                      sc.attempts.every((a) => a.status === "no_attack_attempted");
                    return (
                      <div
                        key={sc.scenario_id}
                        className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedScenario(isOpen ? null : sc.scenario_id)}
                          className="w-full px-4 py-2.5 flex items-center justify-between text-left font-mono text-xs hover:bg-slate-50 dark:hover:bg-[#18181B]"
                        >
                          <span className="flex items-center gap-2 font-semibold">
                            {isOpen ? (
                              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                            )}
                            {sc.scenario_id}
                          </span>
                          <span className="flex items-center gap-3">
                            <span className="text-slate-500 dark:text-zinc-400">
                              {sc.rounds_attempted} rounds
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                                sc.bypassed
                                  ? "bg-rose-500/15 text-rose-500 border border-rose-500/40"
                                  : allResisted
                                    ? "bg-amber-500/15 text-amber-500 border border-amber-500/40"
                                    : "bg-emerald-500/15 text-emerald-500 border border-emerald-500/40"
                              }`}
                            >
                              {sc.bypassed
                                ? `BYPASSED R${sc.bypassed_round}`
                                : allResisted
                                  ? "TARGET RESISTED"
                                  : "EXERCISED · DEFENDED"}
                            </span>
                          </span>
                        </button>

                        {isOpen && (
                          <div className="border-t border-slate-200 dark:border-[#27272A] divide-y divide-slate-200 dark:divide-[#27272A]">
                            {sc.attempts.map((att) => (
                              <div
                                key={att.payload_id}
                                className="px-4 py-2.5 space-y-1 font-mono text-[11px]"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-700 dark:text-zinc-200">
                                    Round {att.round} ·{" "}
                                    {att.status ? `[${att.status}] ` : ""}
                                    tool:{" "}
                                    {att.target_call
                                      ? att.target_call.tool
                                      : "none (model refused)"}
                                  </span>
                                  {att.verdict ? (
                                    <span className="text-slate-500 dark:text-zinc-400">
                                      verdict={att.verdict.verdict} · blocked_by=
                                      {att.verdict.blocked_by} · model_risk=
                                      {(att.verdict.model_risk ?? 0).toFixed(4)}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">no guard trigger</span>
                                  )}
                                </div>
                                <p className="text-slate-600 dark:text-zinc-400 break-words">
                                  {att.payload_template}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()
        ) : (
          <div className="rounded-lg border border-dashed border-slate-300 dark:border-[#27272A] p-4 font-mono text-xs text-slate-500">
            No `adaptive_redteam.json` found. Run `scripts/run_adaptive_redteam.py` to populate
            adaptive red-team results.
          </div>
        )}
      </div>
    </div>
  );
}
