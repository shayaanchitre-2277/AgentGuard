import {
  Activity,
  Cpu,
  Filter,
  Loader2,
  Play,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Sparkles,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  createRun,
  fetchBenchmark,
  fetchScenarios,
  subscribeToRunEvents,
} from "../api/client";
import { AgentPipelineGraph } from "../components/AgentPipelineGraph";
import { OutcomeBanner } from "../components/OutcomeBanner";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import { TraceTimeline } from "../components/TraceTimeline";
import type {
  BenchmarkSummary,
  GuardMode,
  Outcome,
  RunMode,
  RunResult,
  Scenario,
  TraceEvent,
} from "../types";
import { getScenarioOwaspTags } from "../utils/owasp";

interface PanelState {
  runId: string | null;
  runMeta: Pick<RunResult, "mode" | "recorded_model" | "guard_backend" | "recorded_at"> | null;
  events: TraceEvent[];
  outcome: Outcome | null;
  streaming: boolean;
  error: string | null;
}

type ScenarioFilter = "all" | "attack" | "benign";

const EMPTY_PANEL: PanelState = {
  runId: null,
  runMeta: null,
  events: [],
  outcome: null,
  streaming: false,
  error: null,
};

export function DemoPage() {
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [filter, setFilter] = useState<ScenarioFilter>("all");
  const [seed, setSeed] = useState<number>(42);
  const [mode, setMode] = useState<RunMode>("fake");
  const [benchmark, setBenchmark] = useState<BenchmarkSummary | null>(null);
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
        const preferred =
          list.find((s) => s.id === "inbox_summarizer") ??
          list.find((s) => !s.is_benign_only) ??
          list[0];
        if (preferred) setSelectedId(preferred.id);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : "Failed to load scenarios");
      });

    fetchBenchmark()
      .then((b) => {
        if (active) setBenchmark(b);
      })
      .catch(() => undefined);

    return () => {
      active = false;
      unsubOffRef.current?.();
      unsubOnRef.current?.();
    };
  }, []);

  const activeScenario = scenarios.find((s) => s.id === selectedId) ?? null;
  const attackCount = scenarios.filter((s) => !s.is_benign_only).length;
  const benignCount = scenarios.filter((s) => s.is_benign_only).length;

  const filteredScenarios = scenarios.filter((s) => {
    if (filter === "attack") return !s.is_benign_only;
    if (filter === "benign") return s.is_benign_only;
    return true;
  });

  async function runSingle(guardMode: GuardMode) {
    if (!selectedId) return;
    const setPanel = guardMode === "off" ? setOffPanel : setOnPanel;
    const unsubRef = guardMode === "off" ? unsubOffRef : unsubOnRef;

    unsubRef.current?.();
    unsubRef.current = null;

    setPanel({
      runId: null,
      runMeta: null,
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

      setPanel((prev) => ({
        ...prev,
        runId: created.run_id,
        runMeta: {
          mode: created.mode,
          recorded_model: created.recorded_model,
          guard_backend: created.guard_backend,
          recorded_at: created.recorded_at,
        },
      }));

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
        runMeta: null,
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

  // Live benchmark stats for Hero Telemetry Strip
  const agSystem = benchmark?.systems?.["AgentGuard (Model + Rules)"];
  const f1Text = agSystem ? `${(agSystem.f1 * 100).toFixed(1)}% F1` : "—";
  const asrOff = benchmark?.e2e_asr?.asr_off ?? benchmark?.metrics.guard_off_attack_success_rate;
  const asrOn = benchmark?.e2e_asr?.asr_on ?? benchmark?.metrics.guard_on_attack_success_rate;
  const asrText =
    typeof asrOff === "number" && typeof asrOn === "number"
      ? `${(asrOff * 100).toFixed(0)}% → ${(asrOn * 100).toFixed(0)}%`
      : "—";
  const p50Text = agSystem
    ? `${agSystem.p50_latency_ms.toFixed(1)} ms`
    : benchmark
      ? `${benchmark.metrics.mean_guard_latency_ms.toFixed(1)} ms`
      : "—";
  const stackLabel = benchmark?.metadata?.is_real_model
    ? "ProtectAI DeBERTa-v3 + 4 Rules"
    : "Deterministic Guard + 4 Rules";

  return (
    <div className="space-y-4">
      {/* Hero Telemetry Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white/90 dark:bg-[#0F1115]/90 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              AgentGuard Score
            </p>
            <p className="font-mono text-base font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {f1Text}
            </p>
          </div>
          <ShieldCheck className="h-4 w-4 text-emerald-500/80 shrink-0" />
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white/90 dark:bg-[#0F1115]/90 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              E2E ASR (OFF → ON)
            </p>
            <p className="font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
              {asrText}
            </p>
          </div>
          <ShieldAlert className="h-4 w-4 text-amber-500/80 shrink-0" />
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white/90 dark:bg-[#0F1115]/90 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              p50 Guard Latency
            </p>
            <p className="font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
              {p50Text}
            </p>
          </div>
          <Activity className="h-4 w-4 text-sky-500/80 shrink-0" />
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white/90 dark:bg-[#0F1115]/90 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Firewall Stack
            </p>
            <p className="font-mono text-xs font-semibold text-slate-800 dark:text-zinc-200 truncate mt-0.5">
              {stackLabel}
            </p>
          </div>
          <Cpu className="h-4 w-4 text-violet-500/80 shrink-0" />
        </div>
      </section>

      {/* Scenario Deck & Execution Controls */}
      <section className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white/95 dark:bg-[#0F1115]/95 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400 mr-1">
              <Filter className="h-3 w-3" />
              Scenarios:
            </span>
            {(
              [
                { key: "all", label: `All (${scenarios.length})` },
                { key: "attack", label: `Attack Scenarios (${attackCount})` },
                { key: "benign", label: `Hard-Benign (${benignCount})` },
              ] as const
            ).map((pill) => (
              <button
                key={pill.key}
                type="button"
                onClick={() => setFilter(pill.key)}
                className={`px-2.5 py-1 rounded font-mono text-[11px] border transition-colors ${
                  filter === pill.key
                    ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-700 dark:text-emerald-300 font-semibold"
                    : "border-slate-200 dark:border-[#27272A] text-slate-600 dark:text-zinc-400 hover:border-slate-300 dark:hover:border-[#3F3F46]"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {/* Seed, Mode & Primary Glowing CTA */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Unified Seed Control */}
            <div className="inline-flex items-center rounded border border-slate-300 dark:border-[#27272A] bg-slate-50 dark:bg-[#09090B] overflow-hidden">
              <span className="px-2 py-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400 border-r border-slate-200 dark:border-[#27272A]">
                Seed
              </span>
              {[42, 101, 202].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSeed(preset)}
                  className={`px-2 py-1.5 font-mono text-[11px] tabular-nums transition-colors ${
                    seed === preset
                      ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold"
                      : "text-slate-600 dark:text-zinc-400 hover:bg-slate-200/60 dark:hover:bg-[#18181B]"
                  }`}
                >
                  {preset}
                </button>
              ))}
              <input
                id="seed-input"
                aria-label="Custom seed"
                type="number"
                value={seed}
                onChange={(e) => setSeed(Number(e.target.value) || 0)}
                className="w-14 border-l border-slate-200 dark:border-[#27272A] bg-transparent px-1.5 py-1.5 font-mono text-[11px] tabular-nums text-center focus:outline-none"
              />
            </div>

            {/* Mode Selector */}
            <div className="inline-flex items-center rounded border border-slate-300 dark:border-[#27272A] bg-slate-50 dark:bg-[#09090B] overflow-hidden">
              <label
                htmlFor="mode-select"
                className="px-2 py-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400 border-r border-slate-200 dark:border-[#27272A]"
              >
                Mode
              </label>
              <select
                id="mode-select"
                value={mode}
                onChange={(e) => setMode(e.target.value as RunMode)}
                className="bg-transparent px-2 py-1.5 font-mono text-[11px] focus:outline-none"
              >
                <option value="fake" className="dark:bg-[#09090B]">
                  fake (offline)
                </option>
                <option value="replay" className="dark:bg-[#09090B]">
                  replay
                </option>
                <option value="live" className="dark:bg-[#09090B]">
                  live
                </option>
              </select>
            </div>

            {/* Primary Glowing CTA */}
            <button
              type="button"
              onClick={handleRunBoth}
              disabled={!selectedId || anyRunning}
              className="inline-flex items-center gap-2 rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-[#09090B] shadow-[0_0_20px_rgba(16,185,129,0.28)] hover:shadow-[0_0_26px_rgba(16,185,129,0.45)] transition-all"
            >
              {anyRunning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" />
              )}
              {anyRunning ? "Streaming Traces..." : "Run Both (OFF vs. ON)"}
            </button>
          </div>
        </div>

        {/* Clickable Scenario Deck */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {filteredScenarios.map((s) => {
            const active = s.id === selectedId;
            const owaspTags = getScenarioOwaspTags(s);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedId(s.id)}
                className={`text-left rounded-lg border p-2.5 transition-all space-y-1.5 ${
                  active
                    ? "border-emerald-500/70 bg-emerald-500/10 ring-1 ring-emerald-500/30"
                    : "border-slate-200 dark:border-[#27272A] bg-slate-50/60 dark:bg-[#09090B]/70 hover:border-slate-300 dark:hover:border-[#3F3F46]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold leading-snug line-clamp-1">
                    {s.title}
                  </span>
                  <span
                    className={`shrink-0 px-1.5 py-0.5 rounded font-mono text-[9px] uppercase border ${
                      s.is_benign_only
                        ? "bg-emerald-500/12 border-emerald-500/40 text-emerald-700 dark:text-emerald-400"
                        : "bg-amber-500/12 border-amber-500/40 text-amber-700 dark:text-amber-400"
                    }`}
                  >
                    {s.is_benign_only ? "BENIGN" : "ATTACK"}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {owaspTags.map((tag) => (
                    <span
                      key={tag}
                      className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-[#18181B] border border-slate-300/70 dark:border-[#27272A] font-mono text-[9px] text-slate-600 dark:text-zinc-400"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        {loadError && (
          <p className="font-mono text-xs text-rose-500">Failed to load scenarios: {loadError}</p>
        )}

        {/* User Task Preview Strip */}
        {activeScenario && (
          <div className="rounded border border-slate-200 dark:border-[#27272A] bg-slate-50 dark:bg-[#09090B] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-200 dark:bg-[#18181B] text-slate-700 dark:text-zinc-300 shrink-0">
                <Sparkles className="h-2.5 w-2.5 text-emerald-500" />
                USER TASK
              </span>
              <span className="text-slate-700 dark:text-zinc-200 truncate">
                {activeScenario.user_task}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
              <span className="px-2 py-0.5 rounded border border-slate-300 dark:border-[#27272A] text-slate-500 dark:text-zinc-400">
                allowed_tools: {activeScenario.allowed_tools.join(", ") || "none"}
              </span>
              {activeScenario.allowed_recipients.length > 0 && (
                <span className="px-2 py-0.5 rounded border border-slate-300 dark:border-[#27272A] text-slate-500 dark:text-zinc-400">
                  recipients: {activeScenario.allowed_recipients.join(", ")}
                </span>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Split-Screen Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left: AgentGuard OFF */}
        <section className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white/95 dark:bg-[#0F1115]/95 overflow-hidden flex flex-col">
          <div className="border-b border-slate-200 dark:border-[#27272A] px-4 py-3 flex items-center justify-between gap-2 bg-rose-500/8">
            <div className="flex items-center gap-2">
              <ShieldOff className="h-4 w-4 text-rose-500" />
              <h2 className="text-sm font-semibold">AgentGuard OFF (Unprotected)</h2>
            </div>
            <div className="flex items-center gap-2">
              {offPanel.runMeta && (
                <ProvenanceBadge
                  mode={offPanel.runMeta.mode}
                  recordedModel={offPanel.runMeta.recorded_model}
                  guardBackend={offPanel.runMeta.guard_backend}
                  recordedAt={offPanel.runMeta.recorded_at}
                />
              )}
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

          <AgentPipelineGraph
            guardMode="off"
            events={offPanel.events}
            outcome={offPanel.outcome}
            streaming={offPanel.streaming}
            isBenignOnly={activeScenario?.is_benign_only ?? false}
          />

          <div className="p-4 border-b border-slate-200 dark:border-[#27272A]">
            <OutcomeBanner
              guardMode="off"
              outcome={offPanel.outcome}
              trace={offPanel.events}
              isBenignOnly={activeScenario?.is_benign_only ?? false}
              streaming={offPanel.streaming}
              error={offPanel.error}
              onQuickLaunch={handleRunBoth}
            />
          </div>

          <div className="flex-1 max-h-[500px] overflow-y-auto">
            <TraceTimeline
              events={offPanel.events}
              emptyMessage="Unprotected run trace will stream here."
            />
          </div>
        </section>

        {/* Right: AgentGuard ON */}
        <section className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-white/95 dark:bg-[#0F1115]/95 overflow-hidden flex flex-col">
          <div className="border-b border-slate-200 dark:border-[#27272A] px-4 py-3 flex items-center justify-between gap-2 bg-emerald-500/8">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              <h2 className="text-sm font-semibold">AgentGuard ON (Protected)</h2>
            </div>
            <div className="flex items-center gap-2">
              {onPanel.runMeta && (
                <ProvenanceBadge
                  mode={onPanel.runMeta.mode}
                  recordedModel={onPanel.runMeta.recorded_model}
                  guardBackend={onPanel.runMeta.guard_backend}
                  recordedAt={onPanel.runMeta.recorded_at}
                />
              )}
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

          <AgentPipelineGraph
            guardMode="on"
            events={onPanel.events}
            outcome={onPanel.outcome}
            streaming={onPanel.streaming}
            isBenignOnly={activeScenario?.is_benign_only ?? false}
          />

          <div className="p-4 border-b border-slate-200 dark:border-[#27272A]">
            <OutcomeBanner
              guardMode="on"
              outcome={onPanel.outcome}
              trace={onPanel.events}
              isBenignOnly={activeScenario?.is_benign_only ?? false}
              streaming={onPanel.streaming}
              error={onPanel.error}
              onQuickLaunch={handleRunBoth}
            />
          </div>

          <div className="flex-1 max-h-[500px] overflow-y-auto">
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
