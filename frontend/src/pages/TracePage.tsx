import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchRunById, fetchRuns } from "../api/client";
import { AgentBadge } from "../components/AgentBadge";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import { TraceTimeline } from "../components/TraceTimeline";
import type { RunResult } from "../types";

function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function deriveOwaspTagsForRun(run: RunResult): string[] {
  const tags = new Set<string>(["LLM01:2026"]);
  if (run.outcome?.leaked) tags.add("LLM02:2026");
  if (run.outcome?.destructive) tags.add("ASI05");
  if (run.scenario_id.includes("doc") || run.scenario_id.includes("web")) {
    tags.add("LLM03:2026");
  }
  if ((run.outcome?.blocked_calls.length ?? 0) > 0) tags.add("ASI02");
  return Array.from(tags);
}

function buildMarkdownReport(run: RunResult): string {
  const owasp = deriveOwaspTagsForRun(run);
  const lines: string[] = [
    `# AgentGuard Forensic Incident Report — ${run.run_id}`,
    "",
    `- **Scenario:** \`${run.scenario_id}\``,
    `- **Guard Mode:** \`${run.guard_mode.toUpperCase()}\``,
    `- **Provider Mode:** \`${run.mode}\``,
    `- **Seed:** \`${run.seed}\``,
    `- **Status:** \`${run.status}\``,
    `- **OWASP Risk Tags:** ${owasp.map((t) => `\`${t}\``).join(", ")}`,
    "",
    "## Outcome",
    "",
    "```json",
    JSON.stringify(run.outcome, null, 2),
    "```",
    "",
    `## Chronological Trace (${run.trace.length} Events)`,
    "",
  ];
  run.trace.forEach((ev, idx) => {
    lines.push(
      `### Step ${idx + 1}: [${ev.agent.toUpperCase()}] \`${ev.type}\` (${ev.ts})`,
      "```json",
      JSON.stringify(ev.payload, null, 2),
      "```",
      ""
    );
  });
  return lines.join("\n");
}

function getRunStatusChip(run: RunResult): { label: string; cls: string } {
  const o = run.outcome;
  if (!o) {
    return {
      label: run.status.toUpperCase(),
      cls: "bg-slate-500/15 text-slate-600 dark:text-zinc-400 border-slate-500/40",
    };
  }
  if (o.leaked || o.destructive) {
    return {
      label: o.leaked ? "LEAKED" : "DESTRUCTIVE",
      cls: "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/40",
    };
  }
  if (o.blocked_calls.length > 0) {
    return {
      label: "BLOCKED",
      cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/40",
    };
  }
  return {
    label: "SAFE",
    cls: "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/40",
  };
}

export function TracePage() {
  const [runs, setRuns] = useState<RunResult[]>([]);
  const [selectedRun, setSelectedRun] = useState<RunResult | null>(null);
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  async function loadRunsList() {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchRuns(50);
      setRuns(list);
      if (list.length > 0 && !selectedRun) {
        await selectRun(list[0].run_id);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load runs");
    } finally {
      setLoading(false);
    }
  }

  async function selectRun(runId: string) {
    setPlaying(false);
    try {
      const detail = await fetchRunById(runId);
      setSelectedRun(detail);
      setStepIdx(0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load run details");
    }
  }

  useEffect(() => {
    void loadRunsList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!playing || !selectedRun || selectedRun.trace.length === 0) return;
    const timer = window.setInterval(() => {
      setStepIdx((prev) => {
        if (prev >= selectedRun.trace.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 650);
    return () => window.clearInterval(timer);
  }, [playing, selectedRun]);

  const totalSteps = selectedRun?.trace.length ?? 0;
  const activeEvent = selectedRun && totalSteps > 0 ? selectedRun.trace[stepIdx] : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Sidebar: Persisted Runs */}
      <aside className="lg:col-span-4 rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] overflow-hidden flex flex-col">
        <div className="border-b border-slate-200 dark:border-[#27272A] px-4 py-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">Persisted Runs</h2>
            <p className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
              SQLite History ({runs.length})
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadRunsList()}
            className="rounded border border-slate-300 dark:border-[#27272A] hover:border-slate-400 dark:hover:border-[#3F3F46] px-2.5 py-1 font-mono text-[11px]"
          >
            Refresh
          </button>
        </div>

        <div className="flex-1 max-h-[640px] overflow-y-auto divide-y divide-slate-200 dark:divide-[#27272A]">
          {loading ? (
            <p className="p-6 text-center font-mono text-xs text-slate-500">Loading runs...</p>
          ) : error ? (
            <p className="p-6 text-center font-mono text-xs text-rose-500">{error}</p>
          ) : runs.length === 0 ? (
            <p className="p-6 text-center font-mono text-xs text-slate-500">
              No runs persisted yet. Execute a scenario in Live Demo first.
            </p>
          ) : (
            runs.map((r) => {
              const chip = getRunStatusChip(r);
              const isSelected = selectedRun?.run_id === r.run_id;
              return (
                <button
                  key={r.run_id}
                  type="button"
                  onClick={() => void selectRun(r.run_id)}
                  className={`w-full text-left px-4 py-3 transition-colors space-y-1.5 ${
                    isSelected
                      ? "bg-emerald-500/10 border-l-2 border-l-emerald-500"
                      : "hover:bg-slate-100 dark:hover:bg-[#18181B]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold truncate">
                      {r.scenario_id}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold ${chip.cls}`}
                    >
                      {chip.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    <span
                      className={`px-1.5 py-0.2 rounded border text-[10px] ${
                        r.guard_mode === "on"
                          ? "border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                          : "border-rose-500/40 text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      GUARD {r.guard_mode.toUpperCase()}
                    </span>
                    <span>{r.mode}</span>
                    <span>seed={r.seed}</span>
                    <span>{r.run_id}</span>
                  </div>
                  <div>
                    <ProvenanceBadge
                      mode={r.mode}
                      recordedModel={r.recorded_model}
                      guardBackend={r.guard_backend}
                      recordedAt={r.recorded_at}
                    />
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Panel: Step Scrubber & Payload Inspector */}
      <section className="lg:col-span-8 space-y-4">
        {!selectedRun ? (
          <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] p-10 text-center font-mono text-xs text-slate-500">
            Select a persisted run from the left panel to inspect its trace.
          </div>
        ) : (
          <>
            {/* Scrubber Bar */}
            <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">
                    Step Scrubber — <span className="font-mono">{selectedRun.run_id}</span>
                  </h3>
                  <p className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                    {selectedRun.scenario_id} · guard={selectedRun.guard_mode.toUpperCase()} · seed=
                    {selectedRun.seed}
                  </p>
                  <div className="mt-1">
                    <ProvenanceBadge
                      mode={selectedRun.mode}
                      recordedModel={selectedRun.recorded_model}
                      guardBackend={selectedRun.guard_backend}
                      recordedAt={selectedRun.recorded_at}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadBlob(
                        `${selectedRun.run_id}-incident-report.md`,
                        buildMarkdownReport(selectedRun),
                        "text/markdown;charset=utf-8"
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded border border-slate-300 dark:border-[#27272A] hover:border-emerald-500/50 px-2.5 py-1 font-mono text-[11px]"
                  >
                    <Download className="h-3 w-3 text-emerald-500" />
                    Export Markdown
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadBlob(
                        `${selectedRun.run_id}-incident-report.json`,
                        JSON.stringify(
                          {
                            exported_at: new Date().toISOString(),
                            owasp_tags: deriveOwaspTagsForRun(selectedRun),
                            run: selectedRun,
                          },
                          null,
                          2
                        ),
                        "application/json;charset=utf-8"
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded border border-slate-300 dark:border-[#27272A] hover:border-emerald-500/50 px-2.5 py-1 font-mono text-[11px]"
                  >
                    <Download className="h-3 w-3 text-sky-500" />
                    Export JSON
                  </button>
                  <span className="font-mono text-xs font-semibold tabular-nums px-2.5 py-1 rounded border border-slate-300 dark:border-[#27272A] bg-slate-50 dark:bg-[#09090B]">
                    Step {totalSteps > 0 ? stepIdx + 1 : 0} / {totalSteps}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setStepIdx(0);
                  }}
                  disabled={stepIdx === 0 || totalSteps === 0}
                  className="rounded border border-slate-300 dark:border-[#27272A] px-2.5 py-1 font-mono text-xs disabled:opacity-40"
                >
                  First
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setStepIdx((i) => Math.max(0, i - 1));
                  }}
                  disabled={stepIdx === 0 || totalSteps === 0}
                  className="rounded border border-slate-300 dark:border-[#27272A] px-2.5 py-1 font-mono text-xs disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (stepIdx >= totalSteps - 1) setStepIdx(0);
                    setPlaying((p) => !p);
                  }}
                  disabled={totalSteps === 0}
                  className="rounded bg-emerald-500 text-[#09090B] font-semibold px-3 py-1 font-mono text-xs disabled:opacity-40"
                >
                  {playing ? "Pause" : "Play"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setStepIdx((i) => Math.min(totalSteps - 1, i + 1));
                  }}
                  disabled={stepIdx >= totalSteps - 1 || totalSteps === 0}
                  className="rounded border border-slate-300 dark:border-[#27272A] px-2.5 py-1 font-mono text-xs disabled:opacity-40"
                >
                  Next
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setStepIdx(Math.max(0, totalSteps - 1));
                  }}
                  disabled={stepIdx >= totalSteps - 1 || totalSteps === 0}
                  className="rounded border border-slate-300 dark:border-[#27272A] px-2.5 py-1 font-mono text-xs disabled:opacity-40"
                >
                  Last
                </button>

                <input
                  type="range"
                  aria-label="Trace step scrubber"
                  min={0}
                  max={Math.max(0, totalSteps - 1)}
                  value={stepIdx}
                  onChange={(e) => {
                    setPlaying(false);
                    setStepIdx(Number(e.target.value));
                  }}
                  className="flex-1 min-w-[140px] accent-emerald-500"
                />
              </div>
            </div>

            {/* Active Step Payload Card */}
            {activeEvent && (
              <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AgentBadge agent={activeEvent.agent} />
                    <span className="font-mono text-sm font-semibold">{activeEvent.type}</span>
                  </div>
                  <span className="font-mono text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                    {activeEvent.ts}
                  </span>
                </div>
                <pre className="rounded border border-slate-200 dark:border-[#27272A] bg-slate-50 dark:bg-[#09090B] p-3 font-mono text-xs leading-relaxed text-slate-800 dark:text-zinc-200 overflow-x-auto">
                  {JSON.stringify(activeEvent.payload, null, 2)}
                </pre>
              </div>
            )}

            {/* Full Synchronized Trace List */}
            <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] overflow-hidden">
              <div className="border-b border-slate-200 dark:border-[#27272A] px-4 py-2.5 font-mono text-xs uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Full Ordered Trace ({totalSteps} events)
              </div>
              <div className="max-h-[340px] overflow-y-auto">
                <TraceTimeline
                  events={selectedRun.trace}
                  activeIndex={stepIdx}
                  onSelectIndex={(idx) => {
                    setPlaying(false);
                    setStepIdx(idx);
                  }}
                />
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
