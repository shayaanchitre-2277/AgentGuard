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
    ? "ML Classifier + Policy Rules"
    : "Deterministic Guard + Policy Rules";

  return (
    <div className="space-y-6">
      {/* Hero Telemetry Ledger (flat hairline strip — zero nested boxes) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#DFD5C7] dark:border-[#222B40] py-4 gap-y-4 lg:gap-y-0 lg:divide-x divide-[#DFD5C7] dark:divide-[#222B40]">
        <div className="lg:pr-6 flex items-start justify-between gap-3">
          <div>
            <p className="font-sans text-[11px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
              AgentGuard Score
            </p>
            <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[#0369A1] dark:text-[#BEF264] mt-1">
              {f1Text}
            </p>
          </div>
          <ShieldCheck className="h-4 w-4 text-[#0369A1]/80 dark:text-[#A3E635] shrink-0 mt-0.5" aria-hidden="true" />
        </div>

        <div className="lg:px-6 flex items-start justify-between gap-3">
          <div>
            <p className="font-sans text-[11px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
              E2E ASR (OFF → ON)
            </p>
            <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[#2B1B14] dark:text-[#F1F5FF] mt-1">
              {asrText}
            </p>
          </div>
          <ShieldAlert className="h-4 w-4 text-[#92400E]/80 dark:text-[#FCD34D] shrink-0 mt-0.5" aria-hidden="true" />
        </div>

        <div className="lg:px-6 flex items-start justify-between gap-3">
          <div>
            <p className="font-sans text-[11px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
              p50 Guard Latency
            </p>
            <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[#2B1B14] dark:text-[#F1F5FF] mt-1">
              {p50Text}
            </p>
          </div>
          <Activity className="h-4 w-4 text-[#0369A1]/80 dark:text-[#60A5FA] shrink-0 mt-0.5" aria-hidden="true" />
        </div>

        <div className="lg:pl-6 flex items-start justify-between gap-3 min-w-0">
          <div className="min-w-0">
            <p className="font-sans text-[11px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC]">
              Firewall Stack
            </p>
            <p className="font-mono text-sm font-semibold text-[#2B1B14] dark:text-[#F1F5FF] truncate mt-2">
              {stackLabel}
            </p>
          </div>
          <Cpu className="h-4 w-4 text-[#4A3328]/80 dark:text-[#60A5FA] shrink-0 mt-0.5" aria-hidden="true" />
        </div>
      </section>

      {/* Scenario Deck & Execution Controls (open canvas layout) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Interactive Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 font-sans text-[11px] font-semibold tracking-[0.4px] uppercase text-[#634C41] dark:text-[#A6B3CC] mr-1.5">
              <Filter className="h-3 w-3" aria-hidden="true" />
              Scenarios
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
                className={`px-2.5 py-1 rounded-[6px] font-mono text-[11px] transition-colors whitespace-nowrap ${
                  filter === pill.key
                    ? "bg-[#2B1B14] text-[#FBF8F3] font-semibold dark:bg-[rgba(37,99,235,0.18)] dark:text-[#60A5FA]"
                    : "bg-[#F4EFE6] text-[#634C41] hover:bg-[#EAE2D6] hover:text-[#2B1B14] dark:bg-[#141A29] dark:text-[#A6B3CC] dark:hover:text-[#F1F5FF]"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {/* Seed, Mode & Primary CTA — single calm baseline */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Unified Seed Control */}
            <div className="inline-flex items-center rounded-[6px] bg-[#F4EFE6] dark:bg-[#0C101B] p-0.5 gap-0.5">
              <span className="px-2 font-sans text-[10px] font-semibold tracking-[0.4px] uppercase text-[#755E53] dark:text-[#7A88A6]">
                Seed
              </span>
              {[42, 101, 202].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSeed(preset)}
                  className={`px-2 py-1 rounded-[4px] font-mono text-[11px] tabular-nums transition-colors ${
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
                className="w-12 rounded-[4px] bg-[#FFFFFF] dark:bg-[#141A29] text-[#2B1B14] dark:text-[#F1F5FF] px-1 py-1 font-mono text-[11px] tabular-nums text-center focus:outline-none focus:ring-1 focus:ring-[#0369A1] dark:focus:ring-[#2563EB]"
              />
            </div>

            {/* Mode Selector */}
            <div className="inline-flex items-center rounded-[6px] bg-[#F4EFE6] dark:bg-[#0C101B] px-2 py-0.5 gap-1.5">
              <label
                htmlFor="mode-select"
                className="font-sans text-[10px] font-semibold tracking-[0.4px] uppercase text-[#755E53] dark:text-[#7A88A6]"
              >
                Mode
              </label>
              <select
                id="mode-select"
                value={mode}
                onChange={(e) => setMode(e.target.value as RunMode)}
                className="bg-transparent text-[#2B1B14] dark:text-[#F1F5FF] py-1 font-mono text-[11px] focus:outline-none cursor-pointer"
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

            {/* Primary CTA */}
            <button
              type="button"
              onClick={handleRunBoth}
              disabled={!selectedId || anyRunning}
              className="inline-flex items-center gap-2 rounded-[6px] bg-[#2B1B14] hover:bg-[#4A3328] dark:bg-[#A3E635] dark:hover:bg-[#BEF264] disabled:opacity-50 px-4 py-2 text-xs font-semibold text-[#FBF8F3] dark:text-[#080C04] shadow-sm dark:shadow-[0_0_22px_rgba(163,230,53,0.28)] dark:hover:shadow-[0_0_28px_rgba(190,242,100,0.4)] transition-all whitespace-nowrap"
            >
              {anyRunning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#7DD3FC] dark:text-current" aria-hidden="true" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current text-[#7DD3FC] dark:text-current" aria-hidden="true" />
              )}
              {anyRunning ? "Streaming Traces..." : "Run Both (OFF vs. ON)"}
            </button>
          </div>
        </div>

        {/* Flat Surface Scenario Selector (OWASP IDs as quiet inline mono text) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {filteredScenarios.map((s) => {
            const active = s.id === selectedId;
            const owaspTags = getScenarioOwaspTags(s);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedId(s.id)}
                className={`text-left rounded-[8px] px-3.5 py-3 transition-all space-y-1.5 ${
                  active
                    ? "bg-[#E0F2FE] ring-1 ring-inset ring-[#0369A1] dark:bg-[#141A29] dark:ring-2 dark:ring-[#2563EB] dark:shadow-[0_0_24px_rgba(37,99,235,0.22)]"
                    : "bg-[#FFFFFF]/80 dark:bg-[#0C101B] hover:bg-[#EAE2D6]/70 dark:hover:bg-[#141A29]"
                }`}
              >
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <span
                    className={`text-xs font-semibold leading-snug truncate ${
                      active ? "text-[#075985] dark:text-[#F1F5FF]" : "text-[#2B1B14] dark:text-[#F1F5FF]"
                    }`}
                  >
                    {s.title}
                  </span>
                  <span
                    className={`shrink-0 px-1.5 py-0.5 rounded-[4px] font-mono text-[9px] font-semibold uppercase whitespace-nowrap ${
                      s.is_benign_only
                        ? "bg-[#E0F2FE] text-[#075985] dark:bg-[rgba(163,230,53,0.14)] dark:text-[#BEF264]"
                        : "bg-[#FEF3C7] text-[#92400E] dark:bg-[rgba(37,99,235,0.18)] dark:text-[#60A5FA]"
                    }`}
                  >
                    {s.is_benign_only ? "BENIGN" : "ATTACK"}
                  </span>
                </div>
                <p
                  className={`font-mono text-[10px] truncate ${
                    active ? "text-[#075985]/80 dark:text-[#A6B3CC]" : "text-[#755E53] dark:text-[#7A88A6]"
                  }`}
                >
                  {owaspTags.join(" · ")}
                </p>
              </button>
            );
          })}
        </div>

        {loadError && (
          <p className="font-mono text-xs text-[#9F1239] dark:text-[#FDA4AF]">
            Failed to load scenarios: {loadError}
          </p>
        )}

        {/* Quiet Ruled User Task Bar */}
        {activeScenario && (
          <div className="border-y border-[#DFD5C7]/80 dark:border-[#222B40] py-2.5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1.5 text-xs">
            <div className="flex items-baseline gap-2.5 min-w-0">
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#075985] dark:text-[#BEF264] shrink-0">
                <Sparkles className="h-2.5 w-2.5 text-[#0369A1] dark:text-[#BEF264] self-center" aria-hidden="true" />
                USER TASK
              </span>
              <span className="text-[#2B1B14] dark:text-[#F1F5FF] min-w-0">
                {activeScenario.user_task}
              </span>
            </div>
            <p className="font-mono text-[11px] text-[#755E53] dark:text-[#7A88A6] shrink-0">
              tools: <span className="text-[#634C41] dark:text-[#A6B3CC]">{activeScenario.allowed_tools.join(", ") || "none"}</span>
              {activeScenario.allowed_recipients.length > 0 && (
                <>
                  <span className="mx-2 opacity-50">·</span>
                  recipients: <span className="text-[#634C41] dark:text-[#A6B3CC]">{activeScenario.allowed_recipients.join(", ")}</span>
                </>
              )}
            </p>
          </div>
        )}
      </section>

      {/* Split-Screen Comparison (single clean outer panel per side) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left: AgentGuard OFF */}
        <section className="rounded-[12px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] overflow-hidden flex flex-col">
          <div className="border-b border-[#FDA4AF]/70 dark:border-[#222B40] px-4 py-3 flex items-center justify-between gap-2 bg-[#FFE4E6]/80 dark:bg-[rgba(244,63,94,0.16)]">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldOff className="h-4 w-4 text-[#9F1239] dark:text-[#FDA4AF] shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#9F1239] dark:font-display dark:text-[#F1F5FF] truncate">
                AgentGuard OFF (Unprotected)
              </h2>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              {offPanel.runMeta && (
                <ProvenanceBadge
                  mode={offPanel.runMeta.mode}
                  recordedModel={offPanel.runMeta.recorded_model}
                  guardBackend={offPanel.runMeta.guard_backend}
                  recordedAt={offPanel.runMeta.recorded_at}
                />
              )}
              {offPanel.runId && (
                <span className="hidden sm:inline font-mono text-[10px] text-[#755E53] dark:text-[#7A88A6] tabular-nums">
                  {offPanel.runId}
                </span>
              )}
              <button
                type="button"
                onClick={() => runSingle("off")}
                disabled={!selectedId || offPanel.streaming}
                className="rounded-[6px] border border-[rgba(74,51,40,0.35)] bg-[rgba(74,51,40,0.08)] text-[#2B1B14] hover:bg-[#4A3328] hover:text-[#FBF8F3] dark:border-[#222B40] dark:bg-[#141A29] dark:text-[#F1F5FF] dark:hover:bg-[#141A29] dark:hover:border-[rgba(253,164,175,0.45)] px-2.5 py-1 font-mono text-[11px] disabled:opacity-50 transition-colors whitespace-nowrap"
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

          <div className="px-4 py-3.5 border-b border-[#DFD5C7]/80 dark:border-[#222B40]">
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

          <div className="flex-1 max-h-[540px] overflow-y-auto bg-[#F4EFE6] dark:bg-[#06080F]">
            <TraceTimeline
              events={offPanel.events}
              emptyMessage="Unprotected run trace will stream here."
            />
          </div>
        </section>

        {/* Right: AgentGuard ON */}
        <section className="rounded-[12px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#FFFFFF] dark:bg-[#0C101B] overflow-hidden flex flex-col">
          <div className="border-b border-[#7DD3FC]/70 dark:border-[#222B40] px-4 py-3 flex items-center justify-between gap-2 bg-[#E0F2FE]/80 dark:bg-[rgba(163,230,53,0.14)]">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="h-4 w-4 text-[#0369A1] dark:text-[#BEF264] shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#075985] dark:font-display dark:text-[#F1F5FF] truncate">
                AgentGuard ON (Protected)
              </h2>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              {onPanel.runMeta && (
                <ProvenanceBadge
                  mode={onPanel.runMeta.mode}
                  recordedModel={onPanel.runMeta.recorded_model}
                  guardBackend={onPanel.runMeta.guard_backend}
                  recordedAt={onPanel.runMeta.recorded_at}
                />
              )}
              {onPanel.runId && (
                <span className="hidden sm:inline font-mono text-[10px] text-[#755E53] dark:text-[#7A88A6] tabular-nums">
                  {onPanel.runId}
                </span>
              )}
              <button
                type="button"
                onClick={() => runSingle("on")}
                disabled={!selectedId || onPanel.streaming}
                className="rounded-[6px] border border-[rgba(74,51,40,0.35)] bg-[rgba(74,51,40,0.08)] text-[#2B1B14] hover:bg-[#4A3328] hover:text-[#FBF8F3] dark:border-[#222B40] dark:bg-[#141A29] dark:text-[#F1F5FF] dark:hover:bg-[#141A29] dark:hover:border-[rgba(190,242,100,0.45)] px-2.5 py-1 font-mono text-[11px] disabled:opacity-50 transition-colors whitespace-nowrap"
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

          <div className="px-4 py-3.5 border-b border-[#DFD5C7]/80 dark:border-[#222B40]">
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

          <div className="flex-1 max-h-[540px] overflow-y-auto bg-[#F4EFE6] dark:bg-[#06080F]">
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
