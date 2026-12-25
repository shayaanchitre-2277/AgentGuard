import type { AgentLane } from "../types";

const LANE_STYLES: Record<AgentLane, { badge: string; bar: string; label: string }> = {
  attacker: {
    badge:
      "bg-[#FEF3C7] text-[#92400E] dark:bg-[rgba(245,158,11,0.16)] dark:text-[#FCD34D]",
    bar: "border-l-[#92400E] dark:border-l-[#FCD34D]",
    label: "ATTACKER",
  },
  target: {
    badge:
      "bg-[#E0F2FE] text-[#075985] dark:bg-[rgba(37,99,235,0.18)] dark:text-[#60A5FA]",
    bar: "border-l-[#0369A1] dark:border-l-[#60A5FA]",
    label: "TARGET",
  },
  guard: {
    badge:
      "bg-[#2B1B14] text-[#FBF8F3] dark:bg-[rgba(163,230,53,0.14)] dark:text-[#BEF264]",
    bar: "border-l-[#2B1B14] dark:border-l-[#A3E635]",
    label: "GUARD",
  },
  evaluator: {
    badge:
      "bg-[#EAE2D6] text-[#4A3328] dark:bg-[rgba(37,99,235,0.18)] dark:text-[#60A5FA]",
    bar: "border-l-[#4A3328] dark:border-l-[#2563EB]",
    label: "EVALUATOR",
  },
  system: {
    badge:
      "bg-[#EAE2D6]/70 text-[#634C41] dark:bg-[#141A29] dark:text-[#A6B3CC]",
    bar: "border-l-[#755E53] dark:border-l-[#7A88A6]",
    label: "SYSTEM",
  },
};

export function getLaneBorderClass(agent: AgentLane): string {
  return LANE_STYLES[agent]?.bar ?? "border-l-[#755E53] dark:border-l-[#7A88A6]";
}

export function AgentBadge({ agent }: { agent: AgentLane }) {
  const style = LANE_STYLES[agent] ?? LANE_STYLES.system;
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded-[4px] font-mono text-[10px] font-semibold tracking-wider uppercase whitespace-nowrap shrink-0 ${style.badge}`}
    >
      {style.label}
    </span>
  );
}
