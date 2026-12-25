interface ProvenanceBadgeProps {
  mode: string;
  recordedModel?: string | null;
  guardBackend?: string | null;
  recordedAt?: string | null;
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return "recorded";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toISOString().slice(0, 10);
}

export function ProvenanceBadge({
  mode,
  recordedModel,
  guardBackend,
  recordedAt,
}: ProvenanceBadgeProps) {
  if (mode === "replay" && recordedModel) {
    return (
      <span className="inline-flex items-center font-mono text-[10px] font-medium text-[#075985] dark:text-[#60A5FA] whitespace-nowrap">
        Replay · {recordedModel} · {formatShortDate(recordedAt)}
      </span>
    );
  }

  if (mode === "live") {
    return (
      <span className="inline-flex items-center font-mono text-[10px] font-medium text-[#2B1B14] dark:text-[#BEF264] whitespace-nowrap">
        Live · {guardBackend || "live"}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center font-mono text-[10px] font-medium text-[#755E53] dark:text-[#7A88A6] whitespace-nowrap">
      Offline Simulation (Fake)
    </span>
  );
}
