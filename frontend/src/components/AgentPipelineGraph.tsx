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
  idle: "border-t-[#DFD5C7] text-[#755E53] dark:border-t-[#222B40] dark:text-[#7A88A6]",
  active:
    "border-t-[#0369A1] bg-[#E0F2FE]/60 text-[#075985] animate-pulse dark:border-t-[#2563EB] dark:bg-[rgba(37,99,235,0.18)] dark:text-[#60A5FA]",
  amber:
    "border-t-[#92400E] bg-[#FEF3C7]/60 text-[#92400E] dark:border-t-[#FCD34D] dark:bg-[rgba(245,158,11,0.16)] dark:text-[#FCD34D]",
  blue: "border-t-[#0369A1] bg-[#E0F2FE]/60 text-[#075985] dark:border-t-[#60A5FA] dark:bg-[rgba(37,99,235,0.18)] dark:text-[#60A5FA]",
  emerald:
    "border-t-[#0369A1] bg-[#E0F2FE]/70 text-[#075985] dark:border-t-[#A3E635] dark:bg-[rgba(163,230,53,0.14)] dark:text-[#BEF264]",
  crimson:
    "border-t-[#9F1239] bg-[#FFE4E6]/70 text-[#9F1239] dark:border-t-[#FDA4AF] dark:bg-[rgba(244,63,94,0.16)] dark:text-[#FDA4AF]",
  violet:
    "border-t-[#4A3328] bg-[#EAE2D6]/60 text-[#2B1B14] dark:border-t-[#2563EB] dark:bg-[rgba(37,99,235,0.18)] dark:text-[#60A5FA]",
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
    <div className="border-b border-[#DFD5C7] dark:border-[#222B40] bg-[#F4EFE6]/70 dark:bg-[#06080F]/90">
      <div className="grid grid-cols-5 divide-x divide-[#DFD5C7]/60 dark:divide-[#222B40]/60">
        {nodes.map((node, idx) => {
          const Icon = node.Icon;
          return (
            <div
              key={node.key}
              className={`border-t-2 px-2 py-2.5 text-center transition-colors ${TONE_CLASS[node.tone]}`}
            >
              <div className="flex items-center justify-center gap-1 min-w-0">
                <span className="hidden sm:inline font-mono text-[9px] opacity-60 tabular-nums shrink-0">
                  {idx + 1}
                </span>
                <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="font-sans text-[11px] font-semibold truncate">
                  {node.title}
                </span>
              </div>
              <div className="font-mono text-[9px] tracking-[0.08em] uppercase mt-0.5 opacity-85 truncate">
                {node.sub}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
