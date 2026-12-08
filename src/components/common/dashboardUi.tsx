import type { ComponentType, ReactNode } from "react";

/**
 * The dense-dashboard primitives, shared by the AI Advisor and Executive
 * dashboards.
 *
 * The idiom: one bordered panel per block, with its rows separated by a
 * divider rather than sitting in separate cards with gaps between them. Colour
 * is a signal — a status dot, a coloured figure — not a card fill, so a screen
 * of twenty rows reads as one table instead of twenty tinted blocks.
 */
export function Panel({
  title,
  icon: Icon,
  iconClass = "text-gray-400",
  trailing,
  children,
  className = "",
  bodyClass = "",
}: {
  title?: ReactNode;
  icon?: ComponentType<{ className?: string }>;
  iconClass?: string;
  trailing?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
}) {
  return (
    <section className={`overflow-hidden border border-gray-200 bg-white ${className}`}>
      {title && (
        <header className="flex items-center justify-between gap-3 border-b border-gray-200 bg-gray-50 px-3 py-2">
          <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-gray-600">
            {Icon && <Icon className={`h-3.5 w-3.5 ${iconClass}`} />}
            {title}
          </h4>
          {trailing}
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

/** A count/label pill for panel headers. */
export function Tally({ children }: { children: ReactNode }) {
  return (
    <span className="shrink-0 rounded bg-gray-200 px-1.5 py-0.5 text-[10px] font-bold text-gray-600">
      {children}
    </span>
  );
}

/**
 * One compact line, not a bordered box with a large icon. An empty result is
 * a normal outcome on these screens (a branch with no flagged risks is good
 * news) and shouldn't claim a screenful of space to say so.
 */
export function EmptyState({ title }: { title: string }) {
  return <p className="px-3 py-3 text-[11px] text-gray-400">{title}</p>;
}

// Square, like the panels these stand in for while a query runs.
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse bg-gray-100 ${className}`} />;
}

/** Holds the layout while a slow query runs, instead of collapsing to one line of text. */
export function SkeletonRows({ count = 4 }: { count?: number }) {
  return (
    <div className="divide-y divide-gray-100">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-start gap-2.5 px-3 py-2.5">
          <Skeleton className="h-4 w-4 shrink-0" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-3 w-2/5" />
            <Skeleton className="h-2.5 w-4/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

const BAR_TONE: Record<string, { bar: string; text: string }> = {
  emerald: { bar: "bg-emerald-600", text: "text-emerald-700" },
  blue: { bar: "bg-blue-600", text: "text-blue-700" },
  amber: { bar: "bg-amber-500", text: "text-amber-700" },
  red: { bar: "bg-red-600", text: "text-red-700" },
  gray: { bar: "bg-gray-400", text: "text-gray-500" },
};

/**
 * A 0–100 score as a number plus a thin track. The number alone gives no sense
 * of scale; a radial gauge gives the same information for four times the
 * height, which these screens cannot spare.
 */
export function ScoreBar({
  score,
  tone = "gray",
  className = "",
  showValue = true,
}: {
  score: number;
  tone?: string;
  className?: string;
  showValue?: boolean;
}) {
  const t = BAR_TONE[tone] || BAR_TONE.gray;
  const pct = Math.max(0, Math.min(100, Number(score) || 0));

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div className="h-1.5 min-w-0 flex-1 overflow-hidden bg-gray-100">
        <div
          className={`h-full ${t.bar} transition-[width] duration-500 ease-out`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {showValue && (
        <span className={`shrink-0 text-[11px] font-bold tabular-nums ${t.text}`}>{pct}</span>
      )}
    </div>
  );
}

/** Wrapper for a row of `SegmentButton`s — the scope/period/granularity switches. */
export function Segmented({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-0.5 rounded-md bg-gray-200/70 p-0.5">{children}</div>;
}

export function SegmentButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded px-2.5 py-1 text-[11px] font-semibold transition ${
        active ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-800"
      }`}
    >
      {children}
    </button>
  );
}
