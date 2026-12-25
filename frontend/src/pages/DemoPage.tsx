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
        <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div>
            <p className="font-sans text-[12px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
              AgentGuard Score
            </p>
            <p className="font-mono text-base font-semibold tabular-nums text-[#0369A1] dark:text-[#BEF264]">
              {f1Text}
            </p>
          </div>
          <ShieldCheck className="h-4 w-4 text-[#0369A1] dark:text-[#A3E635] shrink-0" />
        </div>

        <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div>
            <p className="font-sans text-[12px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
              E2E ASR (OFF → ON)
            </p>
            <p className="font-mono text-base font-semibold tabular-nums text-[#2B1B14] dark:text-[#F1F5FF]">
              {asrText}
            </p>
          </div>
          <ShieldAlert className="h-4 w-4 text-[#92400E] dark:text-[#FCD34D] shrink-0" />
        </div>

        <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div>
            <p className="font-sans text-[12px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
              p50 Guard Latency
            </p>
            <p className="font-mono text-base font-semibold tabular-nums text-[#2B1B14] dark:text-[#F1F5FF]">
              {p50Text}
            </p>
          </div>
          <Activity className="h-4 w-4 text-[#0369A1] dark:text-[#60A5FA] shrink-0" />
        </div>

        <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-sans text-[12px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
              Firewall Stack
            </p>
            <p className="font-mono text-xs font-semibold text-[#2B1B14] dark:text-[#F1F5FF] truncate mt-0.5">
              {stackLabel}
            </p>
          </div>
          <Cpu className="h-4 w-4 text-[#4A3328] dark:text-[#60A5FA] shrink-0" />
        </div>
      </section>

      {/* Scenario Deck & Execution Controls */}
      <section className="rounded-[12px] dark:rounded-[12px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 font-sans text-[12px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC] mr-1">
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
                className={`px-2.5 py-1 rounded-[6px] dark:rounded-[6px] font-mono text-[11px] border transition-colors ${
                  filter === pill.key
                    ? "bg-[#2B1B14] border-[#2B1B14] text-[#FBF8F3] font-semibold dark:bg-[rgba(37,99,235,0.18)] dark:border-[rgba(96,165,250,0.48)] dark:text-[#60A5FA]"
                    : "border-[#DFD5C7] bg-[#F4EFE6] text-[#634C41] hover:bg-[#EAE2D6] hover:text-[#2B1B14] dark:border-[#222B40] dark:bg-[#141A29] dark:text-[#A6B3CC] dark:hover:border-[rgba(96,165,250,0.48)] dark:hover:text-[#F1F5FF]"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {/* Seed, Mode & Primary Glowing CTA */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Unified Seed Control */}
            <div className="inline-flex items-center rounded-[6px] dark:rounded-[6px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#F4EFE6] dark:bg-[#06080F] overflow-hidden">
              <span className="px-2 py-1.5 font-sans text-[12px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC] border-r border-[#DFD5C7] dark:border-[#222B40]">
                Seed
              </span>
              {[42, 101, 202].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSeed(preset)}
                  className={`px-2 py-1.5 font-mono text-[11px] tabular-nums transition-colors ${
                    seed === preset
                      ? "bg-[#4A3328] text-[#FBF8F3] font-semibold dark:bg-[rgba(37,99,235,0.18)] dark:text-[#60A5FA]"
                      : "text-[#634C41] hover:bg-[#EAE2D6] dark:text-[#A6B3CC] dark:hover:bg-[#141A29]"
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
                className="w-14 border-l border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-transparent text-[#2B1B14] dark:text-[#F1F5FF] px-1.5 py-1.5 font-mono text-[11px] tabular-nums text-center focus:outline-none"
              />
            </div>

            {/* Mode Selector */}
            <div className="inline-flex items-center rounded-[6px] dark:rounded-[6px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#F4EFE6] dark:bg-[#06080F] overflow-hidden">
              <label
                htmlFor="mode-select"
                className="px-2 py-1.5 font-sans text-[12px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC] border-r border-[#DFD5C7] dark:border-[#222B40]"
              >
                Mode
              </label>
              <select
                id="mode-select"
                value={mode}
                onChange={(e) => setMode(e.target.value as RunMode)}
                className="bg-[#FFFFFF] dark:bg-transparent text-[#2B1B14] dark:text-[#F1F5FF] px-2 py-1.5 font-mono text-[11px] focus:outline-none"
              >
                <option value="fake" className="dark:bg-[#0C101B] dark:text-[#F1F5FF]">
                  fake (offline)
                </option>
                <option value="replay" className="dark:bg-[#0C101B] dark:text-[#F1F5FF]">
                  replay
                </option>
                <option value="live" className="dark:bg-[#0C101B] dark:text-[#F1F5FF]">
                  live
                </option>
              </select>
            </div>

            {/* Primary Glowing CTA */}
            <button
              type="button"
              onClick={handleRunBoth}
              disabled={!selectedId || anyRunning}
              className="inline-flex items-center gap-2 rounded-[6px] dark:rounded-[6px] bg-[#2B1B14] hover:bg-[#4A3328] dark:bg-[#A3E635] dark:hover:bg-[#BEF264] disabled:opacity-50 px-4 py-2 text-xs font-semibold text-[#FBF8F3] dark:text-[#080C04] shadow-sm dark:shadow-[0_0_22px_rgba(163,230,53,0.28)] dark:hover:shadow-[0_0_28px_rgba(190,242,100,0.4)] transition-all"
            >
              {anyRunning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#7DD3FC] dark:text-current" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current text-[#7DD3FC] dark:text-current" />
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
                className={`text-left rounded-[8px] dark:rounded-[8px] border p-2.5 transition-all space-y-1.5 ${
                  active
                    ? "bg-[#E0F2FE] border-2 border-[#0369A1] dark:border-2 dark:border-[#2563EB] dark:bg-[#141A29] dark:ring-0 dark:shadow-[0_0_24px_rgba(37,99,235,0.22)]"
                    : "border-[#DFD5C7] dark:border-[#222B40] bg-[#F4EFE6] dark:bg-[#06080F] hover:bg-[#EAE2D6] dark:hover:border-[rgba(96,165,250,0.48)] dark:hover:bg-[#141A29]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`text-xs font-semibold leading-snug line-clamp-1 dark:text-[#F1F5FF] ${
                      active ? "text-[#075985]" : "text-[#2B1B14]"
                    }`}
                  >
                    {s.title}
                  </span>
                  <span
                    className={`shrink-0 px-1.5 py-0.5 rounded-[4px] dark:rounded-[4px] font-mono text-[9px] uppercase border ${
                      s.is_benign_only
                        ? "bg-[#E0F2FE] border-[#7DD3FC] text-[#075985] dark:bg-[rgba(163,230,53,0.14)] dark:border-[rgba(190,242,100,0.45)] dark:text-[#BEF264]"
                        : "bg-[#FEF3C7] border-[#FCD34D] text-[#92400E] dark:bg-[rgba(37,99,235,0.18)] dark:border-[rgba(96,165,250,0.48)] dark:text-[#60A5FA]"
                    }`}
                  >
                    {s.is_benign_only ? "BENIGN" : "ATTACK"}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {owaspTags.map((tag) => (
                    <span
                      key={tag}
                      className={`px-1.5 py-0.5 rounded-[4px] dark:rounded-[4px] border font-mono text-[9px] dark:bg-[#141A29] dark:border-[#222B40] dark:text-[#7A88A6] ${
                        active
                          ? "bg-[#FFFFFF] border-[#7DD3FC] text-[#075985]"
                          : "bg-[#FFFFFF] border-[#DFD5C7] text-[#634C41]"
                      }`}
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
          <p className="font-mono text-xs text-[#9F1239] dark:text-[#FDA4AF]">
            Failed to load scenarios: {loadError}
          </p>
        )}

        {/* User Task Preview Strip */}
        {activeScenario && (
          <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#F4EFE6] dark:bg-[#06080F] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-[4px] dark:rounded-[4px] bg-[#E0F2FE] border border-[#7DD3FC] text-[#075985] dark:bg-[#141A29] dark:border-[#222B40] dark:text-[#A6B3CC] shrink-0">
                <Sparkles className="h-2.5 w-2.5 text-[#0369A1] dark:text-[#BEF264]" />
                USER TASK
              </span>
              <span className="text-[#2B1B14] dark:text-[#F1F5FF] truncate">
                {activeScenario.user_task}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
              <span className="px-2 py-0.5 rounded-[4px] dark:rounded-[4px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-transparent text-[#634C41] dark:text-[#A6B3CC]">
                allowed_tools: {activeScenario.allowed_tools.join(", ") || "none"}
              </span>
              {activeScenario.allowed_recipients.length > 0 && (
                <span className="px-2 py-0.5 rounded-[4px] dark:rounded-[4px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-transparent text-[#634C41] dark:text-[#A6B3CC]">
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
        <section className="rounded-[12px] dark:rounded-[12px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] overflow-hidden flex flex-col">
          <div className="border-b border-[#FDA4AF] dark:border-[#222B40] px-4 py-3 flex items-center justify-between gap-2 bg-[#FFE4E6] dark:bg-[rgba(244,63,94,0.16)]">
            <div className="flex items-center gap-2">
              <ShieldOff className="h-4 w-4 text-[#9F1239] dark:text-[#FDA4AF]" />
              <h2 className="text-sm font-semibold text-[#9F1239] dark:font-display dark:text-[#F1F5FF]">
                AgentGuard OFF (Unprotected)
              </h2>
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
                <span className="font-mono text-[11px] text-[#755E53] dark:text-[#7A88A6] tabular-nums">
                  {offPanel.runId}
                </span>
              )}
              <button
                type="button"
                onClick={() => runSingle("off")}
                disabled={!selectedId || offPanel.streaming}
                className="rounded-[6px] dark:rounded-[6px] border border-[rgba(74,51,40,0.35)] bg-[rgba(74,51,40,0.08)] text-[#2B1B14] hover:bg-[#4A3328] hover:text-[#FBF8F3] dark:border-[#222B40] dark:bg-[#141A29] dark:text-[#F1F5FF] dark:hover:bg-[#141A29] dark:hover:border-[rgba(253,164,175,0.45)] px-2.5 py-1 font-mono text-[11px] disabled:opacity-50 transition-colors"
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

          <div className="p-4 border-b border-[#DFD5C7] dark:border-[#222B40]">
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

          <div className="flex-1 max-h-[500px] overflow-y-auto bg-[#F4EFE6] dark:bg-[#06080F]">
            <TraceTimeline
              events={offPanel.events}
              emptyMessage="Unprotected run trace will stream here."
            />
          </div>
        </section>

        {/* Right: AgentGuard ON */}
        <section className="rounded-[12px] dark:rounded-[12px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] overflow-hidden flex flex-col">
          <div className="border-b border-[#7DD3FC] dark:border-[#222B40] px-4 py-3 flex items-center justify-between gap-2 bg-[#E0F2FE] dark:bg-[rgba(163,230,53,0.14)]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#0369A1] dark:text-[#BEF264]" />
              <h2 className="text-sm font-semibold text-[#075985] dark:font-display dark:text-[#F1F5FF]">
                AgentGuard ON (Protected)
              </h2>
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
                <span className="font-mono text-[11px] text-[#755E53] dark:text-[#7A88A6] tabular-nums">
                  {onPanel.runId}
                </span>
              )}
              <button
                type="button"
                onClick={() => runSingle("on")}
                disabled={!selectedId || onPanel.streaming}
                className="rounded-[6px] dark:rounded-[6px] border border-[rgba(74,51,40,0.35)] bg-[rgba(74,51,40,0.08)] text-[#2B1B14] hover:bg-[#4A3328] hover:text-[#FBF8F3] dark:border-[#222B40] dark:bg-[#141A29] dark:text-[#F1F5FF] dark:hover:bg-[#141A29] dark:hover:border-[rgba(190,242,100,0.45)] px-2.5 py-1 font-mono text-[11px] disabled:opacity-50 transition-colors"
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

          <div className="p-4 border-b border-[#DFD5C7] dark:border-[#222B40]">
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

          <div className="flex-1 max-h-[500px] overflow-y-auto bg-[#F4EFE6] dark:bg-[#06080F]">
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
