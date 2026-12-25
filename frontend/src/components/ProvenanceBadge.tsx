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
      <span className="inline-flex items-center px-2 py-0.5 rounded-[4px] dark:rounded-[4px] border border-[#7DD3FC] bg-[#E0F2FE] dark:border-[rgba(96,165,250,0.48)] dark:bg-[rgba(37,99,235,0.18)] font-mono text-[10px] font-semibold text-[#075985] dark:text-[#60A5FA]">
        Replay of Real Run · {recordedModel} · {formatShortDate(recordedAt)}
      </span>
    );
  }

  if (mode === "live") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-[4px] dark:rounded-[4px] border border-[#2B1B14] bg-[#2B1B14] dark:border-[rgba(190,242,100,0.45)] dark:bg-[rgba(163,230,53,0.14)] font-mono text-[10px] font-semibold text-[#FBF8F3] dark:text-[#BEF264]">
        Live Run ({guardBackend || "live"})
      </span>
    );
  }

  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-[4px] dark:rounded-[4px] border border-[#DFD5C7] dark:border-[#222B40] bg-[#F4EFE6] dark:bg-[#141A29] font-mono text-[10px] font-semibold text-[#634C41] dark:text-[#A6B3CC]">
      Offline Simulation (Fake)
    </span>
  );
}
