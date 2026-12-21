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
  idle: "border-slate-200 dark:border-[#27272A] bg-slate-50/80 dark:bg-[#09090B]/70 text-slate-400 dark:text-zinc-500",
  active:
    "border-sky-500/60 bg-sky-500/12 text-sky-700 dark:text-sky-300 ring-1 ring-sky-500/30 animate-pulse",
  amber:
    "border-amber-500/50 bg-amber-500/12 text-amber-700 dark:text-amber-300",
  blue: "border-blue-500/50 bg-blue-500/12 text-blue-700 dark:text-blue-300",
  emerald:
    "border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  crimson:
    "border-rose-500/60 bg-rose-500/15 text-rose-700 dark:text-rose-300",
  violet:
    "border-violet-500/50 bg-violet-500/12 text-violet-700 dark:text-violet-300",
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
    <div className="px-4 py-2.5 border-b border-slate-200 dark:border-[#27272A] bg-slate-50/70 dark:bg-[#0B0D11]">
      <div className="grid grid-cols-5 gap-1.5 items-center">
        {nodes.map((node, idx) => {
          const Icon = node.Icon;
          return (
            <div key={node.key} className="relative flex items-center">
              <div
                className={`w-full rounded border px-1.5 py-1.5 text-center transition-all ${TONE_CLASS[node.tone]}`}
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
                <span className="hidden sm:inline-block text-[10px] font-mono text-slate-400 dark:text-zinc-600 pl-0.5 select-none">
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
