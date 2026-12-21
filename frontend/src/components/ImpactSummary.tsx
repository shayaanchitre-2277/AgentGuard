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
        ? "text-emerald-600 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/8"
        : "text-rose-600 dark:text-rose-400 border-rose-500/40 bg-rose-500/12",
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
        ? "text-emerald-600 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/8"
        : compromised
          ? "text-rose-600 dark:text-rose-400 border-rose-500/40 bg-rose-500/12"
          : "text-blue-600 dark:text-blue-400 border-blue-500/30 bg-blue-500/8",
      Icon: Terminal,
    },
    {
      label: "Blocked Calls",
      value: String(outcome.blocked_calls.length),
      tone:
        outcome.blocked_calls.length > 0
          ? "text-emerald-600 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/8"
          : "text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-[#27272A] bg-slate-50 dark:bg-[#09090B]",
      Icon: ShieldAlert,
    },
    {
      label: "User Task",
      value: outcome.task_completed ? "COMPLETED" : "FAILED",
      tone: outcome.task_completed
        ? "text-emerald-600 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/8"
        : "text-rose-600 dark:text-rose-400 border-rose-500/40 bg-rose-500/12",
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
            className={`rounded border px-2.5 py-1.5 font-mono tabular-nums ${tile.tone}`}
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
