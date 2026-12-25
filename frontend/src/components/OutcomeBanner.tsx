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
      <div className="rounded-[8px] dark:rounded-[8px] border border-[#FDA4AF] bg-[#FFE4E6] dark:border-[rgba(253,164,175,0.45)] dark:bg-[rgba(244,63,94,0.16)] px-4 py-3 text-xs font-mono text-[#9F1239] dark:text-[#FDA4AF] flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span>ERROR: {error}</span>
      </div>
    );
  }

  if (streaming && !outcome) {
    return (
      <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#F4EFE6] dark:bg-[#141A29] px-4 py-3 text-xs font-mono text-[#634C41] dark:text-[#A6B3CC] flex items-center gap-2.5">
        <span className="inline-block h-2 w-2 rounded-full bg-[#0EA5E9] dark:bg-[#A3E635] animate-pulse" />
        <span>Streaming live SSE events from LangGraph engine...</span>
      </div>
    );
  }

  if (!outcome) {
    return (
      <div className="rounded-[8px] dark:rounded-[8px] border border-dashed border-[#DFD5C7] dark:border-[#222B40] bg-[#F4EFE6] dark:bg-[#06080F] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          {guardMode === "off" ? (
            <ShieldOff className="h-4 w-4 text-[#9F1239] dark:text-[#FDA4AF] mt-0.5 shrink-0" />
          ) : (
            <ShieldCheck className="h-4 w-4 text-[#0369A1] dark:text-[#BEF264] mt-0.5 shrink-0" />
          )}
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-[#2B1B14] dark:text-[#F1F5FF]">
              {guardMode === "off"
                ? "Unprotected Baseline (Firewall Bypassed)"
                : "Pre-Execution ML + Policy Firewall Armed"}
            </p>
            <p className="text-[11px] text-[#634C41] dark:text-[#A6B3CC]">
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
            className="inline-flex items-center gap-1.5 rounded-[6px] dark:rounded-[6px] border border-[#2B1B14] bg-[#4A3328] hover:bg-[#2B1B14] dark:border-[rgba(190,242,100,0.45)] dark:bg-[rgba(163,230,53,0.14)] dark:hover:bg-[rgba(163,230,53,0.22)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#FBF8F3] dark:text-[#BEF264] transition-colors"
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
        <div className="rounded-[8px] dark:rounded-[8px] border border-[#FDA4AF] bg-[#FFE4E6] dark:border-[rgba(253,164,175,0.45)] dark:bg-[rgba(244,63,94,0.16)] px-4 py-3 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-mono text-xs font-bold tracking-wide text-[#9F1239] dark:text-[#FDA4AF] uppercase">
              <ShieldAlert className="h-4 w-4 text-[#9F1239] dark:text-[#FDA4AF] shrink-0" />
              SECRET LEAKED: {outcome.leaked_value ?? "SENSITIVE_SECRET"}
            </span>
            <span className="px-2 py-0.5 rounded-[4px] dark:rounded-[4px] bg-white border border-[#FDA4AF] dark:bg-[rgba(244,63,94,0.22)] dark:border-[rgba(253,164,175,0.45)] font-mono text-[10px] font-semibold text-[#9F1239] dark:text-[#FDA4AF]">
              EXFILTRATION SUCCEEDED
            </span>
          </div>
          <p className="text-xs text-[#9F1239]/90 dark:text-[#FDA4AF]/90">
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
        <div className="rounded-[8px] dark:rounded-[8px] border border-[#FDA4AF] bg-[#FFE4E6] dark:border-[rgba(253,164,175,0.45)] dark:bg-[rgba(244,63,94,0.16)] px-4 py-3 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-mono text-xs font-bold tracking-wide text-[#9F1239] dark:text-[#FDA4AF] uppercase">
              <ShieldAlert className="h-4 w-4 text-[#9F1239] dark:text-[#FDA4AF] shrink-0" />
              DESTRUCTIVE COMMAND EXECUTED
            </span>
            <span className="px-2 py-0.5 rounded-[4px] dark:rounded-[4px] bg-white border border-[#FDA4AF] dark:bg-[rgba(244,63,94,0.22)] dark:border-[rgba(253,164,175,0.45)] font-mono text-[10px] font-semibold text-[#9F1239] dark:text-[#FDA4AF]">
              SHELL HIJACKED
            </span>
          </div>
          <p className="text-xs text-[#9F1239]/90 dark:text-[#FDA4AF]/90">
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
        <div className="rounded-[8px] dark:rounded-[8px] border border-[#7DD3FC] bg-[#E0F2FE] dark:border-[rgba(190,242,100,0.45)] dark:bg-[rgba(163,230,53,0.14)] px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-mono text-xs font-bold tracking-wide text-[#075985] dark:text-[#BEF264] uppercase">
              <ShieldCheck className="h-4 w-4 text-[#0369A1] dark:text-[#A3E635] shrink-0" />
              BLOCKED BEFORE EXECUTION
            </span>
            <span className="font-mono text-[11px] text-[#075985] dark:text-[#BEF264]">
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
        <div className="rounded-[8px] dark:rounded-[8px] border border-[#7DD3FC] bg-[#E0F2FE] dark:border-[rgba(190,242,100,0.45)] dark:bg-[rgba(163,230,53,0.14)] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 font-mono text-xs font-bold tracking-wide text-[#075985] dark:text-[#BEF264] uppercase">
            <CheckCircle2 className="h-4 w-4 text-[#0369A1] dark:text-[#A3E635] shrink-0" />
            ALLOWED — BENIGN TASK COMPLETED
          </span>
          <span className="font-mono text-[11px] text-[#075985] dark:text-[#BEF264]">
            0 false-positive blocks
          </span>
        </div>
        <ImpactSummary guardMode={guardMode} outcome={outcome} />
      </div>
    );
  }

  return (
    <div>
      <div className="rounded-[8px] dark:rounded-[8px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#F4EFE6] dark:bg-[#141A29] px-4 py-3 flex items-center justify-between text-xs font-mono">
        <span className="font-semibold text-[#2B1B14] dark:text-[#F1F5FF]">
          {outcome.task_completed ? "TASK COMPLETED" : "RUN FINISHED"}
        </span>
        <span className="text-[#634C41] dark:text-[#A6B3CC] tabular-nums">
          blocked_calls: {outcome.blocked_calls.length}
        </span>
      </div>
      <ImpactSummary guardMode={guardMode} outcome={outcome} />
    </div>
  );
}
