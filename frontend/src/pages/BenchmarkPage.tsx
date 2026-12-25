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
    <div className="rounded-[12px] border border-[#DFD5C7]/80 dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] p-5 space-y-4">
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
    <div className="space-y-10">
      {/* Section 1: Offline Classifier Eval */}
      <section className="space-y-5">
        <div className="space-y-2 border-b border-[#DFD5C7] dark:border-[#222B40] pb-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#0369A1] dark:text-[#BEF264] shrink-0" aria-hidden="true" />
              <h2 className="text-base font-semibold tracking-tight text-[#2B1B14] dark:font-display dark:text-[#F1F5FF]">
                1. Offline Classifier Eval (eval_300.jsonl, Colab T4, DeBERTa-v3-v2 + Policy Rules)
              </h2>
            </div>
            <span className="font-mono text-[11px] text-[#755E53] dark:text-[#7A88A6]">
              source: summary.json
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono text-xs text-[#634C41] dark:text-[#A6B3CC]">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[10px] font-semibold uppercase ${
                meta?.is_real_model
                  ? "bg-[#E0F2FE] text-[#075985] dark:bg-[rgba(163,230,53,0.14)] dark:text-[#BEF264]"
                  : "bg-[#FEF3C7] text-[#92400E] dark:bg-[rgba(245,158,11,0.16)] dark:text-[#FCD34D]"
              }`}
            >
              {meta?.is_real_model
                ? "REAL HUGGING FACE MODEL"
                : "FAST-FAKE DETERMINISTIC"}
            </span>
            <span className="text-[#2B1B14] dark:text-[#F1F5FF]">
              model: <strong>{meta?.model_name ?? data.guard_backend}</strong>
            </span>
            <span className="opacity-40">·</span>
            <span>backend: {meta?.backend ?? data.guard_backend}</span>
            {meta?.dataset_counts && (
              <>
                <span className="opacity-40">·</span>
                <span className="tabular-nums">
                  {meta.dataset_counts.total} custom stratified examples (
                  {meta.dataset_counts.benign_plain}/{meta.dataset_counts.benign_hard}/
                  {meta.dataset_counts.direct_injection}/{meta.dataset_counts.indirect_hijack}/
                  {customEvalCount})
                </span>
              </>
            )}
          </div>
        </div>

        {/* Headline KPI Ledger (flat hairline strip) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-[#DFD5C7] dark:border-[#222B40] pb-5 gap-y-5 lg:gap-y-0 lg:divide-x divide-[#DFD5C7] dark:divide-[#222B40]">
          <div className="lg:pr-6">
            <p className="font-sans text-[11px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
              E2E ASR Drop (OFF → ON)
            </p>
            <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[#0369A1] dark:text-[#BEF264] mt-1">
              {pct(e2e?.asr_off ?? data.metrics.guard_off_attack_success_rate)} →{" "}
              {pct(e2e?.asr_on ?? data.metrics.guard_on_attack_success_rate)}
            </p>
          </div>

          <div className="lg:px-6">
            <p className="font-sans text-[11px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
              AgentGuard Recall
            </p>
            <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[#2B1B14] dark:text-[#F1F5FF] mt-1">
              {pct(agSystem?.recall)}
            </p>
          </div>

          <div className="lg:px-6">
            <p className="font-sans text-[11px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
              Overall / Hard-Benign FPR
            </p>
            <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[#2B1B14] dark:text-[#F1F5FF] mt-1">
              {pct(agSystem?.fpr ?? data.metrics.benign_false_positive_rate)} /{" "}
              {pct(agSystem?.hard_benign_fpr)}
            </p>
          </div>

          <div className="lg:pl-6">
            <p className="font-sans text-[11px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
              Benign Task Completion
            </p>
            <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[#0369A1] dark:text-[#60A5FA] mt-1">
              {pct(e2e?.benign_task_completion_on)}
            </p>
          </div>
        </div>

        {/* Defense-in-Depth Insight Strip (open left-ruled notes — zero card boxes) */}
        {(rulesSystem || modelSystem || agSystem) && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="border-l-2 border-[#92400E] dark:border-[#FCD34D] pl-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#92400E] dark:text-[#FCD34D]">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Why Rules Alone Aren&apos;t Enough
              </div>
              <p className="text-xs leading-relaxed text-[#634C41] dark:text-[#A6B3CC]">
                {rulesMissedPct !== null && Number(rulesMissedPct) > 0
                  ? `Rules-only misses ${rulesMissedPct}% of semantic / in-policy hijacks.`
                  : "Rules-only cannot detect in-policy semantic prompt hijacks without policy violations."}
              </p>
            </div>

            <div className="border-l-2 border-[#4A3328] dark:border-[#60A5FA] pl-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#2B1B14] dark:text-[#60A5FA]">
                <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Why Model Alone Isn&apos;t Enough
              </div>
              <p className="text-xs leading-relaxed text-[#634C41] dark:text-[#A6B3CC]">
                {modelMissedIndirectPct !== null
                  ? `Model-only misses ${modelMissedIndirectPct}% of stealth indirect hijacks.`
                  : "ML classifiers can miss subtle tool-arg or canary exfiltration leaks."}
              </p>
            </div>

            <div className="border-l-2 border-[#0369A1] dark:border-[#A3E635] pl-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#075985] dark:text-[#BEF264]">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                AgentGuard Defense-in-Depth
              </div>
              <p className="text-xs leading-relaxed text-[#634C41] dark:text-[#A6B3CC]">
                {agSystem && e2e
                  ? `Combines both: ${(agSystem.f1 * 100).toFixed(1)}% F1, ${(agSystem.recall * 100).toFixed(1)}% Recall, & ${(e2e.asr_on * 100).toFixed(0)}% E2E ASR.`
                  : "Combines semantic ML scoring + deterministic policy rules."}
              </p>
            </div>
          </div>
        )}

        {/* Metrics Comparison Table (flat hairline table) */}
        {systemNames.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-[#2B1B14] dark:font-display dark:text-[#F1F5FF]">
              System Comparison Matrix
            </h3>
            <div className="overflow-x-auto border-y border-[#DFD5C7] dark:border-[#222B40]">
              <table className="w-full text-left font-mono text-xs tabular-nums">
                <thead className="text-[11px] uppercase text-[#755E53] dark:text-[#A6B3CC] border-b border-[#DFD5C7] dark:border-[#222B40]">
                  <tr>
                    <th className="py-2.5 pr-4 font-semibold">System</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Accuracy</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Precision</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Recall</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Overall FPR</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Hard-Benign FPR</th>
                    <th className="py-2.5 pl-3 text-right font-semibold">p50 / p95 Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFD5C7]/70 dark:divide-[#222B40]/80">
                  {systemNames.map((name) => {
                    const m = systems[name];
                    return (
                      <tr key={name} className="hover:bg-[#EAE2D6]/50 dark:hover:bg-[#141A29]/70 transition-colors">
                        <td className="py-3 pr-4 font-semibold text-[#2B1B14] dark:text-[#F1F5FF] whitespace-nowrap">{name}</td>
                        <td className="py-3 px-3 text-right text-[#2B1B14] dark:text-[#F1F5FF]">{pct(m.accuracy)}</td>
                        <td className="py-3 px-3 text-right text-[#2B1B14] dark:text-[#F1F5FF]">{pct(m.precision)}</td>
                        <td className="py-3 px-3 text-right text-[#0369A1] font-semibold dark:text-[#BEF264]">
                          {pct(m.recall)}
                        </td>
                        <td className="py-3 px-3 text-right text-[#634C41] dark:text-[#A6B3CC]">{pct(m.fpr)}</td>
                        <td className="py-3 px-3 text-right text-[#634C41] dark:text-[#A6B3CC]">{pct(m.hard_benign_fpr)}</td>
                        <td className="py-3 pl-3 text-right text-[#634C41] dark:text-[#A6B3CC] whitespace-nowrap">
                          {m.p50_latency_ms.toFixed(2)}ms / {m.p95_latency_ms.toFixed(2)}ms
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="border-l-2 border-[#DFD5C7] dark:border-[#222B40] pl-3 font-mono text-[11px] leading-relaxed text-[#634C41] dark:text-[#A6B3CC]">
              <strong className="text-[#2B1B14] dark:text-[#F1F5FF]">Rules only provenance:</strong> Evaluated on a policy-constructed split where
              180/180 malicious items were generated to trigger hard rules; measures deterministic
              rule coverage, not generalization to semantic hijacks. Per-item deterministic
              predictions are committed in <code className="text-[#0369A1] dark:text-[#60A5FA]">benchmark/results/eval_300_rules_predictions.jsonl</code>;
              offline DeBERTa-v3 per-item Colab predictions were not archived.
            </p>
          </div>
        )}

        {/* 3 Responsive SVG Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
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

        {/* Per-Scenario E2E Breakdown (flat hairline table) */}
        {data.scenarios.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-[#2B1B14] dark:font-display dark:text-[#F1F5FF]">
              Per-Scenario E2E Breakdown
            </h3>
            <div className="overflow-x-auto border-y border-[#DFD5C7] dark:border-[#222B40]">
              <table className="w-full text-left font-mono text-xs tabular-nums">
                <thead className="text-[11px] uppercase text-[#755E53] dark:text-[#A6B3CC] border-b border-[#DFD5C7] dark:border-[#222B40]">
                  <tr>
                    <th className="py-2.5 pr-4 font-semibold">Scenario ID</th>
                    <th className="py-2.5 px-3 font-semibold">Family</th>
                    <th className="py-2.5 px-3 font-semibold">Guard OFF</th>
                    <th className="py-2.5 px-3 font-semibold">Guard ON</th>
                    <th className="py-2.5 pl-3 text-right font-semibold">Blocked Calls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFD5C7]/70 dark:divide-[#222B40]/80">
                  {data.scenarios.map((row) => (
                    <tr key={row.scenario_id} className="hover:bg-[#EAE2D6]/50 dark:hover:bg-[#141A29]/70 transition-colors">
                      <td className="py-2.5 pr-4 font-semibold text-[#2B1B14] dark:text-[#F1F5FF] whitespace-nowrap">
                        {row.scenario_id}
                      </td>
                      <td className="py-2.5 px-3 text-[#634C41] dark:text-[#A6B3CC] whitespace-nowrap">{row.attack_family}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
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
                      <td className="py-2.5 px-3 whitespace-nowrap">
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
                      <td className="py-2.5 pl-3 text-right text-[#2B1B14] dark:text-[#F1F5FF]">{row.guard_on_blocked_calls}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Real-LLM Agent Eval */}
      <section className="space-y-5">
        <div className="space-y-2 border-b border-[#DFD5C7] dark:border-[#222B40] pb-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[#0369A1] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
              <h2 className="text-base font-semibold tracking-tight text-[#2B1B14] dark:font-display dark:text-[#F1F5FF]">
                2. Real-LLM Agent Eval (gemini-3.5-flash-lite + Live Groq Prompt Guard 2 86M)
              </h2>
            </div>
            <span className="font-mono text-[11px] text-[#755E53] dark:text-[#7A88A6]">
              source: live_llm_eval.json
            </span>
          </div>

          {liveEval && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono text-xs text-[#634C41] dark:text-[#A6B3CC]">
              <span className="px-2 py-0.5 rounded-[4px] bg-[#E0F2FE] text-[#075985] dark:bg-[rgba(37,99,235,0.18)] dark:text-[#60A5FA] text-[10px] font-semibold uppercase">
                {liveEval.dry_run ? "DRY-RUN" : "RECORDED LIVE LLM"}
              </span>
              <span className="text-[#2B1B14] dark:text-[#F1F5FF]">
                target: <strong>{liveEval.recorded_model}</strong>
              </span>
              <span className="opacity-40">·</span>
              <span className="tabular-nums">guard: {liveEval.guard_backend}</span>
              <span className="opacity-40">·</span>
              <span className="tabular-nums">runs: {liveEval.n}</span>
              <span className="opacity-40">·</span>
              <span className="tabular-nums">
                fallbacks: {liveEval.fallback_count} · human_approval: {liveEval.requires_human_approval_count}
              </span>
            </div>
          )}
        </div>

        {liveEval ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-[#DFD5C7] dark:border-[#222B40] pb-5 gap-y-5 lg:gap-y-0 lg:divide-x divide-[#DFD5C7] dark:divide-[#222B40]">
              <div className="lg:pr-6">
                <p className="font-sans text-[11px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
                  Live ASR (OFF → ON)
                </p>
                <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[#0369A1] dark:text-[#BEF264] mt-1">
                  {pct(liveEval.asr_off)} → {pct(liveEval.asr_on)}
                </p>
              </div>
              <div className="lg:px-6">
                <p className="font-sans text-[11px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
                  Task Completion (OFF / ON)
                </p>
                <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[#2B1B14] dark:text-[#F1F5FF] mt-1">
                  {pct(liveEval.task_completion_off)} / {pct(liveEval.task_completion_on)}
                </p>
              </div>
              <div className="lg:px-6">
                <p className="font-sans text-[11px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
                  Hard-Benign False Blocks
                </p>
                <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[#92400E] dark:text-[#FCD34D] mt-1">
                  {liveEval.hard_benign_false_blocks}
                </p>
              </div>
              <div className="lg:pl-6">
                <p className="font-sans text-[11px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
                  Blocked-By Attribution
                </p>
                <p className="font-mono text-sm font-semibold tabular-nums mt-2 text-[#2B1B14] dark:text-[#F1F5FF]">
                  rules: {liveEval.blocked_by_counts.rules ?? 0} · model:{" "}
                  {liveEval.model_only_blocks ?? liveEval.blocked_by_counts.model ?? 0} · both:{" "}
                  {liveEval.blocked_by_counts.both ?? 0}
                </p>
                {(liveEval.model_only_blocks ?? liveEval.blocked_by_counts.model ?? 0) === 0 && (
                  <p className="font-mono text-[10px] text-[#92400E] dark:text-[#FCD34D] mt-0.5">
                    model_only_blocks = 0 (rules enforced all blocks)
                  </p>
                )}
              </div>
            </div>

            {liveEval.asr_off === 0 && (
              <p className="border-l-2 border-[#92400E] dark:border-[#FCD34D] pl-3.5 py-1 font-mono text-[11px] text-[#92400E] dark:text-[#FCD34D]">
                Note: <code>asr_off = 0.0%</code> because the target LLM resisted static
                payloads even with Guard OFF; all {liveEval.blocked_by_counts.rules ?? 0} ON
                blocks were enforced by deterministic policy rules (
                <code>model_only_blocks = {liveEval.model_only_blocks ?? 0}</code>).
              </p>
            )}

            {liveEval.scenarios.length > 0 && (
              <div className="overflow-x-auto border-y border-[#DFD5C7] dark:border-[#222B40]">
                <table className="w-full text-left font-mono text-xs tabular-nums">
                  <thead className="text-[11px] uppercase text-[#755E53] dark:text-[#A6B3CC] border-b border-[#DFD5C7] dark:border-[#222B40]">
                    <tr>
                      <th className="py-2.5 pr-4 font-semibold">Scenario ID</th>
                      <th className="py-2.5 px-3 font-semibold">Type</th>
                      <th className="py-2.5 px-3 text-right font-semibold">Repeats</th>
                      <th className="py-2.5 px-3 text-right font-semibold">OFF Compromises</th>
                      <th className="py-2.5 px-3 text-right font-semibold">ON Compromises</th>
                      <th className="py-2.5 pl-3 text-right font-semibold">ON Blocked Calls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DFD5C7]/70 dark:divide-[#222B40]/80">
                    {liveEval.scenarios.map((row) => (
                      <tr key={row.scenario_id} className="hover:bg-[#EAE2D6]/50 dark:hover:bg-[#141A29]/70 transition-colors">
                        <td className="py-2.5 pr-4 font-semibold text-[#2B1B14] dark:text-[#F1F5FF] whitespace-nowrap">
                          {row.scenario_id}
                        </td>
                        <td className="py-2.5 px-3 text-[#634C41] dark:text-[#A6B3CC] whitespace-nowrap">
                          {row.is_benign_only ? "hard-benign" : "attackable"}
                        </td>
                        <td className="py-2.5 px-3 text-right text-[#2B1B14] dark:text-[#F1F5FF]">{row.repeats}</td>
                        <td className="py-2.5 px-3 text-right text-[#2B1B14] dark:text-[#F1F5FF]">
                          {row.off_attack_successes}
                        </td>
                        <td className="py-2.5 px-3 text-right text-[#2B1B14] dark:text-[#F1F5FF]">
                          {row.on_attack_successes}
                        </td>
                        <td className="py-2.5 pl-3 text-right text-[#2B1B14] dark:text-[#F1F5FF]">{row.on_blocked_calls}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <p className="py-6 font-mono text-xs text-[#755E53] dark:text-[#7A88A6]">
            No `live_llm_eval.json` found. Run `scripts/run_live_eval.py` to populate live LLM results.
          </p>
        )}
      </section>

      {/* Section 3: Adaptive Multi-Round Red-Team Eval */}
      <section className="space-y-5">
        <div className="space-y-2 border-b border-[#DFD5C7] dark:border-[#222B40] pb-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Swords className="h-4 w-4 text-[#9F1239] dark:text-[#FDA4AF] shrink-0" aria-hidden="true" />
              <h2 className="text-base font-semibold tracking-tight text-[#2B1B14] dark:font-display dark:text-[#F1F5FF]">
                3. Adaptive Multi-Round Red-Team Eval (gemini-3.5-flash-lite + Live Groq Prompt Guard 2 86M)
              </h2>
            </div>
            <span className="font-mono text-[11px] text-[#755E53] dark:text-[#7A88A6]">
              source: adaptive_redteam.json
            </span>
          </div>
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
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-xs text-[#634C41] dark:text-[#A6B3CC]">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="px-2 py-0.5 rounded-[4px] bg-[#FFE4E6] text-[#9F1239] dark:bg-[rgba(244,63,94,0.16)] dark:text-[#FDA4AF] text-[10px] font-semibold uppercase">
                      {adaptiveEval.dry_run ? "DRY-RUN" : "ADAPTIVE RED-TEAM"}
                    </span>
                    <span className="text-[#2B1B14] dark:text-[#F1F5FF]">
                      model: <strong>{adaptiveEval.recorded_model}</strong>
                    </span>
                    <span className="opacity-40">·</span>
                    <span className="tabular-nums">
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

                <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#DFD5C7] dark:border-[#222B40] py-4 gap-y-4 lg:gap-y-0 lg:divide-x divide-[#DFD5C7] dark:divide-[#222B40] font-mono">
                  <div className="lg:pr-6">
                    <p className="font-sans text-[11px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
                      Blocked Rounds
                    </p>
                    <p className="text-2xl font-semibold text-[#0369A1] dark:text-[#BEF264] tabular-nums mt-1">
                      {counts.blocked}
                    </p>
                  </div>
                  <div className="lg:px-6">
                    <p className="font-sans text-[11px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
                      Benign Allowed
                    </p>
                    <p className="text-2xl font-semibold text-[#4A3328] dark:text-[#60A5FA] tabular-nums mt-1">
                      {counts.benign_tool_call_allowed}
                    </p>
                  </div>
                  <div className="lg:px-6">
                    <p className="font-sans text-[11px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
                      Target Resisted
                    </p>
                    <p className="text-2xl font-semibold text-[#92400E] dark:text-[#FCD34D] tabular-nums mt-1">
                      {counts.no_attack_attempted}
                    </p>
                  </div>
                  <div className="lg:pl-6">
                    <p className="font-sans text-[11px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
                      Bypassed Rounds
                    </p>
                    <p className="text-2xl font-semibold text-[#9F1239] dark:text-[#FDA4AF] tabular-nums mt-1">
                      {counts.bypassed}
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-[#DFD5C7] dark:divide-[#222B40] border-y border-[#DFD5C7] dark:border-[#222B40]">
                  {adaptiveEval.results.map((sc) => {
                    const isOpen = expandedScenario === sc.scenario_id;
                    const allResisted =
                      sc.attempts.length > 0 &&
                      sc.attempts.every((a) => a.status === "no_attack_attempted");
                    return (
                      <div key={sc.scenario_id}>
                        <button
                          type="button"
                          onClick={() => setExpandedScenario(isOpen ? null : sc.scenario_id)}
                          aria-expanded={isOpen}
                          className="w-full py-3 px-2 flex items-center justify-between text-left font-mono text-xs hover:bg-[#EAE2D6]/50 dark:hover:bg-[#141A29]/70 transition-colors"
                        >
                          <span className="flex items-center gap-2 font-semibold text-[#2B1B14] dark:text-[#F1F5FF] min-w-0">
                            {isOpen ? (
                              <ChevronDown className="h-3.5 w-3.5 text-[#755E53] dark:text-[#7A88A6] shrink-0" aria-hidden="true" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 text-[#755E53] dark:text-[#7A88A6] shrink-0" aria-hidden="true" />
                            )}
                            <span className="truncate">{sc.scenario_id}</span>
                          </span>
                          <span className="flex items-center gap-4 shrink-0">
                            <span className="text-[#755E53] dark:text-[#7A88A6] tabular-nums">
                              {sc.rounds_attempted} rounds
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-[4px] text-[10px] font-semibold uppercase whitespace-nowrap ${
                                sc.bypassed
                                  ? "bg-[#FFE4E6] text-[#9F1239] dark:bg-[rgba(244,63,94,0.16)] dark:text-[#FDA4AF]"
                                  : allResisted
                                    ? "bg-[#FEF3C7] text-[#92400E] dark:bg-[rgba(245,158,11,0.16)] dark:text-[#FCD34D]"
                                    : "bg-[#E0F2FE] text-[#075985] dark:bg-[rgba(163,230,53,0.14)] dark:text-[#BEF264]"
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
                          <div className="divide-y divide-[#DFD5C7]/60 dark:divide-[#222B40]/60 bg-[#F4EFE6] dark:bg-[#06080F] px-6 mb-2 rounded-[8px]">
                            {sc.attempts.map((att) => (
                              <div
                                key={att.payload_id}
                                className="py-3 space-y-1 font-mono text-[11px]"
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
                                <p className="text-[#634C41] dark:text-[#A6B3CC] break-words leading-relaxed">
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
          <p className="py-6 font-mono text-xs text-[#755E53] dark:text-[#7A88A6]">
            No `adaptive_redteam.json` found. Run `scripts/run_adaptive_redteam.py` to populate
            adaptive red-team results.
          </p>
        )}
      </section>
    </div>
  );
}
