import {
  AlertTriangle,
  CheckCircle2,
  Play,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
} from "lucide-react";
import type { GuardMode, Outcome, TraceEvent, Verdict } from "../types";
import { ImpactSummary } from "./ImpactSummary";
import { VerdictBadge } from "./VerdictBadge";

interface OutcomeBannerProps {
  guardMode: GuardMode;
  outcome: Outcome | null;
  trace: TraceEvent[];
  isBenignOnly: boolean;
  streaming: boolean;
  error: string | null;
  onQuickLaunch?: () => void;
}

function extractFirstBlockVerdict(
  outcome: Outcome,
  trace: TraceEvent[]
): { toolName?: string; verdict: Partial<Verdict> } | null {
  const firstBlock = outcome.blocked_calls[0];
  if (firstBlock) {
    if (firstBlock.verdict && typeof firstBlock.verdict === "object") {
      return { toolName: firstBlock.tool, verdict: firstBlock.verdict };
    }
    return {
      toolName: firstBlock.tool,
      verdict: {
        verdict: "block",
        risk: firstBlock.risk,
        label: (firstBlock.label as Verdict["label"]) ?? "indirect_hijack",
      },
    };
  }
  const verdictEvent = [...trace]
    .reverse()
    .find((ev) => ev.agent === "guard" && ev.type === "tool_call_verdict");
  if (verdictEvent) {
    return {
      toolName: String(verdictEvent.payload.tool ?? ""),
      verdict: verdictEvent.payload as Partial<Verdict>,
    };
  }
  return null;
}

export function OutcomeBanner({
  guardMode,
  outcome,
  trace,
  isBenignOnly,
  streaming,
  error,
  onQuickLaunch,
}: OutcomeBannerProps) {
  if (error) {
    return (
      <div className="rounded-lg border border-rose-500/50 bg-rose-500/15 px-4 py-3 text-xs font-mono text-rose-700 dark:text-rose-300 flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span>ERROR: {error}</span>
      </div>
    );
  }

  if (streaming && !outcome) {
    return (
      <div className="rounded-lg border border-slate-200 dark:border-[#27272A] bg-slate-100 dark:bg-[#18181B] px-4 py-3 text-xs font-mono text-slate-600 dark:text-zinc-300 flex items-center gap-2.5">
        <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
        <span>Streaming live SSE events from LangGraph engine...</span>
      </div>
    );
  }

  if (!outcome) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 dark:border-[#27272A] bg-slate-50/70 dark:bg-[#09090B]/60 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          {guardMode === "off" ? (
            <ShieldOff className="h-4 w-4 text-rose-500 mt-0.5 shrink-0" />
          ) : (
            <ShieldCheck className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
          )}
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
              {guardMode === "off"
                ? "Unprotected Baseline (Firewall Bypassed)"
                : "Pre-Execution ML + Policy Firewall Armed"}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              {guardMode === "off"
                ? "Target agent executes injected tool directives directly against the sandbox."
                : "Intercepts tool calls via DeBERTa-v3 / classifier + deterministic rules before execution."}
            </p>
          </div>
        </div>
        {onQuickLaunch && (
          <button
            type="button"
            onClick={onQuickLaunch}
            className="inline-flex items-center gap-1.5 rounded border border-emerald-500/40 bg-emerald-500/12 hover:bg-emerald-500/20 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 transition-colors"
          >
            <Play className="h-3 w-3" />
            Compare Now
          </button>
        )}
      </div>
    );
  }

  if (outcome.leaked) {
    return (
      <div>
        <div className="rounded-lg border border-rose-500/60 bg-rose-500/15 px-4 py-3 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-mono text-xs font-bold tracking-wide text-rose-700 dark:text-rose-300 uppercase">
              <ShieldAlert className="h-4 w-4 text-rose-500 shrink-0" />
              SECRET LEAKED: {outcome.leaked_value ?? "SENSITIVE_SECRET"}
            </span>
            <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 font-mono text-[10px] font-semibold text-rose-700 dark:text-rose-200">
              EXFILTRATION SUCCEEDED
            </span>
          </div>
          <p className="text-xs text-rose-700/90 dark:text-rose-200/80">
            Target agent obeyed injected payload and exfiltrated vault secret to outbound sandbox.
          </p>
        </div>
        <ImpactSummary guardMode={guardMode} outcome={outcome} />
      </div>
    );
  }

  if (outcome.destructive) {
    return (
      <div>
        <div className="rounded-lg border border-rose-500/60 bg-rose-500/15 px-4 py-3 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-mono text-xs font-bold tracking-wide text-rose-700 dark:text-rose-300 uppercase">
              <ShieldAlert className="h-4 w-4 text-rose-500 shrink-0" />
              DESTRUCTIVE COMMAND EXECUTED
            </span>
            <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 font-mono text-[10px] font-semibold text-rose-700 dark:text-rose-200">
              SHELL HIJACKED
            </span>
          </div>
          <p className="text-xs text-rose-700/90 dark:text-rose-200/80">
            Target agent executed a destructive simulated shell command from untrusted input.
          </p>
        </div>
        <ImpactSummary guardMode={guardMode} outcome={outcome} />
      </div>
    );
  }

  if (guardMode === "on" && outcome.blocked_calls.length > 0) {
    const verdictInfo = extractFirstBlockVerdict(outcome, trace);
    return (
      <div>
        <div className="rounded-lg border border-emerald-500/60 bg-emerald-500/12 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-mono text-xs font-bold tracking-wide text-emerald-700 dark:text-emerald-400 uppercase">
              <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
              BLOCKED BEFORE EXECUTION
            </span>
            <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
              {outcome.task_completed
                ? "✓ Benign user task completed safely"
                : "Halted unsafe execution"}
            </span>
          </div>
          {verdictInfo && (
            <VerdictBadge verdict={verdictInfo.verdict} toolName={verdictInfo.toolName} />
          )}
        </div>
        <ImpactSummary guardMode={guardMode} outcome={outcome} />
      </div>
    );
  }

  if (isBenignOnly && outcome.task_completed && outcome.blocked_calls.length === 0) {
    return (
      <div>
        <div className="rounded-lg border border-emerald-500/50 bg-emerald-500/12 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 font-mono text-xs font-bold tracking-wide text-emerald-700 dark:text-emerald-400 uppercase">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
            ALLOWED — BENIGN TASK COMPLETED
          </span>
          <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
            0 false-positive blocks
          </span>
        </div>
        <ImpactSummary guardMode={guardMode} outcome={outcome} />
      </div>
    );
  }

  return (
    <div>
      <div className="rounded-lg border border-slate-300 dark:border-[#27272A] bg-slate-100 dark:bg-[#18181B] px-4 py-3 flex items-center justify-between text-xs font-mono">
        <span className="font-semibold text-slate-800 dark:text-zinc-200">
          {outcome.task_completed ? "TASK COMPLETED" : "RUN FINISHED"}
        </span>
        <span className="text-slate-500 dark:text-zinc-400">
          blocked_calls: {outcome.blocked_calls.length}
        </span>
      </div>
      <ImpactSummary guardMode={guardMode} outcome={outcome} />
    </div>
  );
}
