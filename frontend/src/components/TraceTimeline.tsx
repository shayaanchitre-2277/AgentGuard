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
      <div className="py-12 text-center text-xs font-mono text-[#755E53] dark:text-[#7A88A6] bg-[#F4EFE6] dark:bg-[#06080F]">
        {emptyMessage}
      </div>
    );
  }

  return (
    <ul className="divide-y divide-[#DFD5C7]/80 dark:divide-[#222B40]/80 bg-[#F4EFE6] dark:bg-[#06080F]">
      {events.map((ev, idx) => {
        const isExpanded = Boolean(expanded[idx]);
        const isActive = activeIndex === idx;
        return (
          <li
            key={`${ev.ts}-${idx}`}
            className={`border-l-2 ${getLaneBorderClass(ev.agent)} px-4 py-3 transition-colors ${
              isActive
                ? "bg-[#E0F2FE] dark:bg-[rgba(37,99,235,0.18)]"
                : "hover:bg-[#EAE2D6]/70 dark:hover:bg-[#141A29]"
            }`}
          >
            <button
              type="button"
              onClick={() => {
                onSelectIndex?.(idx);
                setExpanded((prev) => ({ ...prev, [idx]: !prev[idx] }));
              }}
              aria-expanded={isExpanded}
              className="w-full text-left flex items-start justify-between gap-3"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] text-[#755E53] dark:text-[#7A88A6] tabular-nums w-5 shrink-0">
                    #{idx + 1}
                  </span>
                  <AgentBadge agent={ev.agent} />
                  <span className="font-mono text-xs font-semibold text-[#2B1B14] dark:text-[#F1F5FF] truncate">
                    {ev.type}
                  </span>
                </div>
                <p className="text-xs text-[#634C41] dark:text-[#A6B3CC] truncate pl-7">
                  {summarizeEvent(ev)}
                </p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0 pt-0.5">
                <span className="font-mono text-[11px] text-[#755E53] dark:text-[#7A88A6] tabular-nums">
                  {formatTs(ev.ts)}
                </span>
                <span aria-hidden="true" className="font-mono text-[9px] text-[#755E53] dark:text-[#7A88A6]">
                  {isExpanded ? "▼" : "▶"}
                </span>
              </div>
            </button>

            {isExpanded && (
              <pre className="mt-2.5 ml-7 rounded-[6px] bg-[#FFFFFF] dark:bg-[#0C101B] border-l-2 border-[#DFD5C7] dark:border-[#222B40] px-3 py-2.5 font-mono text-[11px] leading-relaxed text-[#2B1B14] dark:text-[#F1F5FF] overflow-x-auto">
                {JSON.stringify(ev.payload, null, 2)}
              </pre>
            )}
          </li>
        );
      })}
    </ul>
  );
}
