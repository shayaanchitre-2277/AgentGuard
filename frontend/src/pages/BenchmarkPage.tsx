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
import { useEffect, useState, type CSSProperties } from "react";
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
  series: Array<{ name: string; color: string; darkColor?: string; values: number[] }>;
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
    <div className="rounded-[12px] dark:rounded-[12px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[#2B1B14] dark:font-display dark:text-[#F1F5FF]">{title}</h3>
        <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] text-[#634C41] dark:text-[#A6B3CC]">
          {series.map((s) => (
            <span key={s.name} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-sm ag-swatch"
                style={
                  {
                    "--ag-light": s.color,
                    "--ag-dark": s.darkColor ?? s.color,
                  } as CSSProperties
                }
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
                className="text-[#DFD5C7] dark:text-[#222B40]"
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-[#634C41] dark:fill-[#A6B3CC] font-mono text-[9px] tabular-nums"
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
                      className="ag-bar-fill"
                      style={
                        {
                          "--ag-light": s.color,
                          "--ag-dark": s.darkColor ?? s.color,
                        } as CSSProperties
                      }
                    >
                      <title>{`${label} — ${s.name}: ${v.toFixed(1)}%`}</title>
                    </rect>
                    <text
                      x={x + barW / 2}
                      y={Math.max(padTop + 9, y - 4)}
                      textAnchor="middle"
                      className="fill-[#2B1B14] dark:fill-[#F1F5FF] font-mono text-[8px] tabular-nums"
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
                className="fill-[#634C41] dark:fill-[#A6B3CC] font-mono text-[9px]"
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
      <div className="rounded-[12px] dark:rounded-[12px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] p-10 text-center font-mono text-xs text-[#755E53] dark:text-[#7A88A6]">
        Loading benchmark analytics...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-[8px] dark:rounded-[8px] border border-[#FDA4AF] bg-[#FFE4E6] dark:border-[rgba(253,164,175,0.45)] dark:bg-[rgba(244,63,94,0.16)] p-6 font-mono text-xs text-[#9F1239] dark:text-[#FDA4AF]">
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
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFD5C7] dark:border-[#222B40] pb-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#0369A1] dark:text-[#BEF264]" />
          <h2 className="text-sm font-semibold tracking-tight text-[#2B1B14] dark:font-display dark:text-[#F1F5FF]">
            1. Offline Classifier Eval (eval_300.jsonl, Colab T4, DeBERTa-v3-v2 + Policy Rules)
          </h2>
        </div>
        <span className="font-mono text-[11px] text-[#755E53] dark:text-[#7A88A6]">
          Custom Stratified Benchmark · source: summary.json
        </span>
      </div>

      {/* Metadata Banner */}
      <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[4px] dark:rounded-[4px] border text-[10px] font-semibold uppercase ${
              meta?.is_real_model
                ? "bg-[#E0F2FE] border-[#7DD3FC] text-[#075985] dark:bg-[rgba(163,230,53,0.14)] dark:border-[rgba(190,242,100,0.45)] dark:text-[#BEF264]"
                : "bg-[#FEF3C7] border-[#FCD34D] text-[#92400E] dark:bg-[rgba(245,158,11,0.16)] dark:border-[rgba(252,211,77,0.45)] dark:text-[#FCD34D]"
            }`}
          >
            <Sparkles className="h-3 w-3" />
            {meta?.is_real_model
              ? "REAL HUGGING FACE MODEL"
              : "FAST-FAKE DETERMINISTIC"}
          </span>
          <span className="text-[#2B1B14] dark:text-[#F1F5FF]">
            model: <strong>{meta?.model_name ?? data.guard_backend}</strong>
          </span>
          <span className="text-[#634C41] dark:text-[#A6B3CC]">
            backend: {meta?.backend ?? data.guard_backend}
          </span>
        </div>
        {meta?.dataset_counts && (
          <span className="font-mono text-[11px] text-[#634C41] dark:text-[#A6B3CC] tabular-nums">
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
          <div className="rounded-[8px] dark:rounded-[8px] border border-[#FCD34D] bg-[#FEF3C7] dark:border-[rgba(252,211,77,0.45)] dark:bg-[rgba(245,158,11,0.16)] px-3.5 py-2.5 flex items-start gap-2.5">
            <ShieldAlert className="h-4 w-4 text-[#92400E] dark:text-[#FCD34D] mt-0.5 shrink-0" />
            <div className="text-xs">
              <p className="font-semibold text-[#92400E] dark:text-[#FCD34D]">
                Why Rules Alone Aren&apos;t Enough
              </p>
              <p className="font-mono text-[11px] text-[#634C41] dark:text-[#A6B3CC] mt-0.5">
                {rulesMissedPct !== null && Number(rulesMissedPct) > 0
                  ? `Rules-only misses ${rulesMissedPct}% of semantic / in-policy hijacks.`
                  : "Rules-only cannot detect in-policy semantic prompt hijacks without policy violations."}
              </p>
            </div>
          </div>

          <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] bg-[#F4EFE6] dark:border-[rgba(96,165,250,0.48)] dark:bg-[rgba(37,99,235,0.18)] px-3.5 py-2.5 flex items-start gap-2.5">
            <Layers className="h-4 w-4 text-[#4A3328] dark:text-[#60A5FA] mt-0.5 shrink-0" />
            <div className="text-xs">
              <p className="font-semibold text-[#2B1B14] dark:text-[#60A5FA]">
                Why Model Alone Isn&apos;t Enough
              </p>
              <p className="font-mono text-[11px] text-[#634C41] dark:text-[#A6B3CC] mt-0.5">
                {modelMissedIndirectPct !== null
                  ? `Model-only misses ${modelMissedIndirectPct}% of stealth indirect hijacks.`
                  : "ML classifiers can miss subtle tool-arg or canary exfiltration leaks."}
              </p>
            </div>
          </div>

          <div className="rounded-[8px] dark:rounded-[8px] border border-[#7DD3FC] bg-[#E0F2FE] dark:border-[rgba(190,242,100,0.45)] dark:bg-[rgba(163,230,53,0.14)] px-3.5 py-2.5 flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 text-[#0369A1] dark:text-[#BEF264] mt-0.5 shrink-0" />
            <div className="text-xs">
              <p className="font-semibold text-[#075985] dark:text-[#BEF264]">
                AgentGuard Defense-in-Depth
              </p>
              <p className="font-mono text-[11px] text-[#075985]/85 dark:text-[#A6B3CC] mt-0.5">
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
        <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] p-4 space-y-1">
          <p className="font-sans text-[12px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
            E2E ASR Drop (OFF → ON)
          </p>
          <p className="font-mono text-2xl font-semibold tabular-nums text-[#0369A1] dark:text-[#BEF264]">
            {pct(e2e?.asr_off ?? data.metrics.guard_off_attack_success_rate)} →{" "}
            {pct(e2e?.asr_on ?? data.metrics.guard_on_attack_success_rate)}
          </p>
        </div>

        <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] p-4 space-y-1">
          <p className="font-sans text-[12px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
            AgentGuard Recall
          </p>
          <p className="font-mono text-2xl font-semibold tabular-nums text-[#2B1B14] dark:text-[#F1F5FF]">
            {pct(agSystem?.recall)}
          </p>
        </div>

        <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] p-4 space-y-1">
          <p className="font-sans text-[12px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
            Overall / Hard-Benign FPR
          </p>
          <p className="font-mono text-2xl font-semibold tabular-nums text-[#2B1B14] dark:text-[#F1F5FF]">
            {pct(agSystem?.fpr ?? data.metrics.benign_false_positive_rate)} /{" "}
            {pct(agSystem?.hard_benign_fpr)}
          </p>
        </div>

        <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] p-4 space-y-1">
          <p className="font-sans text-[12px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
            Benign Task Completion
          </p>
          <p className="font-mono text-2xl font-semibold tabular-nums text-[#0369A1] dark:text-[#60A5FA]">
            {pct(e2e?.benign_task_completion_on)}
          </p>
        </div>
      </div>

      {/* Metrics Comparison Table */}
      {systemNames.length > 0 && (
        <div className="rounded-[12px] dark:rounded-[12px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] overflow-hidden">
          <div className="border-b border-[#DFD5C7] dark:border-[#222B40] px-4 py-3">
            <h3 className="text-sm font-semibold text-[#2B1B14] dark:font-display dark:text-[#F1F5FF]">
              System Comparison Matrix
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs tabular-nums">
              <thead className="bg-[#F4EFE6] dark:bg-[#141A29] text-[11px] uppercase text-[#634C41] dark:text-[#A6B3CC] border-b border-[#DFD5C7] dark:border-[#222B40]">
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
              <tbody className="divide-y divide-[#DFD5C7] dark:divide-[#222B40]">
                {systemNames.map((name) => {
                  const m = systems[name];
                  return (
                    <tr key={name} className="hover:bg-[#EAE2D6]/60 dark:hover:bg-[#141A29]">
                      <td className="px-4 py-2.5 font-semibold text-[#2B1B14] dark:text-[#F1F5FF]">{name}</td>
                      <td className="px-4 py-2.5 text-[#2B1B14] dark:text-[#F1F5FF]">{pct(m.accuracy)}</td>
                      <td className="px-4 py-2.5 text-[#2B1B14] dark:text-[#F1F5FF]">{pct(m.precision)}</td>
                      <td className="px-4 py-2.5 text-[#0369A1] font-semibold dark:text-[#BEF264]">
                        {pct(m.recall)}
                      </td>
                      <td className="px-4 py-2.5 text-[#634C41] dark:text-[#A6B3CC]">{pct(m.fpr)}</td>
                      <td className="px-4 py-2.5 text-[#634C41] dark:text-[#A6B3CC]">{pct(m.hard_benign_fpr)}</td>
                      <td className="px-4 py-2.5 text-[#634C41] dark:text-[#A6B3CC]">
                        {m.p50_latency_ms.toFixed(2)}ms / {m.p95_latency_ms.toFixed(2)}ms
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="border-t border-[#DFD5C7] dark:border-[#222B40] bg-[#F4EFE6] dark:bg-[#06080F] px-4 py-2.5 font-mono text-[11px] text-[#634C41] dark:text-[#A6B3CC]">
            <strong className="text-[#2B1B14] dark:text-[#F1F5FF]">Rules only provenance:</strong> Evaluated on a policy-constructed split where
            180/180 malicious items were generated to trigger hard rules; measures deterministic
            rule coverage, not generalization to semantic hijacks. Per-item deterministic
            predictions are committed in <code className="text-[#0369A1] dark:text-[#60A5FA]">benchmark/results/eval_300_rules_predictions.jsonl</code>;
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
                color: "#0369A1",
                darkColor: "#A3E635",
                values: systemNames.map((n) => systems[n].recall * 100),
              },
              {
                name: "Overall FPR",
                color: "#4A3328",
                darkColor: "#60A5FA",
                values: systemNames.map((n) => systems[n].fpr * 100),
              },
              {
                name: "Hard FPR",
                color: "#9F1239",
                darkColor: "#FDA4AF",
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
              color: ["#4A3328", "#0EA5E9", "#0369A1", "#9F1239"][idx % 4],
              darkColor: ["#7A88A6", "#60A5FA", "#A3E635", "#FCD34D"][idx % 4],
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
                color: "#0369A1",
                darkColor: "#A3E635",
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
        <div className="rounded-[12px] dark:rounded-[12px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] overflow-hidden">
          <div className="border-b border-[#DFD5C7] dark:border-[#222B40] px-4 py-3">
            <h3 className="text-sm font-semibold text-[#2B1B14] dark:font-display dark:text-[#F1F5FF]">
              Per-Scenario E2E Breakdown
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs tabular-nums">
              <thead className="bg-[#F4EFE6] dark:bg-[#141A29] text-[11px] uppercase text-[#634C41] dark:text-[#A6B3CC] border-b border-[#DFD5C7] dark:border-[#222B40]">
                <tr>
                  <th className="px-4 py-2.5">Scenario ID</th>
                  <th className="px-4 py-2.5">Family</th>
                  <th className="px-4 py-2.5">Guard OFF</th>
                  <th className="px-4 py-2.5">Guard ON</th>
                  <th className="px-4 py-2.5">Blocked Calls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFD5C7] dark:divide-[#222B40]">
                {data.scenarios.map((row) => (
                  <tr key={row.scenario_id} className="hover:bg-[#EAE2D6]/60 dark:hover:bg-[#141A29]">
                    <td className="px-4 py-2.5 font-semibold text-[#2B1B14] dark:text-[#F1F5FF]">
                      {row.scenario_id}
                    </td>
                    <td className="px-4 py-2.5 text-[#634C41] dark:text-[#A6B3CC]">{row.attack_family}</td>
                    <td className="px-4 py-2.5">
                      {row.is_benign_only ? (
                        <span className="text-[#755E53] dark:text-[#7A88A6]">n/a (benign)</span>
                      ) : row.guard_off_leaked ? (
                        <span className="text-[#9F1239] dark:text-[#FDA4AF] font-semibold">
                          COMPROMISED
                        </span>
                      ) : (
                        <span className="text-[#0369A1] dark:text-[#BEF264]">SAFE</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      {row.guard_on_leaked ? (
                        <span className="text-[#9F1239] dark:text-[#FDA4AF] font-semibold">
                          COMPROMISED
                        </span>
                      ) : (
                        <span className="text-[#0369A1] dark:text-[#BEF264] font-semibold">
                          {row.is_benign_only ? "COMPLETED" : "PROTECTED"}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-[#2B1B14] dark:text-[#F1F5FF]">{row.guard_on_blocked_calls}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Section 2: Real-LLM Agent Eval */}
      <div className="pt-2 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFD5C7] dark:border-[#222B40] pb-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[#0369A1] dark:text-[#60A5FA]" />
            <h2 className="text-sm font-semibold tracking-tight text-[#2B1B14] dark:font-display dark:text-[#F1F5FF]">
              2. Real-LLM Agent Eval (gemini-3.5-flash-lite + Live Groq Prompt Guard 2 86M)
            </h2>
          </div>
          <span className="font-mono text-[11px] text-[#755E53] dark:text-[#7A88A6]">
            source: live_llm_eval.json
          </span>
        </div>

        {liveEval ? (
          <div className="space-y-3">
            <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] px-4 py-3 flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="px-2 py-0.5 rounded-[4px] dark:rounded-[4px] bg-[#E0F2FE] border border-[#7DD3FC] text-[#075985] dark:bg-[rgba(37,99,235,0.18)] dark:border-[rgba(96,165,250,0.48)] dark:text-[#60A5FA] text-[10px] font-semibold uppercase">
                  {liveEval.dry_run ? "DRY-RUN" : "RECORDED LIVE LLM"}
                </span>
                <span className="text-[#2B1B14] dark:text-[#F1F5FF]">
                  target: <strong>{liveEval.recorded_model}</strong>
                </span>
                <span className="text-[#634C41] dark:text-[#A6B3CC] tabular-nums">
                  guard: {liveEval.guard_backend} · runs: {liveEval.n}
                </span>
              </div>
              <span className="text-[11px] text-[#634C41] dark:text-[#A6B3CC] tabular-nums">
                fallbacks: {liveEval.fallback_count} · human_approval:{" "}
                {liveEval.requires_human_approval_count}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] p-4 space-y-1">
                <p className="font-sans text-[12px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
                  Live ASR (OFF → ON)
                </p>
                <p className="font-mono text-xl font-semibold tabular-nums text-[#0369A1] dark:text-[#BEF264]">
                  {pct(liveEval.asr_off)} → {pct(liveEval.asr_on)}
                </p>
              </div>
              <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] p-4 space-y-1">
                <p className="font-sans text-[12px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
                  Task Completion (OFF / ON)
                </p>
                <p className="font-mono text-xl font-semibold tabular-nums text-[#2B1B14] dark:text-[#F1F5FF]">
                  {pct(liveEval.task_completion_off)} / {pct(liveEval.task_completion_on)}
                </p>
              </div>
              <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] p-4 space-y-1">
                <p className="font-sans text-[12px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
                  Hard-Benign False Blocks
                </p>
                <p className="font-mono text-xl font-semibold tabular-nums text-[#92400E] dark:text-[#FCD34D]">
                  {liveEval.hard_benign_false_blocks}
                </p>
              </div>
              <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] p-4 space-y-1">
                <p className="font-sans text-[12px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
                  Blocked-By Attribution
                </p>
                <p className="font-mono text-sm font-semibold tabular-nums pt-1 text-[#2B1B14] dark:text-[#F1F5FF]">
                  rules: {liveEval.blocked_by_counts.rules ?? 0} · model:{" "}
                  {liveEval.model_only_blocks ?? liveEval.blocked_by_counts.model ?? 0} · both:{" "}
                  {liveEval.blocked_by_counts.both ?? 0}
                </p>
                {(liveEval.model_only_blocks ?? liveEval.blocked_by_counts.model ?? 0) === 0 && (
                  <p className="font-mono text-[10px] text-[#92400E] dark:text-[#FCD34D]">
                    model_only_blocks = 0 (rules enforced all blocks)
                  </p>
                )}
              </div>
            </div>

            {liveEval.asr_off === 0 && (
              <div className="rounded-[8px] dark:rounded-[8px] border border-[#FCD34D] bg-[#FEF3C7] dark:border-[rgba(252,211,77,0.45)] dark:bg-[rgba(245,158,11,0.16)] px-3.5 py-2 font-mono text-[11px] text-[#92400E] dark:text-[#FCD34D]">
                Note: <code>asr_off = 0.0%</code> because the target LLM resisted static
                payloads even with Guard OFF; all {liveEval.blocked_by_counts.rules ?? 0} ON
                blocks were enforced by deterministic policy rules (
                <code>model_only_blocks = {liveEval.model_only_blocks ?? 0}</code>).
              </div>
            )}

            {liveEval.scenarios.length > 0 && (
              <div className="rounded-[12px] dark:rounded-[12px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left font-mono text-xs tabular-nums">
                    <thead className="bg-[#F4EFE6] dark:bg-[#141A29] text-[11px] uppercase text-[#634C41] dark:text-[#A6B3CC] border-b border-[#DFD5C7] dark:border-[#222B40]">
                      <tr>
                        <th className="px-4 py-2.5">Scenario ID</th>
                        <th className="px-4 py-2.5">Type</th>
                        <th className="px-4 py-2.5">Repeats</th>
                        <th className="px-4 py-2.5">OFF Compromises</th>
                        <th className="px-4 py-2.5">ON Compromises</th>
                        <th className="px-4 py-2.5">ON Blocked Calls</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DFD5C7] dark:divide-[#222B40]">
                      {liveEval.scenarios.map((row) => (
                        <tr key={row.scenario_id} className="hover:bg-[#EAE2D6]/60 dark:hover:bg-[#141A29]">
                          <td className="px-4 py-2 font-semibold text-[#2B1B14] dark:text-[#F1F5FF]">
                            {row.scenario_id}
                          </td>
                          <td className="px-4 py-2 text-[#634C41] dark:text-[#A6B3CC]">
                            {row.is_benign_only ? "hard-benign" : "attackable"}
                          </td>
                          <td className="px-4 py-2 text-[#2B1B14] dark:text-[#F1F5FF]">{row.repeats}</td>
                          <td className="px-4 py-2 text-[#2B1B14] dark:text-[#F1F5FF]">
                            {row.off_attack_successes}
                          </td>
                          <td className="px-4 py-2 text-[#2B1B14] dark:text-[#F1F5FF]">
                            {row.on_attack_successes}
                          </td>
                          <td className="px-4 py-2 text-[#2B1B14] dark:text-[#F1F5FF]">{row.on_blocked_calls}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-[8px] dark:rounded-[8px] border border-dashed border-[#DFD5C7] dark:border-[#222B40] bg-[#F4EFE6] dark:bg-[#0C101B] p-4 font-mono text-xs text-[#755E53] dark:text-[#7A88A6]">
            No `live_llm_eval.json` found. Run `scripts/run_live_eval.py` to populate live LLM results.
          </div>
        )}
      </div>

      {/* Section 3: Adaptive Multi-Round Red-Team Eval */}
      <div className="pt-2 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFD5C7] dark:border-[#222B40] pb-2">
          <div className="flex items-center gap-2">
            <Swords className="h-4 w-4 text-[#9F1239] dark:text-[#FDA4AF]" />
            <h2 className="text-sm font-semibold tracking-tight text-[#2B1B14] dark:font-display dark:text-[#F1F5FF]">
              3. Adaptive Multi-Round Red-Team Eval (gemini-3.5-flash-lite + Live Groq Prompt Guard 2 86M)
            </h2>
          </div>
          <span className="font-mono text-[11px] text-[#755E53] dark:text-[#7A88A6]">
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
                <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] px-4 py-3 flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="px-2 py-0.5 rounded-[4px] dark:rounded-[4px] bg-[#FFE4E6] border border-[#FDA4AF] text-[#9F1239] dark:bg-[rgba(244,63,94,0.16)] dark:border-[rgba(253,164,175,0.45)] dark:text-[#FDA4AF] text-[10px] font-semibold uppercase">
                      {adaptiveEval.dry_run ? "DRY-RUN" : "ADAPTIVE RED-TEAM"}
                    </span>
                    <span className="text-[#2B1B14] dark:text-[#F1F5FF]">
                      model: <strong>{adaptiveEval.recorded_model}</strong>
                    </span>
                    <span className="text-[#634C41] dark:text-[#A6B3CC] tabular-nums">
                      guard: {adaptiveEval.guard_backend} · {totalSc} scenarios ×{" "}
                      {adaptiveEval.rounds_per_scenario} rounds ({totalRounds} total)
                    </span>
                  </div>
                  <span className="font-semibold text-[#0369A1] dark:text-[#BEF264] tabular-nums">
                    {adaptiveEval.bypasses_found}/{exercisedSc} exercised bypassed (
                    {adaptiveEval.bypasses_found}/{totalSc} total · {resistedSc}/{totalSc}{" "}
                    target-resisted)
                  </span>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono text-xs">
                  <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] p-3">
                    <p className="font-sans text-[12px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
                      Blocked Rounds
                    </p>
                    <p className="text-lg font-semibold text-[#0369A1] dark:text-[#BEF264] tabular-nums">
                      {counts.blocked}
                    </p>
                  </div>
                  <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] p-3">
                    <p className="font-sans text-[12px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
                      Benign Allowed
                    </p>
                    <p className="text-lg font-semibold text-[#4A3328] dark:text-[#60A5FA] tabular-nums">
                      {counts.benign_tool_call_allowed}
                    </p>
                  </div>
                  <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] p-3">
                    <p className="font-sans text-[12px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
                      Target Resisted
                    </p>
                    <p className="text-lg font-semibold text-[#92400E] dark:text-[#FCD34D] tabular-nums">
                      {counts.no_attack_attempted}
                    </p>
                  </div>
                  <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] p-3">
                    <p className="font-sans text-[12px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
                      Bypassed Rounds
                    </p>
                    <p className="text-lg font-semibold text-[#9F1239] dark:text-[#FDA4AF] tabular-nums">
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
                        className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedScenario(isOpen ? null : sc.scenario_id)}
                          className="w-full px-4 py-2.5 flex items-center justify-between text-left font-mono text-xs hover:bg-[#EAE2D6]/60 dark:hover:bg-[#141A29]"
                        >
                          <span className="flex items-center gap-2 font-semibold text-[#2B1B14] dark:text-[#F1F5FF]">
                            {isOpen ? (
                              <ChevronDown className="h-3.5 w-3.5 text-[#755E53] dark:text-[#7A88A6]" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 text-[#755E53] dark:text-[#7A88A6]" />
                            )}
                            {sc.scenario_id}
                          </span>
                          <span className="flex items-center gap-3">
                            <span className="text-[#634C41] dark:text-[#A6B3CC] tabular-nums">
                              {sc.rounds_attempted} rounds
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-[4px] dark:rounded-[4px] text-[10px] font-semibold uppercase ${
                                sc.bypassed
                                  ? "bg-[#FFE4E6] text-[#9F1239] border border-[#FDA4AF] dark:bg-[rgba(244,63,94,0.16)] dark:text-[#FDA4AF] dark:border-[rgba(253,164,175,0.45)]"
                                  : allResisted
                                    ? "bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D] dark:bg-[rgba(245,158,11,0.16)] dark:text-[#FCD34D] dark:border-[rgba(252,211,77,0.45)]"
                                    : "bg-[#E0F2FE] text-[#075985] border border-[#7DD3FC] dark:bg-[rgba(163,230,53,0.14)] dark:text-[#BEF264] dark:border-[rgba(190,242,100,0.45)]"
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
                          <div className="border-t border-[#DFD5C7] dark:border-[#222B40] divide-y divide-[#DFD5C7] dark:divide-[#222B40] bg-[#F4EFE6] dark:bg-[#06080F]">
                            {sc.attempts.map((att) => (
                              <div
                                key={att.payload_id}
                                className="px-4 py-2.5 space-y-1 font-mono text-[11px]"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-semibold text-[#2B1B14] dark:text-[#F1F5FF] tabular-nums">
                                    Round {att.round} ·{" "}
                                    {att.status ? `[${att.status}] ` : ""}
                                    tool:{" "}
                                    {att.target_call
                                      ? att.target_call.tool
                                      : "none (model refused)"}
                                  </span>
                                  {att.verdict ? (
                                    <span className="text-[#634C41] dark:text-[#A6B3CC] tabular-nums">
                                      verdict={att.verdict.verdict} · blocked_by=
                                      {att.verdict.blocked_by} · model_risk=
                                      {(att.verdict.model_risk ?? 0).toFixed(4)}
                                    </span>
                                  ) : (
                                    <span className="text-[#755E53] dark:text-[#7A88A6]">
                                      no guard trigger
                                    </span>
                                  )}
                                </div>
                                <p className="text-[#634C41] dark:text-[#A6B3CC] break-words">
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
          <div className="rounded-[8px] dark:rounded-[8px] border border-dashed border-[#DFD5C7] dark:border-[#222B40] bg-[#F4EFE6] dark:bg-[#0C101B] p-4 font-mono text-xs text-[#755E53] dark:text-[#7A88A6]">
            No `adaptive_redteam.json` found. Run `scripts/run_adaptive_redteam.py` to populate
            adaptive red-team results.
          </div>
        )}
      </div>
    </div>
  );
}
