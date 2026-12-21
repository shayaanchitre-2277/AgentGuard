import { Activity, BarChart3, History, Moon, ShieldCheck, Sun, Terminal } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchBenchmark, fetchHealth } from "./api/client";
import { BenchmarkPage } from "./pages/BenchmarkPage";
import { DemoPage } from "./pages/DemoPage";
import { PlaygroundPage } from "./pages/PlaygroundPage";
import { TracePage } from "./pages/TracePage";
import type { BenchmarkSummary, HealthResponse } from "./types";

type TabKey = "demo" | "playground" | "trace" | "benchmark";

export default function App() {
  const [tab, setTab] = useState<TabKey>("demo");
  const [dark, setDark] = useState<boolean>(true);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [benchmark, setBenchmark] = useState<BenchmarkSummary | null>(null);
  const [healthErr, setHealthErr] = useState<boolean>(false);

  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [dark]);

  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((h) => {
        if (active) setHealth(h);
      })
      .catch(() => {
        if (active) setHealthErr(true);
      });
    fetchBenchmark()
      .then((b) => {
        if (active) setBenchmark(b);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const navTabs: Array<{ key: TabKey; label: string; Icon: typeof Activity }> = [
    { key: "demo", label: "Live Demo", Icon: Activity },
    { key: "playground", label: "Attack Playground", Icon: Terminal },
    { key: "trace", label: "Trace Replay", Icon: History },
    { key: "benchmark", label: "Benchmarks", Icon: BarChart3 },
  ];

  let guardStatusLabel = "Offline Sandbox · Fake Guard";
  let guardIsLive = false;
  if (health?.guard_backend === "groq") {
    if (health.live_ml_configured) {
      guardStatusLabel = "Live ML · Prompt Guard 2 (Groq)";
      guardIsLive = true;
    } else {
      guardStatusLabel = "Fallback Sandbox · Groq Key Unset";
    }
  } else if (health?.guard_backend === "hf") {
    guardStatusLabel = "Local ML · ProtectAI DeBERTa-v3";
    guardIsLive = true;
  } else if (!health && benchmark?.metadata?.is_real_model) {
    guardStatusLabel = "Offline Sandbox · Fake Guard";
  }

  return (
    <div className="min-h-screen soc-grid-bg bg-slate-50 text-slate-900 dark:bg-[#09090B] dark:text-[#FAFAFA] transition-colors relative">
      {/* Subtle Radial Header Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_at_top_left,rgba(16,185,129,0.09),transparent_55%),radial-gradient(ellipse_at_top_right,rgba(244,63,94,0.06),transparent_50%)]"
      />

      {/* Top SOC Command Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 dark:border-[#27272A] bg-white/90 dark:bg-[#0F1115]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-5 min-w-0">
            {/* Brand Shield Badge */}
            <div className="flex items-center gap-2.5 shrink-0">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded border border-emerald-500/45 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <div>
                <span className="text-sm font-semibold tracking-tight">AgentGuard</span>
                <span className="hidden sm:inline-block ml-2 font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                  SOC FIREWALL
                </span>
              </div>
            </div>

            {/* 4 Navigation Tabs */}
            <nav className="flex items-center gap-1 overflow-x-auto" aria-label="Primary navigation">
              {navTabs.map((item) => {
                const active = tab === item.key;
                const Icon = item.Icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTab(item.key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/40"
                        : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 border border-transparent"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Clean Telemetry Pills */}
            <span className="hidden lg:inline-flex items-center gap-1.5 rounded border border-slate-200 dark:border-[#27272A] bg-slate-100 dark:bg-[#09090B] px-2.5 py-1 font-mono text-[11px] text-slate-700 dark:text-zinc-300">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  health
                    ? "bg-emerald-500 animate-pulse"
                    : healthErr
                      ? "bg-rose-500"
                      : "bg-amber-400"
                }`}
              />
              {health ? "LangGraph Engine" : healthErr ? "API Offline" : "Connecting..."}
            </span>

            <span className="hidden md:inline-flex items-center gap-1.5 rounded border border-slate-200 dark:border-[#27272A] bg-slate-100 dark:bg-[#09090B] px-2.5 py-1 font-mono text-[11px] text-slate-600 dark:text-zinc-300">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  guardIsLive ? "bg-emerald-500" : "bg-amber-400"
                }`}
              />
              {guardStatusLabel}
            </span>

            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label="Toggle Light/Dark theme"
              className="inline-flex items-center gap-1.5 rounded border border-slate-300 dark:border-[#27272A] hover:border-slate-400 dark:hover:border-[#3F3F46] bg-white dark:bg-[#09090B] px-2.5 py-1 font-mono text-[11px]"
            >
              {dark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-slate-600" />}
              <span>{dark ? "Light" : "Dark"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-5">
        {tab === "demo" && <DemoPage />}
        {tab === "playground" && <PlaygroundPage />}
        {tab === "trace" && <TracePage />}
        {tab === "benchmark" && <BenchmarkPage />}
      </main>
    </div>
  );
}
