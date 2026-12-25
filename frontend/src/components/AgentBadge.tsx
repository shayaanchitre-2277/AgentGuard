import type { AgentLane } from "../types";

const LANE_STYLES: Record<AgentLane, { badge: string; bar: string; label: string }> = {
  attacker: {
    badge:
      "bg-[#FEF3C7] text-[#92400E] border-[#FCD34D] dark:bg-[rgba(245,158,11,0.16)] dark:text-[#FCD34D] dark:border-[rgba(252,211,77,0.45)]",
    bar: "border-l-[#92400E] dark:border-l-[#FCD34D]",
    label: "ATTACKER",
  },
  target: {
    badge:
      "bg-[#E0F2FE] text-[#075985] border-[#7DD3FC] dark:bg-[rgba(37,99,235,0.18)] dark:text-[#60A5FA] dark:border-[rgba(96,165,250,0.48)]",
    bar: "border-l-[#0369A1] dark:border-l-[#60A5FA]",
    label: "TARGET",
  },
  guard: {
    badge:
      "bg-[#2B1B14] text-[#FBF8F3] border-[#2B1B14] dark:bg-[rgba(163,230,53,0.14)] dark:text-[#BEF264] dark:border-[rgba(190,242,100,0.45)]",
    bar: "border-l-[#2B1B14] dark:border-l-[#A3E635]",
    label: "GUARD",
  },
  evaluator: {
    badge:
      "bg-[#F4EFE6] text-[#4A3328] border-[#DFD5C7] dark:bg-[rgba(37,99,235,0.18)] dark:text-[#60A5FA] dark:border-[rgba(96,165,250,0.48)]",
    bar: "border-l-[#4A3328] dark:border-l-[#2563EB]",
    label: "EVALUATOR",
  },
  system: {
    badge:
      "bg-[#F4EFE6] text-[#634C41] border-[#DFD5C7] dark:bg-[#141A29] dark:text-[#A6B3CC] dark:border-[#222B40]",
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
      className={`inline-flex items-center px-2 py-0.5 rounded-[4px] dark:rounded-[4px] border font-mono text-[10px] font-semibold tracking-wider uppercase ${style.badge}`}
    >
      {style.label}
    </span>
  );
}
