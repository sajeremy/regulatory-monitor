const STYLES: Record<string, string> = {
  LOW: "bg-slate-700 text-slate-300",
  MEDIUM: "bg-yellow-950 text-yellow-300 border border-yellow-800",
  HIGH: "bg-orange-950 text-orange-300 border border-orange-800",
  CRITICAL: "bg-red-950 text-red-300 border border-red-800",
};

export function ImpactBadge({ level }: { level: string }) {
  const cls = STYLES[level] ?? STYLES.LOW;
  return (
    <span
      className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-bold uppercase tracking-widest ${cls}`}
    >
      {level}
    </span>
  );
}
