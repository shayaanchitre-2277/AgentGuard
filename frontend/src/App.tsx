import { useEffect, useState } from "react";
import { fetchHealth } from "./api/client";
import { BenchmarkPage } from "./pages/BenchmarkPage";
import { DemoPage } from "./pages/DemoPage";
import { TracePage } from "./pages/TracePage";
import type { HealthResponse } from "./types";

type TabKey = "demo" | "trace" | "benchmark";

export default function App() {
  const [tab, setTab] = useState<TabKey>("demo");
  const [dark, setDark] = useState<boolean>(true);
  const [health, setHealth] = useState<HealthResponse | null>(null);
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
    return () => {
      active = false;
    };
  }, []);

  const navTabs: Array<{ key: TabKey; label: string }> = [
    { key: "demo", label: "Live Demo" },
    { key: "trace", label: "Trace Replay" },
    { key: "benchmark", label: "Benchmarks" },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#09090B] dark:text-[#FAFAFA] transition-colors">
      {/* Top Cybersecurity Navigation Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 dark:border-[#27272A] bg-white/95 dark:bg-[#0F1115]/95 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            {/* Brand Shield Badge */}
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded border border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="h-4 w-4"
                >
                  <path d="M12 3l7 3v6c0 5-3.5 8-7 9-3.5-1-7-4-7-9V6l7-3z" />
                  <path d="M9.5 12l1.75 1.75L15 10" />
                </svg>
              </span>
              <div>
                <span className="text-sm font-semibold tracking-tight">AgentGuard</span>
                <span className="hidden sm:inline-block ml-2 font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-slate-300 dark:border-[#27272A] text-slate-500 dark:text-zinc-400">
                  FIREWALL
                </span>
              </div>
            </div>

            {/* 3 Tabs */}
            <nav className="flex items-center gap-1" aria-label="Primary navigation">
              {navTabs.map((item) => {
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTab(item.key)}
                    className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                      active
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/40"
                        : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 border border-transparent"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden md:inline-flex items-center gap-1.5 rounded border border-slate-200 dark:border-[#27272A] bg-slate-100 dark:bg-[#09090B] px-2.5 py-1 font-mono text-[11px] text-slate-600 dark:text-zinc-400">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  health ? "bg-emerald-500" : healthErr ? "bg-rose-500" : "bg-amber-400"
                }`}
              />
              {health
                ? `${health.engine} · ${health.guard_backend}`
                : healthErr
                  ? "api offline"
                  : "connecting"}
            </span>

            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label="Toggle Light/Dark theme"
              className="rounded border border-slate-300 dark:border-[#27272A] hover:border-slate-400 dark:hover:border-[#3F3F46] bg-white dark:bg-[#09090B] px-2.5 py-1 font-mono text-[11px]"
            >
              {dark ? "☀ Light" : "☾ Dark"}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5">
        {tab === "demo" && <DemoPage />}
        {tab === "trace" && <TracePage />}
        {tab === "benchmark" && <BenchmarkPage />}
      </main>
    </div>
  );
}
