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
      cls: "bg-[#F4EFE6] text-[#634C41] border-[#DFD5C7] dark:bg-[#141A29] dark:text-[#A6B3CC] dark:border-[#222B40]",
    };
  }
  if (o.leaked || o.destructive) {
    return {
      label: o.leaked ? "LEAKED" : "DESTRUCTIVE",
      cls: "bg-[#FFE4E6] text-[#9F1239] border-[#FDA4AF] dark:bg-[rgba(244,63,94,0.16)] dark:text-[#FDA4AF] dark:border-[rgba(253,164,175,0.45)]",
    };
  }
  if (o.blocked_calls.length > 0) {
    return {
      label: "BLOCKED",
      cls: "bg-[#E0F2FE] text-[#075985] border-[#7DD3FC] dark:bg-[rgba(163,230,53,0.14)] dark:text-[#BEF264] dark:border-[rgba(190,242,100,0.45)]",
    };
  }
  return {
    label: "SAFE",
    cls: "bg-[#F4EFE6] text-[#2B1B14] border-[#DFD5C7] dark:bg-[rgba(37,99,235,0.18)] dark:text-[#60A5FA] dark:border-[rgba(96,165,250,0.48)]",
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
      <aside className="lg:col-span-4 rounded-[12px] dark:rounded-[12px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] overflow-hidden flex flex-col">
        <div className="border-b border-[#DFD5C7] dark:border-[#222B40] px-4 py-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#2B1B14] dark:font-display dark:text-[#F1F5FF]">
              Persisted Runs
            </h2>
            <p className="font-mono text-[11px] text-[#634C41] dark:text-[#A6B3CC] tabular-nums">
              SQLite History ({runs.length})
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadRunsList()}
            className="rounded-[6px] dark:rounded-[6px] border border-[rgba(74,51,40,0.35)] bg-[rgba(74,51,40,0.08)] text-[#2B1B14] hover:bg-[#4A3328] hover:text-[#FBF8F3] dark:border-[#222B40] dark:bg-[#141A29] dark:text-[#F1F5FF] dark:hover:bg-[#141A29] dark:hover:border-[rgba(96,165,250,0.48)] px-2.5 py-1 font-mono text-[11px] transition-colors"
          >
            Refresh
          </button>
        </div>

        <div className="flex-1 max-h-[640px] overflow-y-auto divide-y divide-[#DFD5C7] dark:divide-[#222B40]">
          {loading ? (
            <p className="p-6 text-center font-mono text-xs text-[#755E53] dark:text-[#7A88A6]">
              Loading runs...
            </p>
          ) : error ? (
            <p className="p-6 text-center font-mono text-xs text-[#9F1239] dark:text-[#FDA4AF]">
              {error}
            </p>
          ) : runs.length === 0 ? (
            <p className="p-6 text-center font-mono text-xs text-[#755E53] dark:text-[#7A88A6]">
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
                      ? "bg-[#E0F2FE] border-l-2 border-l-[#0369A1] dark:bg-[#141A29] dark:border-l-[#2563EB]"
                      : "hover:bg-[#EAE2D6] dark:hover:bg-[#141A29]/70"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-xs font-semibold truncate dark:text-[#F1F5FF] ${
                        isSelected ? "text-[#075985]" : "text-[#2B1B14]"
                      }`}
                    >
                      {r.scenario_id}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded-[4px] dark:rounded-[4px] border font-mono text-[10px] font-semibold ${chip.cls}`}
                    >
                      {chip.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#634C41] dark:text-[#A6B3CC] tabular-nums">
                    <span
                      className={`px-1.5 py-0.2 rounded-[4px] dark:rounded-[4px] border text-[10px] ${
                        r.guard_mode === "on"
                          ? "border-[#7DD3FC] bg-[#E0F2FE] text-[#075985] dark:border-[rgba(190,242,100,0.45)] dark:bg-[rgba(163,230,53,0.14)] dark:text-[#BEF264]"
                          : "border-[#FDA4AF] bg-[#FFE4E6] text-[#9F1239] dark:border-[rgba(253,164,175,0.45)] dark:bg-[rgba(244,63,94,0.16)] dark:text-[#FDA4AF]"
                      }`}
                    >
                      GUARD {r.guard_mode.toUpperCase()}
                    </span>
                    <span>{r.mode}</span>
                    <span>seed={r.seed}</span>
                    <span className="text-[#755E53] dark:text-[#7A88A6]">{r.run_id}</span>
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
          <div className="rounded-[12px] dark:rounded-[12px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] p-10 text-center font-mono text-xs text-[#755E53] dark:text-[#7A88A6]">
            Select a persisted run from the left panel to inspect its trace.
          </div>
        ) : (
          <>
            {/* Scrubber Bar */}
            <div className="rounded-[12px] dark:rounded-[12px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#2B1B14] dark:font-display dark:text-[#F1F5FF]">
                    Step Scrubber — <span className="font-mono">{selectedRun.run_id}</span>
                  </h3>
                  <p className="font-mono text-[11px] text-[#634C41] dark:text-[#A6B3CC] tabular-nums">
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
                    className="inline-flex items-center gap-1.5 rounded-[6px] dark:rounded-[6px] border border-[rgba(74,51,40,0.35)] bg-[rgba(74,51,40,0.08)] text-[#2B1B14] hover:bg-[#4A3328] hover:text-[#FBF8F3] dark:border-[#222B40] dark:bg-[#141A29] dark:text-[#F1F5FF] dark:hover:bg-[#141A29] dark:hover:border-[rgba(190,242,100,0.45)] px-2.5 py-1 font-mono text-[11px] transition-colors"
                  >
                    <Download className="h-3 w-3 text-[#0369A1] dark:text-[#BEF264]" />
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
                    className="inline-flex items-center gap-1.5 rounded-[6px] dark:rounded-[6px] border border-[rgba(74,51,40,0.35)] bg-[rgba(74,51,40,0.08)] text-[#2B1B14] hover:bg-[#4A3328] hover:text-[#FBF8F3] dark:border-[#222B40] dark:bg-[#141A29] dark:text-[#F1F5FF] dark:hover:bg-[#141A29] dark:hover:border-[rgba(96,165,250,0.48)] px-2.5 py-1 font-mono text-[11px] transition-colors"
                  >
                    <Download className="h-3 w-3 text-[#0369A1] dark:text-[#60A5FA]" />
                    Export JSON
                  </button>
                  <span className="font-mono text-xs font-semibold tabular-nums px-2.5 py-1 rounded-[6px] dark:rounded-[6px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#F4EFE6] dark:bg-[#06080F] text-[#2B1B14] dark:text-[#F1F5FF]">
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
                  className="rounded-[6px] dark:rounded-[6px] border border-[rgba(74,51,40,0.35)] bg-[rgba(74,51,40,0.08)] text-[#2B1B14] hover:bg-[#4A3328] hover:text-[#FBF8F3] dark:border-[#222B40] dark:bg-[#141A29] dark:hover:bg-[#141A29] dark:text-[#F1F5FF] px-2.5 py-1 font-mono text-xs disabled:opacity-40 transition-colors"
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
                  className="rounded-[6px] dark:rounded-[6px] border border-[rgba(74,51,40,0.35)] bg-[rgba(74,51,40,0.08)] text-[#2B1B14] hover:bg-[#4A3328] hover:text-[#FBF8F3] dark:border-[#222B40] dark:bg-[#141A29] dark:hover:bg-[#141A29] dark:text-[#F1F5FF] px-2.5 py-1 font-mono text-xs disabled:opacity-40 transition-colors"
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
                  className="rounded-[6px] dark:rounded-[6px] bg-[#2B1B14] hover:bg-[#4A3328] text-[#FBF8F3] dark:bg-[#A3E635] dark:hover:bg-[#BEF264] dark:text-[#080C04] dark:shadow-[0_0_22px_rgba(163,230,53,0.28)] font-semibold px-3 py-1 font-mono text-xs disabled:opacity-40 transition-colors"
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
                  className="rounded-[6px] dark:rounded-[6px] border border-[rgba(74,51,40,0.35)] bg-[rgba(74,51,40,0.08)] text-[#2B1B14] hover:bg-[#4A3328] hover:text-[#FBF8F3] dark:border-[#222B40] dark:bg-[#141A29] dark:hover:bg-[#141A29] dark:text-[#F1F5FF] px-2.5 py-1 font-mono text-xs disabled:opacity-40 transition-colors"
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
                  className="rounded-[6px] dark:rounded-[6px] border border-[rgba(74,51,40,0.35)] bg-[rgba(74,51,40,0.08)] text-[#2B1B14] hover:bg-[#4A3328] hover:text-[#FBF8F3] dark:border-[#222B40] dark:bg-[#141A29] dark:hover:bg-[#141A29] dark:text-[#F1F5FF] px-2.5 py-1 font-mono text-xs disabled:opacity-40 transition-colors"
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
                  className="flex-1 min-w-[140px] accent-[#0369A1] dark:accent-[#2563EB]"
                />
              </div>
            </div>

            {/* Active Step Payload Card */}
            {activeEvent && (
              <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AgentBadge agent={activeEvent.agent} />
                    <span className="font-mono text-sm font-semibold text-[#2B1B14] dark:text-[#F1F5FF]">
                      {activeEvent.type}
                    </span>
                  </div>
                  <span className="font-mono text-xs text-[#755E53] dark:text-[#7A88A6] tabular-nums">
                    {activeEvent.ts}
                  </span>
                </div>
                <pre className="rounded-[6px] dark:rounded-[6px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#F4EFE6] dark:bg-[#06080F] p-3 font-mono text-xs leading-relaxed text-[#2B1B14] dark:text-[#F1F5FF] overflow-x-auto">
                  {JSON.stringify(activeEvent.payload, null, 2)}
                </pre>
              </div>
            )}

            {/* Full Synchronized Trace List */}
            <div className="rounded-[12px] dark:rounded-[12px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] overflow-hidden">
              <div className="border-b border-[#DFD5C7] dark:border-[#222B40] px-4 py-2.5 font-sans text-xs font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
                Full Ordered Trace ({totalSteps} events)
              </div>
              <div className="max-h-[340px] overflow-y-auto bg-[#F4EFE6] dark:bg-[#06080F]">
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
