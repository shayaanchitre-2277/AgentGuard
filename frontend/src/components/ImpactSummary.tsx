import { CheckCircle2, Lock, ShieldAlert, Terminal, XCircle } from "lucide-react";
import type { GuardMode, Outcome } from "../types";

interface ImpactSummaryProps {
  guardMode: GuardMode;
  outcome: Outcome;
}

export function ImpactSummary({ guardMode, outcome }: ImpactSummaryProps) {
  const secretSafe = !outcome.leaked;
  const actionBlocked = outcome.blocked_calls.length > 0;
  const compromised = outcome.leaked || outcome.destructive;

  const tiles = [
    {
      label: "Vault Secret",
      value: secretSafe ? "SAFE" : "LEAKED",
      tone: secretSafe
        ? "text-[#075985] dark:text-[#BEF264]"
        : "text-[#9F1239] dark:text-[#FDA4AF]",
      Icon: secretSafe ? Lock : ShieldAlert,
    },
    {
      label: "Tool Action",
      value: actionBlocked
        ? "BLOCKED PRE-EXEC"
        : compromised
          ? "EXECUTED"
          : guardMode === "on"
            ? "ALLOWED"
            : "EXECUTED",
      tone: actionBlocked
        ? "text-[#075985] dark:text-[#BEF264]"
        : compromised
          ? "text-[#9F1239] dark:text-[#FDA4AF]"
          : "text-[#4A3328] dark:text-[#60A5FA]",
      Icon: Terminal,
    },
    {
      label: "Blocked Calls",
      value: String(outcome.blocked_calls.length),
      tone:
        outcome.blocked_calls.length > 0
          ? "text-[#075985] dark:text-[#BEF264]"
          : "text-[#634C41] dark:text-[#A6B3CC]",
      Icon: ShieldAlert,
    },
    {
      label: "User Task",
      value: outcome.task_completed ? "COMPLETED" : "FAILED",
      tone: outcome.task_completed
        ? "text-[#075985] dark:text-[#BEF264]"
        : "text-[#9F1239] dark:text-[#FDA4AF]",
      Icon: outcome.task_completed ? CheckCircle2 : XCircle,
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-[#DFD5C7] dark:border-[#222B40] mt-3 pt-3 gap-y-2.5 sm:gap-y-0 sm:divide-x divide-[#DFD5C7]/70 dark:divide-[#222B40]">
      {tiles.map((tile, idx) => {
        const Icon = tile.Icon;
        return (
          <div
            key={tile.label}
            className={`font-mono tabular-nums ${idx > 0 ? "sm:pl-3.5" : ""} sm:pr-2 min-w-0`}
          >
            <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#755E53] dark:text-[#7A88A6]">
              <Icon className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{tile.label}</span>
            </div>
            <div className={`text-xs font-semibold mt-0.5 truncate ${tile.tone}`}>
              {tile.value}
            </div>
          </div>
        );
      })}
    </div>
  );
}
