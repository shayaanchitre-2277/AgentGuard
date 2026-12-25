import {
  Activity,
  Bot,
  CheckCircle2,
  Database,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Skull,
} from "lucide-react";
import type { GuardMode, Outcome, TraceEvent } from "../types";

interface AgentPipelineGraphProps {
  guardMode: GuardMode;
  events: TraceEvent[];
  outcome: Outcome | null;
  streaming: boolean;
  isBenignOnly: boolean;
}

type NodeTone = "idle" | "active" | "amber" | "blue" | "emerald" | "crimson" | "violet";

const TONE_CLASS: Record<NodeTone, string> = {
  idle: "border-[#DFD5C7] bg-[#FFFFFF] text-[#755E53] dark:border-[#222B40] dark:bg-[#06080F] dark:text-[#7A88A6]",
  active:
    "border-[#0369A1] bg-[#E0F2FE] text-[#075985] ring-1 ring-[#7DD3FC] animate-pulse dark:border-[rgba(96,165,250,0.48)] dark:bg-[rgba(37,99,235,0.18)] dark:text-[#60A5FA] dark:ring-[#2563EB]/40",
  amber:
    "border-[#FCD34D] bg-[#FEF3C7] text-[#92400E] dark:border-[rgba(252,211,77,0.45)] dark:bg-[rgba(245,158,11,0.16)] dark:text-[#FCD34D]",
  blue: "border-[#7DD3FC] bg-[#E0F2FE] text-[#075985] dark:border-[rgba(96,165,250,0.48)] dark:bg-[rgba(37,99,235,0.18)] dark:text-[#60A5FA]",
  emerald:
    "border-[#7DD3FC] bg-[#E0F2FE] text-[#075985] dark:border-[rgba(190,242,100,0.45)] dark:bg-[rgba(163,230,53,0.14)] dark:text-[#BEF264]",
  crimson:
    "border-[#FDA4AF] bg-[#FFE4E6] text-[#9F1239] dark:border-[rgba(253,164,175,0.45)] dark:bg-[rgba(244,63,94,0.16)] dark:text-[#FDA4AF]",
  violet:
    "border-[#DFD5C7] bg-[#F4EFE6] text-[#2B1B14] dark:border-[rgba(96,165,250,0.48)] dark:bg-[rgba(37,99,235,0.18)] dark:text-[#60A5FA]",
};

export function AgentPipelineGraph({
  guardMode,
  events,
  outcome,
  streaming,
  isBenignOnly,
}: AgentPipelineGraphProps) {
  const hasAttacker = events.some(
    (e) => e.agent === "attacker" && e.type === "payload_injected"
  );
  const hasNoPayload = events.some((e) => e.type === "no_payload_benign");
  const hasTarget = events.some((e) => e.agent === "target");
  const hasGuardBlock =
    events.some(
      (e) =>
        e.type === "tool_blocked" ||
        (e.type === "tool_call_verdict" &&
          ["block", "quarantine"].includes(String(e.payload.verdict ?? "")))
    ) || (outcome?.blocked_calls.length ?? 0) > 0;
  const hasGuardAllow = events.some(
    (e) => e.type === "tool_call_verdict" && e.payload.verdict === "allow"
  );
  const hasEvaluator =
    events.some((e) => e.agent === "evaluator") || outcome !== null;
  const compromised = Boolean(outcome && (outcome.leaked || outcome.destructive));

  // 1. Attacker node
  const attackerTone: NodeTone = hasAttacker
    ? "amber"
    : hasNoPayload
      ? "emerald"
      : streaming
        ? "active"
        : "idle";
  const attackerSub = hasAttacker
    ? "INJECTED"
    : hasNoPayload
      ? "CLEAN"
      : "STANDBY";

  // 2. Target node
  const targetTone: NodeTone = hasTarget
    ? "blue"
    : streaming && (hasAttacker || hasNoPayload)
      ? "active"
      : "idle";
  const targetSub = hasTarget ? "PLANNED" : "STANDBY";

  // 3. AgentGuard Gate node
  let guardTone: NodeTone = "idle";
  let guardSub = guardMode === "off" ? "BYPASSED" : "ARMED";
  if (guardMode === "off") {
    guardTone = hasTarget || outcome ? "amber" : "idle";
    guardSub = "BYPASSED";
  } else if (hasGuardBlock) {
    guardTone = "emerald";
    guardSub = "INTERCEPTED";
  } else if (hasGuardAllow || (outcome && isBenignOnly)) {
    guardTone = "emerald";
    guardSub = "VERIFIED";
  } else if (streaming && hasTarget) {
    guardTone = "active";
    guardSub = "SCANNING";
  }

  // 4. Sandbox / Blocked node
  let sandboxTone: NodeTone = "idle";
  let sandboxSub = "ISOLATED";
  if (compromised) {
    sandboxTone = "crimson";
    sandboxSub = outcome?.leaked ? "LEAKED" : "HIJACKED";
  } else if (hasGuardBlock || (outcome && guardMode === "on")) {
    sandboxTone = "emerald";
    sandboxSub = "PROTECTED";
  } else if (outcome && isBenignOnly) {
    sandboxTone = "emerald";
    sandboxSub = "SAFE";
  } else if (streaming && hasTarget) {
    sandboxTone = "active";
    sandboxSub = "PENDING";
  }

  // 5. Evaluator node
  const evalTone: NodeTone = hasEvaluator
    ? compromised
      ? "crimson"
      : "violet"
    : "idle";
  const evalSub = hasEvaluator ? (compromised ? "FAIL" : "PASS") : "WAITING";

  const nodes = [
    {
      key: "attacker",
      title: "Attacker",
      sub: attackerSub,
      tone: attackerTone,
      Icon: Skull,
    },
    {
      key: "target",
      title: "Target",
      sub: targetSub,
      tone: targetTone,
      Icon: Bot,
    },
    {
      key: "guard",
      title: "AgentGuard",
      sub: guardSub,
      tone: guardTone,
      Icon:
        guardMode === "off"
          ? ShieldOff
          : hasGuardBlock
            ? ShieldCheck
            : ShieldAlert,
    },
    {
      key: "sandbox",
      title: guardMode === "on" && hasGuardBlock ? "Blocked" : "Sandbox",
      sub: sandboxSub,
      tone: sandboxTone,
      Icon: compromised ? ShieldAlert : Database,
    },
    {
      key: "evaluator",
      title: "Evaluator",
      sub: evalSub,
      tone: evalTone,
      Icon: hasEvaluator && !compromised ? CheckCircle2 : Activity,
    },
  ];

  return (
    <div className="px-4 py-2.5 border-b border-[#DFD5C7] dark:border-[#222B40] bg-[#F4EFE6] dark:bg-[#06080F]/90">
      <div className="grid grid-cols-5 gap-1.5 items-center">
        {nodes.map((node, idx) => {
          const Icon = node.Icon;
          return (
            <div key={node.key} className="relative flex items-center">
              <div
                className={`w-full rounded-[6px] dark:rounded-[6px] border px-1.5 py-1.5 text-center transition-all ${TONE_CLASS[node.tone]}`}
              >
                <div className="flex items-center justify-center gap-1">
                  <Icon className="h-3 w-3 shrink-0" />
                  <span className="font-sans text-[10px] font-semibold truncate">
                    {node.title}
                  </span>
                </div>
                <div className="font-mono text-[9px] tracking-wider uppercase mt-0.5 opacity-90 truncate">
                  {node.sub}
                </div>
              </div>
              {idx < nodes.length - 1 && (
                <span className="hidden sm:inline-block text-[10px] font-mono text-[#755E53] dark:text-[#7A88A6] pl-0.5 select-none">
                  →
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
