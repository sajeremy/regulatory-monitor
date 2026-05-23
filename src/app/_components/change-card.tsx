import Link from "next/link";
import { ImpactBadge } from "./impact-badge";

interface ChangeCardProps {
  id: string;
  title: string;
  impactLevel: string;
  tags: string[];
  publishedAt: Date | string | null;
  scrapedAt: Date | string;
  source: { slug: string; name: string };
  /** Only present when user has paid access */
  diffSummary?: string | null;
  /** True when plan is MONTHLY or PAY_PER_REPORT with credits */
  accessGranted: boolean;
}

export function ChangeCard({
  id,
  title,
  impactLevel,
  tags,
  publishedAt,
  scrapedAt,
  source,
  diffSummary,
  accessGranted,
}: ChangeCardProps) {
  const rawDate = publishedAt ?? scrapedAt;
  const date = new Date(rawDate).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <article className="rounded-lg border border-slate-800 bg-slate-900 p-4 transition-colors hover:border-slate-700">
      {/* Top meta row */}
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-blue-400">
          {source.name}
        </span>
        <ImpactBadge level={impactLevel} />
        <span className="ml-auto text-xs text-slate-500">{date}</span>
      </div>

      {/* Title */}
      <h2 className="mb-2 font-semibold leading-snug text-white">
        <Link
          href={`/changes/${id}`}
          className="transition-colors hover:text-blue-400"
        >
          {title}
        </Link>
      </h2>

      {/* Tags */}
      {tags.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-slate-800 px-2 py-0.5 text-xs text-slate-400"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      {/* Summary or paywall hint */}
      {accessGranted && diffSummary ? (
        <p className="line-clamp-3 text-sm text-slate-300">{diffSummary}</p>
      ) : (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <span>🔒</span>
          <span>Full analysis locked</span>
          <Link
            href={`/changes/${id}`}
            className="ml-auto text-xs text-blue-400 hover:text-blue-300"
          >
            Unlock →
          </Link>
        </div>
      )}
    </article>
  );
}
