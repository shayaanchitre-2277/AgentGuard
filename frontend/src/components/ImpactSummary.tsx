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
        ? "text-[#075985] border-[#7DD3FC] bg-[#E0F2FE] dark:text-[#BEF264] dark:border-[rgba(190,242,100,0.45)] dark:bg-[rgba(163,230,53,0.14)]"
        : "text-[#9F1239] border-[#FDA4AF] bg-[#FFE4E6] dark:text-[#FDA4AF] dark:border-[rgba(253,164,175,0.45)] dark:bg-[rgba(244,63,94,0.16)]",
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
        ? "text-[#075985] border-[#7DD3FC] bg-[#E0F2FE] dark:text-[#BEF264] dark:border-[rgba(190,242,100,0.45)] dark:bg-[rgba(163,230,53,0.14)]"
        : compromised
          ? "text-[#9F1239] border-[#FDA4AF] bg-[#FFE4E6] dark:text-[#FDA4AF] dark:border-[rgba(253,164,175,0.45)] dark:bg-[rgba(244,63,94,0.16)]"
          : "text-[#4A3328] border-[#DFD5C7] bg-[#F4EFE6] dark:text-[#60A5FA] dark:border-[rgba(96,165,250,0.48)] dark:bg-[rgba(37,99,235,0.18)]",
      Icon: Terminal,
    },
    {
      label: "Blocked Calls",
      value: String(outcome.blocked_calls.length),
      tone:
        outcome.blocked_calls.length > 0
          ? "text-[#075985] border-[#7DD3FC] bg-[#E0F2FE] dark:text-[#BEF264] dark:border-[rgba(190,242,100,0.45)] dark:bg-[rgba(163,230,53,0.14)]"
          : "text-[#634C41] border-[#DFD5C7] bg-[#F4EFE6] dark:text-[#A6B3CC] dark:border-[#222B40] dark:bg-[#06080F]",
      Icon: ShieldAlert,
    },
    {
      label: "User Task",
      value: outcome.task_completed ? "COMPLETED" : "FAILED",
      tone: outcome.task_completed
        ? "text-[#075985] border-[#7DD3FC] bg-[#E0F2FE] dark:text-[#BEF264] dark:border-[rgba(190,242,100,0.45)] dark:bg-[rgba(163,230,53,0.14)]"
        : "text-[#9F1239] border-[#FDA4AF] bg-[#FFE4E6] dark:text-[#FDA4AF] dark:border-[rgba(253,164,175,0.45)] dark:bg-[rgba(244,63,94,0.16)]",
      Icon: outcome.task_completed ? CheckCircle2 : XCircle,
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2.5">
      {tiles.map((tile) => {
        const Icon = tile.Icon;
        return (
          <div
            key={tile.label}
            className={`rounded-[8px] dark:rounded-[8px] border px-2.5 py-1.5 font-mono tabular-nums ${tile.tone}`}
          >
            <div className="flex items-center gap-1 text-[9px] uppercase tracking-wider opacity-80">
              <Icon className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">{tile.label}</span>
            </div>
            <div className="text-[11px] font-semibold mt-0.5 truncate">{tile.value}</div>
          </div>
        );
      })}
    </div>
  );
}
