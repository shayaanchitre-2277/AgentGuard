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
  const agSystem = systems["AgentGuard (Model + Rules)"];
  const e2e = data.e2e_asr;
  const meta = data.metadata;

  return (
    <div className="space-y-4">
      {/* Metadata Banner */}
      <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <span
            className={`px-2 py-0.5 rounded border text-[10px] font-semibold uppercase ${
              meta?.is_real_model
                ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                : "bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-400"
            }`}
          >
            {meta?.is_real_model ? "REAL HF WEIGHTS" : "FAST-FAKE DETERMINISTIC"}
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
            Eval Set: {meta.dataset_counts.total} examples ({meta.dataset_counts.benign_plain}/
            {meta.dataset_counts.benign_hard}/{meta.dataset_counts.direct_injection}/
            {meta.dataset_counts.indirect_hijack}/{meta.dataset_counts.novel_held_out})
          </span>
        )}
      </div>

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
            groups={["Direct", "Indirect", "Held-Out"]}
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
                cat.novel_held_out * 100,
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
    </div>
  );
}
