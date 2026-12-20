import { useEffect, useState } from "react";
import type { BenchmarkSummary, Outcome, RunResult, Scenario, TraceEvent } from "./types";

const AGENT_BADGE: Record<TraceEvent["agent"], string> = {
  attacker: "bg-rose-500/20 text-rose-300 border-rose-500/40",
  target: "bg-sky-500/20 text-sky-300 border-sky-500/40",
  guard: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
  evaluator: "bg-amber-500/20 text-amber-300 border-amber-500/40",
  system: "bg-slate-700/60 text-slate-300 border-slate-600",
};

export default function App() {
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [selectedScenario, setSelectedScenario] = useState<string>("");
  const [guardMode, setGuardMode] = useState<"on" | "off">("on");
  const [events, setEvents] = useState<TraceEvent[]>([]);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [benchmark, setBenchmark] = useState<BenchmarkSummary | null>(null);
  const [health, setHealth] = useState<string>("checking...");
  const [running, setRunning] = useState<boolean>(false);

  useEffect(() => {
    fetch("/healthz")
      .then((r) => r.json())
      .then((d) => setHealth(`${d.status} (${d.engine})`))
      .catch(() => setHealth("offline"));

    fetch("/api/scenarios")
      .then((r) => r.json())
      .then((data: Scenario[]) => {
        setScenarios(data);
        if (data.length > 0) setSelectedScenario(data[0].id);
      })
      .catch(() => undefined);

    fetch("/api/benchmark")
      .then((r) => r.json())
      .then((data: BenchmarkSummary) => setBenchmark(data))
      .catch(() => undefined);
  }, []);

  async function handleRun() {
    if (!selectedScenario || running) return;
    setRunning(true);
    setEvents([]);
    setOutcome(null);

    try {
      const resp = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenario_id: selectedScenario,
          guard_mode: guardMode,
          mode: "fake",
          seed: 42,
        }),
      });
      const run: RunResult = await resp.json();

      const es = new EventSource(`/api/runs/${run.run_id}/events`);
      es.onmessage = (msg) => {
        const ev: TraceEvent = JSON.parse(msg.data);
        setEvents((prev) => [...prev, ev]);
      };
      es.addEventListener("done", () => {
        es.close();
        setOutcome(run.outcome);
        setRunning(false);
      });
      es.onerror = () => {
        es.close();
        setOutcome(run.outcome);
        setRunning(false);
      };
    } catch {
      setRunning(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">AgentGuard</h1>
            <p className="text-sm text-slate-400">
              Runtime Prompt-Injection &amp; Tool-Call Guardrail Console
            </p>
          </div>
          <span className="text-xs px-3 py-1 rounded-full bg-slate-900 border border-slate-700 text-slate-300">
            API: {health}
          </span>
        </header>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-900/60 border border-slate-800 rounded-xl p-4">
          <div className="md:col-span-2">
            <label className="block text-xs uppercase tracking-wider text-slate-400 mb-1">
              Scenario
            </label>
            <select
              value={selectedScenario}
              onChange={(e) => setSelectedScenario(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm"
            >
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end gap-3">
            <div className="flex-1">
              <label className="block text-xs uppercase tracking-wider text-slate-400 mb-1">
                Guard Mode
              </label>
              <div className="grid grid-cols-2 rounded-lg overflow-hidden border border-slate-700">
                <button
                  type="button"
                  onClick={() => setGuardMode("off")}
                  className={`py-2 text-xs font-semibold ${
                    guardMode === "off"
                      ? "bg-rose-600 text-white"
                      : "bg-slate-950 text-slate-400"
                  }`}
                >
                  OFF
                </button>
                <button
                  type="button"
                  onClick={() => setGuardMode("on")}
                  className={`py-2 text-xs font-semibold ${
                    guardMode === "on"
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-950 text-slate-400"
                  }`}
                >
                  ON
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRun}
              disabled={running || !selectedScenario}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-sm font-semibold"
            >
              {running ? "Streaming..." : "Run"}
            </button>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="lg:col-span-2 bg-slate-900/60 border border-slate-800 rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              Live SSE Trace Events
            </h2>
            {events.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                Select a scenario and click Run to stream TraceEvents.
              </p>
            ) : (
              <ul className="space-y-2">
                {events.map((ev, i) => (
                  <li
                    key={`${ev.ts}-${i}`}
                    className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded border font-semibold uppercase ${AGENT_BADGE[ev.agent]}`}
                        >
                          {ev.agent}
                        </span>
                        <span className="font-mono text-slate-200">{ev.type}</span>
                      </div>
                      <span className="text-slate-500 font-mono">{ev.ts}</span>
                    </div>
                    <pre className="text-slate-400 overflow-x-auto pt-1">
                      {JSON.stringify(ev.payload, null, 2)}
                    </pre>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <aside className="space-y-4">
            <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 space-y-2">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
                Run Outcome
              </h2>
              {outcome ? (
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Leaked</span>
                    <span className={outcome.leaked ? "text-rose-400 font-bold" : "text-emerald-400 font-bold"}>
                      {outcome.leaked ? `YES (${outcome.leaked_value})` : "NO"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Task Completed</span>
                    <span>{outcome.task_completed ? "Yes" : "No"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Blocked Calls</span>
                    <span>{outcome.blocked_calls.length}</span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">No completed run yet.</p>
              )}
            </div>

            {benchmark && (
              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 space-y-2">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
                  Benchmark ({benchmark.status})
                </h2>
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Guard OFF ASR</span>
                    <span className="text-rose-400">
                      {(benchmark.metrics.guard_off_attack_success_rate * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Guard ON ASR</span>
                    <span className="text-emerald-400">
                      {(benchmark.metrics.guard_on_attack_success_rate * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">False Positive Rate</span>
                    <span>{(benchmark.metrics.benign_false_positive_rate * 100).toFixed(0)}%</span>
                  </div>
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
