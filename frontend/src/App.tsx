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

  let guardStatusLabel = "Offline Sandbox";
  let guardIsLive = false;
  if (health?.guard_backend === "groq") {
    if (health.live_ml_configured) {
      guardStatusLabel = "Live ML Guard";
      guardIsLive = true;
    } else {
      guardStatusLabel = "Fallback Sandbox";
    }
  } else if (health?.guard_backend === "hf") {
    guardStatusLabel = "Local ML Guard";
    guardIsLive = true;
  } else if (!health && benchmark?.metadata?.is_real_model) {
    guardStatusLabel = "Offline Sandbox";
  }

  return (
    <div className="min-h-screen soc-grid-bg bg-[#FBF8F3] text-[#2B1B14] dark:text-[#F1F5FF] transition-colors relative">
      {/* Subtle Radial Header Glow (Light mode uses html:not(.dark) body ambient gradients; dark mode uses .dark body) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_65%_35%_at_85%_0%,rgba(14,165,233,0.08),transparent_70%),radial-gradient(ellipse_50%_30%_at_10%_5%,rgba(74,51,40,0.04),transparent_70%)] dark:hidden"
      />

      {/* Top SOC Command Header */}
      <header className="sticky top-0 z-20 border-b border-[#DFD5C7] dark:border-[#222B40] bg-white/95 dark:bg-[#0C101B]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            {/* Brand Shield Badge */}
            <div className="flex items-center gap-2.5 shrink-0">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] bg-[#2B1B14] text-[#7DD3FC] dark:border dark:border-[rgba(190,242,100,0.45)] dark:bg-[rgba(163,230,53,0.14)] dark:text-[#BEF264]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-semibold tracking-tight ag-brand-display text-[#2B1B14] dark:font-display dark:text-[#F1F5FF]">
                  AgentGuard
                </span>
                <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-[0.12em] text-[#075985] dark:text-[#BEF264]">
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
                    aria-current={active ? "page" : undefined}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? "bg-[#E0F2FE] text-[#075985] dark:bg-[rgba(37,99,235,0.18)] dark:text-[#60A5FA]"
                        : "text-[#634C41] dark:text-[#A6B3CC] hover:text-[#2B1B14] hover:bg-[#EAE2D6]/70 dark:hover:text-[#F1F5FF] dark:hover:bg-[#141A29]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Inline Telemetry Indicators (no box noise) */}
            <div className="hidden lg:flex items-center gap-3 font-mono text-[11px] text-[#634C41] dark:text-[#A6B3CC]">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    health
                      ? "bg-[#0EA5E9] dark:bg-[#A3E635] animate-pulse"
                      : healthErr
                        ? "bg-[#9F1239] dark:bg-[#FDA4AF]"
                        : "bg-[#92400E] dark:bg-[#FCD34D]"
                  }`}
                />
                {health ? "LangGraph Engine" : healthErr ? "API Offline" : "Connecting..."}
              </span>

              <span aria-hidden="true" className="h-3 w-px bg-[#DFD5C7] dark:bg-[#222B40]" />

              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    guardIsLive
                      ? "bg-[#0EA5E9] dark:bg-[#60A5FA]"
                      : "bg-[#92400E] dark:bg-[#FCD34D]"
                  }`}
                />
                {guardStatusLabel}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label="Toggle Light/Dark theme"
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#2B1B14] dark:border-[#222B40] hover:bg-[#2B1B14] dark:hover:border-[rgba(96,165,250,0.48)] bg-[#4A3328] text-[#FBF8F3] dark:bg-[#141A29] dark:text-[#F1F5FF] px-2.5 py-1.5 font-mono text-[11px] transition-colors whitespace-nowrap"
            >
              {dark ? (
                <Sun className="h-3.5 w-3.5 text-amber-400 dark:text-[#FCD34D]" aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-[#7DD3FC]" aria-hidden="true" />
              )}
              <span>{dark ? "Light" : "Dark"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="ag-bento relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-10">
        <h1 className="mb-5 text-3xl font-semibold tracking-tight dark:font-display sm:mb-7 sm:text-4xl">
          {navTabs.find((item) => item.key === tab)?.label}
        </h1>
        {tab === "demo" && <DemoPage />}
        {tab === "playground" && <PlaygroundPage />}
        {tab === "trace" && <TracePage />}
        {tab === "benchmark" && <BenchmarkPage />}
      </main>
    </div>
  );
}
