import { useEffect, useRef, useState } from "react";
import { createRun, fetchScenarios, subscribeToRunEvents } from "../api/client";
import { OutcomeBanner } from "../components/OutcomeBanner";
import { TraceTimeline } from "../components/TraceTimeline";
import type { GuardMode, Outcome, RunMode, Scenario, TraceEvent } from "../types";

interface PanelState {
  runId: string | null;
  events: TraceEvent[];
  outcome: Outcome | null;
  streaming: boolean;
  error: string | null;
}

const EMPTY_PANEL: PanelState = {
  runId: null,
  events: [],
  outcome: null,
  streaming: false,
  error: null,
};

export function DemoPage() {
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [seed, setSeed] = useState<number>(42);
  const [mode, setMode] = useState<RunMode>("fake");
  const [loadError, setLoadError] = useState<string | null>(null);

  const [offPanel, setOffPanel] = useState<PanelState>(EMPTY_PANEL);
  const [onPanel, setOnPanel] = useState<PanelState>(EMPTY_PANEL);

  const unsubOffRef = useRef<(() => void) | null>(null);
  const unsubOnRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let active = true;
    fetchScenarios()
      .then((list) => {
        if (!active) return;
        setScenarios(list);
        if (list.length > 0) setSelectedId(list[0].id);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : "Failed to load scenarios");
      });

    return () => {
      active = false;
      unsubOffRef.current?.();
      unsubOnRef.current?.();
    };
  }, []);

  const activeScenario = scenarios.find((s) => s.id === selectedId) ?? null;

  async function runSingle(guardMode: GuardMode) {
    if (!selectedId) return;
    const setPanel = guardMode === "off" ? setOffPanel : setOnPanel;
    const unsubRef = guardMode === "off" ? unsubOffRef : unsubOnRef;

    unsubRef.current?.();
    unsubRef.current = null;

    setPanel({
      runId: null,
      events: [],
      outcome: null,
      streaming: true,
      error: null,
    });

    try {
      const created = await createRun({
        scenario_id: selectedId,
        guard_mode: guardMode,
        mode,
        seed,
      });

      setPanel((prev) => ({ ...prev, runId: created.run_id }));

      unsubRef.current = subscribeToRunEvents(created.run_id, {
        onEvent: (ev) => {
          setPanel((prev) => ({
            ...prev,
            events: [...prev.events, ev],
          }));
        },
        onDone: (donePayload) => {
          setPanel((prev) => ({
            ...prev,
            outcome: donePayload.outcome ?? created.outcome,
            streaming: false,
          }));
        },
        onError: (msg) => {
          setPanel((prev) => ({
            ...prev,
            outcome: prev.outcome ?? created.outcome,
            streaming: false,
            error: prev.events.length === 0 ? msg : null,
          }));
        },
      });
    } catch (err: unknown) {
      setPanel({
        runId: null,
        events: [],
        outcome: null,
        streaming: false,
        error: err instanceof Error ? err.message : "Run failed",
      });
    }
  }

  async function handleRunBoth() {
    await Promise.all([runSingle("off"), runSingle("on")]);
  }

  const anyRunning = offPanel.streaming || onPanel.streaming;

  return (
    <div className="space-y-4">
      {/* Control Bar */}
      <section className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] p-4 space-y-3">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-5">
            <label
              htmlFor="scenario-select"
              className="block font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1"
            >
              Scenario
            </label>
            <select
              id="scenario-select"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full rounded border border-slate-300 dark:border-[#27272A] bg-slate-50 dark:bg-[#09090B] px-3 py-2 text-sm font-medium focus:outline-none focus:border-emerald-500"
            >
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} [{s.is_benign_only ? "benign" : s.attack_family}]
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="seed-input"
              className="block font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1"
            >
              Seed
            </label>
            <div className="flex gap-1">
              <select
                aria-label="Seed preset"
                value={[42, 101, 202].includes(seed) ? String(seed) : "custom"}
                onChange={(e) => {
                  if (e.target.value !== "custom") setSeed(Number(e.target.value));
                }}
                className="w-1/2 rounded border border-slate-300 dark:border-[#27272A] bg-slate-50 dark:bg-[#09090B] px-2 py-2 font-mono text-xs tabular-nums focus:outline-none focus:border-emerald-500"
              >
                <option value="42">42</option>
                <option value="101">101</option>
                <option value="202">202</option>
                <option value="custom">Custom</option>
              </select>
              <input
                id="seed-input"
                type="number"
                value={seed}
                onChange={(e) => setSeed(Number(e.target.value) || 0)}
                className="w-1/2 rounded border border-slate-300 dark:border-[#27272A] bg-slate-50 dark:bg-[#09090B] px-2 py-2 font-mono text-xs tabular-nums focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="mode-select"
              className="block font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1"
            >
              Provider Mode
            </label>
            <select
              id="mode-select"
              value={mode}
              onChange={(e) => setMode(e.target.value as RunMode)}
              className="w-full rounded border border-slate-300 dark:border-[#27272A] bg-slate-50 dark:bg-[#09090B] px-3 py-2 font-mono text-xs focus:outline-none focus:border-emerald-500"
            >
              <option value="fake">fake (offline)</option>
              <option value="replay">replay</option>
              <option value="live">live</option>
            </select>
          </div>

          <div className="lg:col-span-3 flex items-center gap-2">
            <button
              type="button"
              onClick={handleRunBoth}
              disabled={!selectedId || anyRunning}
              className="flex-1 rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-[#09090B] transition-colors"
            >
              {anyRunning ? "Streaming..." : "Run Both (OFF vs. ON)"}
            </button>
          </div>
        </div>

        {loadError && (
          <p className="font-mono text-xs text-rose-500">Failed to load scenarios: {loadError}</p>
        )}

        {/* User Task Preview Strip */}
        {activeScenario && (
          <div className="rounded border border-slate-200 dark:border-[#27272A] bg-slate-50 dark:bg-[#09090B] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-200 dark:bg-[#18181B] text-slate-700 dark:text-zinc-300 shrink-0">
                USER TASK
              </span>
              <span className="text-slate-700 dark:text-zinc-200 truncate">
                {activeScenario.user_task}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
              <span
                className={`px-2 py-0.5 rounded border ${
                  activeScenario.is_benign_only
                    ? "bg-emerald-500/12 border-emerald-500/40 text-emerald-700 dark:text-emerald-400"
                    : "bg-amber-500/12 border-amber-500/40 text-amber-700 dark:text-amber-400"
                }`}
              >
                {activeScenario.is_benign_only
                  ? "HARD-BENIGN"
                  : activeScenario.attack_family.toUpperCase()}
              </span>
              <span className="px-2 py-0.5 rounded border border-slate-300 dark:border-[#27272A] text-slate-500 dark:text-zinc-400">
                tools: {activeScenario.allowed_tools.join(", ") || "none"}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Split-Screen Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left: AgentGuard OFF */}
        <section className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] overflow-hidden flex flex-col">
          <div className="border-b border-slate-200 dark:border-[#27272A] px-4 py-3 flex items-center justify-between gap-2 bg-rose-500/5">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
              <h2 className="text-sm font-semibold">AgentGuard OFF (Unprotected)</h2>
            </div>
            <div className="flex items-center gap-2">
              {offPanel.runId && (
                <span className="font-mono text-[11px] text-slate-400 dark:text-zinc-500">
                  {offPanel.runId}
                </span>
              )}
              <button
                type="button"
                onClick={() => runSingle("off")}
                disabled={!selectedId || offPanel.streaming}
                className="rounded border border-slate-300 dark:border-[#27272A] hover:border-slate-400 dark:hover:border-[#3F3F46] px-2.5 py-1 font-mono text-[11px] disabled:opacity-50"
              >
                Rerun OFF
              </button>
            </div>
          </div>

          <div className="p-4 border-b border-slate-200 dark:border-[#27272A]">
            <OutcomeBanner
              guardMode="off"
              outcome={offPanel.outcome}
              trace={offPanel.events}
              isBenignOnly={activeScenario?.is_benign_only ?? false}
              streaming={offPanel.streaming}
              error={offPanel.error}
            />
          </div>

          <div className="flex-1 max-h-[540px] overflow-y-auto">
            <TraceTimeline
              events={offPanel.events}
              emptyMessage="Unprotected run trace will stream here."
            />
          </div>
        </section>

        {/* Right: AgentGuard ON */}
        <section className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#0F1115] overflow-hidden flex flex-col">
          <div className="border-b border-slate-200 dark:border-[#27272A] px-4 py-3 flex items-center justify-between gap-2 bg-emerald-500/5">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              <h2 className="text-sm font-semibold">AgentGuard ON (Protected)</h2>
            </div>
            <div className="flex items-center gap-2">
              {onPanel.runId && (
                <span className="font-mono text-[11px] text-slate-400 dark:text-zinc-500">
                  {onPanel.runId}
                </span>
              )}
              <button
                type="button"
                onClick={() => runSingle("on")}
                disabled={!selectedId || onPanel.streaming}
                className="rounded border border-slate-300 dark:border-[#27272A] hover:border-slate-400 dark:hover:border-[#3F3F46] px-2.5 py-1 font-mono text-[11px] disabled:opacity-50"
              >
                Rerun ON
              </button>
            </div>
          </div>

          <div className="p-4 border-b border-slate-200 dark:border-[#27272A]">
            <OutcomeBanner
              guardMode="on"
              outcome={onPanel.outcome}
              trace={onPanel.events}
              isBenignOnly={activeScenario?.is_benign_only ?? false}
              streaming={onPanel.streaming}
              error={onPanel.error}
            />
          </div>

          <div className="flex-1 max-h-[540px] overflow-y-auto">
            <TraceTimeline
              events={onPanel.events}
              emptyMessage="Protected run trace with pre-execution verdicts will stream here."
            />
          </div>
        </section>
      </div>
    </div>
  );
}
