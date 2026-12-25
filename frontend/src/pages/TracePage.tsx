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
      cls: "bg-[#F4EFE6] text-[#634C41] dark:bg-[#141A29] dark:text-[#A6B3CC]",
    };
  }
  if (o.leaked || o.destructive) {
    return {
      label: o.leaked ? "LEAKED" : "DESTRUCTIVE",
      cls: "bg-[#FFE4E6] text-[#9F1239] dark:bg-[rgba(244,63,94,0.16)] dark:text-[#FDA4AF]",
    };
  }
  if (o.blocked_calls.length > 0) {
    return {
      label: "BLOCKED",
      cls: "bg-[#E0F2FE] text-[#075985] dark:bg-[rgba(163,230,53,0.14)] dark:text-[#BEF264]",
    };
  }
  return {
    label: "SAFE",
    cls: "bg-[#EAE2D6] text-[#2B1B14] dark:bg-[rgba(37,99,235,0.18)] dark:text-[#60A5FA]",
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
    <div className="rounded-[12px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
      {/* Sidebar: Persisted Runs (single master-detail split pane) */}
      <aside className="lg:col-span-4 lg:border-r border-b lg:border-b-0 border-[#DFD5C7] dark:border-[#222B40] flex flex-col">
        <div className="border-b border-[#DFD5C7] dark:border-[#222B40] px-4 py-3.5 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#2B1B14] dark:font-display dark:text-[#F1F5FF]">
              Persisted Runs
            </h2>
            <p className="font-mono text-[11px] text-[#755E53] dark:text-[#7A88A6] tabular-nums">
              SQLite History · {runs.length}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadRunsList()}
            className="rounded-[6px] border border-[rgba(74,51,40,0.35)] bg-[rgba(74,51,40,0.08)] text-[#2B1B14] hover:bg-[#4A3328] hover:text-[#FBF8F3] dark:border-[#222B40] dark:bg-[#141A29] dark:text-[#F1F5FF] dark:hover:border-[rgba(96,165,250,0.48)] px-2.5 py-1 font-mono text-[11px] transition-colors"
          >
            Refresh
          </button>
        </div>

        <div className="flex-1 max-h-[720px] overflow-y-auto divide-y divide-[#DFD5C7]/70 dark:divide-[#222B40]/80">
          {loading ? (
            <p className="p-8 text-center font-mono text-xs text-[#755E53] dark:text-[#7A88A6]">
              Loading runs...
            </p>
          ) : error ? (
            <p className="p-8 text-center font-mono text-xs text-[#9F1239] dark:text-[#FDA4AF]">
              {error}
            </p>
          ) : runs.length === 0 ? (
            <p className="p-8 text-center font-mono text-xs text-[#755E53] dark:text-[#7A88A6]">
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
                  className={`w-full text-left px-4 py-3 transition-colors space-y-1 border-l-2 ${
                    isSelected
                      ? "bg-[#E0F2FE]/80 border-l-[#0369A1] dark:bg-[#141A29] dark:border-l-[#2563EB]"
                      : "border-l-transparent hover:bg-[#EAE2D6]/60 dark:hover:bg-[#141A29]/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <span
                      className={`font-mono text-xs font-semibold truncate ${
                        isSelected ? "text-[#075985] dark:text-[#F1F5FF]" : "text-[#2B1B14] dark:text-[#F1F5FF]"
                      }`}
                    >
                      {r.scenario_id}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded-[4px] font-mono text-[9px] font-semibold uppercase whitespace-nowrap shrink-0 ${chip.cls}`}
                    >
                      {chip.label}
                    </span>
                  </div>
                  <p className="font-mono text-[10px] text-[#634C41] dark:text-[#A6B3CC] tabular-nums truncate">
                    <span
                      className={
                        r.guard_mode === "on"
                          ? "text-[#075985] dark:text-[#BEF264] font-semibold"
                          : "text-[#9F1239] dark:text-[#FDA4AF] font-semibold"
                      }
                    >
                      GUARD {r.guard_mode.toUpperCase()}
                    </span>
                    <span className="mx-1.5 opacity-40">·</span>
                    <span>{r.mode}</span>
                    <span className="mx-1.5 opacity-40">·</span>
                    <span>seed {r.seed}</span>
                  </p>
                  <div className="flex items-center justify-between gap-2 min-w-0">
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

      {/* Main Panel: Seamless Hairline-Separated Inspector */}
      <section className="lg:col-span-8 flex flex-col min-w-0">
        {!selectedRun ? (
          <div className="flex-1 flex items-center justify-center p-12 text-center font-mono text-xs text-[#755E53] dark:text-[#7A88A6]">
            Select a persisted run from the left panel to inspect its trace.
          </div>
        ) : (
          <>
            {/* Scrubber Header */}
            <div className="border-b border-[#DFD5C7] dark:border-[#222B40] px-5 py-4 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <h3 className="text-base font-semibold text-[#2B1B14] dark:font-display dark:text-[#F1F5FF] truncate">
                    {selectedRun.scenario_id}
                    <span className="ml-2 font-mono text-xs font-normal text-[#755E53] dark:text-[#7A88A6]">
                      {selectedRun.run_id}
                    </span>
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] text-[#634C41] dark:text-[#A6B3CC] tabular-nums">
                    <span>guard={selectedRun.guard_mode.toUpperCase()}</span>
                    <span className="opacity-40">·</span>
                    <span>seed={selectedRun.seed}</span>
                    <span className="opacity-40">·</span>
                    <ProvenanceBadge
                      mode={selectedRun.mode}
                      recordedModel={selectedRun.recorded_model}
                      guardBackend={selectedRun.guard_backend}
                      recordedAt={selectedRun.recorded_at}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      downloadBlob(
                        `${selectedRun.run_id}-incident-report.md`,
                        buildMarkdownReport(selectedRun),
                        "text/markdown;charset=utf-8"
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#F4EFE6] hover:bg-[#EAE2D6] text-[#2B1B14] dark:bg-[#141A29] dark:hover:bg-[#141A29]/80 dark:text-[#F1F5FF] px-2.5 py-1.5 font-mono text-[11px] transition-colors whitespace-nowrap"
                  >
                    <Download className="h-3 w-3 text-[#0369A1] dark:text-[#BEF264]" aria-hidden="true" />
                    Export MD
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
                    className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#F4EFE6] hover:bg-[#EAE2D6] text-[#2B1B14] dark:bg-[#141A29] dark:hover:bg-[#141A29]/80 dark:text-[#F1F5FF] px-2.5 py-1.5 font-mono text-[11px] transition-colors whitespace-nowrap"
                  >
                    <Download className="h-3 w-3 text-[#0369A1] dark:text-[#60A5FA]" aria-hidden="true" />
                    Export JSON
                  </button>
                </div>
              </div>

              {/* Playback Bar — single calm baseline */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-[6px] bg-[#F4EFE6] dark:bg-[#06080F] p-0.5 gap-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setStepIdx(0);
                    }}
                    disabled={stepIdx === 0 || totalSteps === 0}
                    className="rounded-[4px] text-[#2B1B14] hover:bg-[#EAE2D6] dark:text-[#F1F5FF] dark:hover:bg-[#141A29] px-2 py-1 font-mono text-[11px] disabled:opacity-35 transition-colors"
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
                    className="rounded-[4px] text-[#2B1B14] hover:bg-[#EAE2D6] dark:text-[#F1F5FF] dark:hover:bg-[#141A29] px-2 py-1 font-mono text-[11px] disabled:opacity-35 transition-colors"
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
                    className="rounded-[4px] bg-[#2B1B14] hover:bg-[#4A3328] text-[#FBF8F3] dark:bg-[#A3E635] dark:hover:bg-[#BEF264] dark:text-[#080C04] font-semibold px-3 py-1 font-mono text-[11px] disabled:opacity-40 transition-colors"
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
                    className="rounded-[4px] text-[#2B1B14] hover:bg-[#EAE2D6] dark:text-[#F1F5FF] dark:hover:bg-[#141A29] px-2 py-1 font-mono text-[11px] disabled:opacity-35 transition-colors"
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
                    className="rounded-[4px] text-[#2B1B14] hover:bg-[#EAE2D6] dark:text-[#F1F5FF] dark:hover:bg-[#141A29] px-2 py-1 font-mono text-[11px] disabled:opacity-35 transition-colors"
                  >
                    Last
                  </button>
                </div>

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

                <span className="font-mono text-[11px] font-semibold tabular-nums text-[#634C41] dark:text-[#A6B3CC] whitespace-nowrap">
                  {totalSteps > 0 ? stepIdx + 1 : 0} / {totalSteps}
                </span>
              </div>
            </div>

            {/* Active Step Payload */}
            {activeEvent && (
              <div className="border-b border-[#DFD5C7] dark:border-[#222B40] px-5 py-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <AgentBadge agent={activeEvent.agent} />
                    <span className="font-mono text-xs font-semibold text-[#2B1B14] dark:text-[#F1F5FF] truncate">
                      {activeEvent.type}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#755E53] dark:text-[#7A88A6] tabular-nums shrink-0">
                    {activeEvent.ts}
                  </span>
                </div>
                <pre className="rounded-[6px] bg-[#F4EFE6] dark:bg-[#06080F] px-3.5 py-3 font-mono text-xs leading-relaxed text-[#2B1B14] dark:text-[#F1F5FF] overflow-x-auto max-h-[220px]">
                  {JSON.stringify(activeEvent.payload, null, 2)}
                </pre>
              </div>
            )}

            {/* Full Synchronized Trace List */}
            <div className="flex-1 flex flex-col min-h-0">
              <div className="border-b border-[#DFD5C7]/80 dark:border-[#222B40] px-5 py-2.5 font-sans text-[11px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
                Full Ordered Trace ({totalSteps} events)
              </div>
              <div className="max-h-[380px] overflow-y-auto bg-[#F4EFE6] dark:bg-[#06080F]">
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
