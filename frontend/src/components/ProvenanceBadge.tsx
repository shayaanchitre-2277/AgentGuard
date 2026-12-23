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
      <span className="inline-flex items-center px-2 py-0.5 rounded border border-violet-500/40 bg-violet-500/12 font-mono text-[10px] font-semibold text-violet-700 dark:text-violet-300">
        Replay of Real Run · {recordedModel} · {formatShortDate(recordedAt)}
      </span>
    );
  }

  if (mode === "live") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded border border-emerald-500/40 bg-emerald-500/12 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
        Live Run ({guardBackend || "live"})
      </span>
    );
  }

  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded border border-slate-300 dark:border-[#27272A] bg-slate-100 dark:bg-[#18181B] font-mono text-[10px] font-semibold text-slate-600 dark:text-zinc-400">
      Offline Simulation (Fake)
    </span>
  );
}
