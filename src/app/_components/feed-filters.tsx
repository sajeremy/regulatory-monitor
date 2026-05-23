"use client";

const SOURCES = [
  { slug: "cfpb", label: "CFPB" },
  { slug: "sec", label: "SEC" },
  { slug: "fdic", label: "FDIC" },
  { slug: "nydfs", label: "NYDFS" },
  { slug: "ca-dfpi", label: "CA DFPI" },
];

const IMPACT_LEVELS = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;

interface FeedFiltersProps {
  sourceSlug: string | undefined;
  impactLevel: string | undefined;
  onSourceChange: (slug: string | undefined) => void;
  onImpactChange: (level: string | undefined) => void;
}

export function FeedFilters({
  sourceSlug,
  impactLevel,
  onSourceChange,
  onImpactChange,
}: FeedFiltersProps) {
  const selectCls =
    "rounded border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm text-slate-200 focus:border-blue-500 focus:outline-none";

  return (
    <div className="flex flex-wrap items-center gap-3">
      <select
        value={sourceSlug ?? ""}
        onChange={(e) => onSourceChange(e.target.value || undefined)}
        className={selectCls}
      >
        <option value="">All Sources</option>
        {SOURCES.map((s) => (
          <option key={s.slug} value={s.slug}>
            {s.label}
          </option>
        ))}
      </select>

      <select
        value={impactLevel ?? ""}
        onChange={(e) => onImpactChange(e.target.value || undefined)}
        className={selectCls}
      >
        <option value="">All Levels</option>
        {IMPACT_LEVELS.map((level) => (
          <option key={level} value={level}>
            {level}
          </option>
        ))}
      </select>
    </div>
  );
}
