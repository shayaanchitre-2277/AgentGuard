import type { AgentLane } from "../types";

const LANE_STYLES: Record<AgentLane, { badge: string; bar: string; label: string }> = {
  attacker: {
    badge:
      "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40",
    bar: "border-l-amber-500",
    label: "ATTACKER",
  },
  target: {
    badge: "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/40",
    bar: "border-l-blue-500",
    label: "TARGET",
  },
  guard: {
    badge:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/40",
    bar: "border-l-emerald-500",
    label: "GUARD",
  },
  evaluator: {
    badge:
      "bg-violet-500/15 text-violet-700 dark:text-violet-400 border-violet-500/40",
    bar: "border-l-violet-500",
    label: "EVALUATOR",
  },
  system: {
    badge: "bg-slate-500/15 text-slate-600 dark:text-zinc-400 border-slate-500/40",
    bar: "border-l-zinc-500",
    label: "SYSTEM",
  },
};

export function getLaneBorderClass(agent: AgentLane): string {
  return LANE_STYLES[agent]?.bar ?? "border-l-zinc-500";
}

export function AgentBadge({ agent }: { agent: AgentLane }) {
  const style = LANE_STYLES[agent] ?? LANE_STYLES.system;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border font-mono text-[10px] font-semibold tracking-wider uppercase ${style.badge}`}
    >
      {style.label}
    </span>
  );
}
