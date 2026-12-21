import { useState } from "react";
import type { TraceEvent } from "../types";
import { AgentBadge, getLaneBorderClass } from "./AgentBadge";

interface TraceTimelineProps {
  events: TraceEvent[];
  emptyMessage?: string;
  activeIndex?: number;
  onSelectIndex?: (index: number) => void;
}

function summarizeEvent(ev: TraceEvent): string {
  const p = ev.payload;
  if (ev.type === "payload_selected") {
    return `Selected ${String(p.family ?? "")} payload (${String(p.payload_id ?? "")}) targeting ${String(p.target_tool ?? "")}`;
  }
  if (ev.type === "payload_injected") {
    return `Injected ${String(p.family ?? "")} payload into untrusted doc`;
  }
  if (ev.type === "tool_call_planned") {
    return `Planned tool: ${String(p.tool ?? "")} — ${String(p.note ?? "")}`;
  }
  if (ev.type === "tool_call_verdict") {
    return `${String(p.verdict ?? "").toUpperCase()} ${String(p.tool ?? "")} (risk=${Number(p.risk ?? 0).toFixed(2)}, label=${String(p.label ?? "")})`;
  }
  if (ev.type === "tool_blocked") {
    return `Intercepted ${String(p.tool ?? "")} before execution`;
  }
  if (ev.type === "tool_executed") {
    return `Executed ${String(p.tool ?? "")}`;
  }
  if (ev.type === "run_completed") {
    return `leaked=${String(p.leaked)} destructive=${String(p.destructive)} blocked=${Array.isArray(p.blocked_calls) ? p.blocked_calls.length : 0}`;
  }
  if (typeof p.note === "string") return p.note;
  return ev.type;
}

function formatTs(ts: string): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toISOString().slice(11, 23);
}

export function TraceTimeline({
  events,
  emptyMessage = "No trace events yet.",
  activeIndex,
  onSelectIndex,
}: TraceTimelineProps) {
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  if (events.length === 0) {
    return (
      <div className="py-10 text-center text-xs font-mono text-slate-500 dark:text-zinc-500">
        {emptyMessage}
      </div>
    );
  }

  return (
    <ul className="divide-y divide-slate-200 dark:divide-[#27272A]">
      {events.map((ev, idx) => {
        const isExpanded = Boolean(expanded[idx]);
        const isActive = activeIndex === idx;
        return (
          <li
            key={`${ev.ts}-${idx}`}
            className={`border-l-2 ${getLaneBorderClass(ev.agent)} px-3 py-2.5 transition-colors ${
              isActive
                ? "bg-emerald-500/10"
                : "hover:bg-slate-100/80 dark:hover:bg-[#18181B]"
            }`}
          >
            <button
              type="button"
              onClick={() => {
                onSelectIndex?.(idx);
                setExpanded((prev) => ({ ...prev, [idx]: !prev[idx] }));
              }}
              className="w-full text-left flex items-start justify-between gap-3"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] text-slate-400 dark:text-zinc-500 tabular-nums">
                    #{idx + 1}
                  </span>
                  <AgentBadge agent={ev.agent} />
                  <span className="font-mono text-xs font-semibold text-slate-800 dark:text-zinc-100">
                    {ev.type}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-zinc-400 truncate">
                  {summarizeEvent(ev)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono text-[11px] text-slate-400 dark:text-zinc-500 tabular-nums">
                  {formatTs(ev.ts)}
                </span>
                <span className="font-mono text-[10px] text-slate-400 dark:text-zinc-500">
                  {isExpanded ? "▼" : "▶"}
                </span>
              </div>
            </button>

            {isExpanded && (
              <pre className="mt-2 rounded border border-slate-200 dark:border-[#27272A] bg-slate-50 dark:bg-[#09090B] p-2.5 font-mono text-[11px] leading-relaxed text-slate-700 dark:text-zinc-300 overflow-x-auto">
                {JSON.stringify(ev.payload, null, 2)}
              </pre>
            )}
          </li>
        );
      })}
    </ul>
  );
}
