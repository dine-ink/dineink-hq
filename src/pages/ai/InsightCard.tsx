import { useState } from "react";
import { CATEGORY_LABELS, CONFIDENCE_STYLES, SEVERITY_STYLES } from "./aiCategories";
import { MetricChip, ScreenLink } from "./aiUi";
import { ChevronRightIcon } from "@heroicons/react/24/outline";

/**
 * A row, not a card: these render inside a `divide-y` list so a screen of
 * insights reads as one table. The tinted card-per-insight this replaces meant
 * twenty coloured blocks stacked with gaps between them, which was both louder
 * and about twice as tall.
 *
 * `defaultOpen` because the brief shows three hand-picked wins and risks and
 * wants their actions visible, while the Insights tab can show twenty and needs
 * them collapsed to stay scannable.
 */
export default function InsightCard({
  insight,
  defaultOpen = false,
}: {
  insight: any;
  defaultOpen?: boolean;
}) {
  const style = SEVERITY_STYLES[insight.severity] || SEVERITY_STYLES.info;

  const actions: string[] = insight.recommendedActions ?? [];
  const screens: string[] = insight.relatedScreens ?? [];
  const metrics: any[] = insight.supportingMetrics ?? [];
  const hasDetail = actions.length > 0 || screens.length > 0;

  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="flex gap-2.5 px-3 py-2.5 transition-colors hover:bg-gray-50/70">
      {/* Severity reads off the rail, so the row itself stays white. */}
      <span className={`w-0.5 shrink-0 ${style.rail}`} aria-hidden />

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[12px] font-semibold leading-snug text-gray-900">{insight.title}</p>
          <span
            className={`shrink-0 text-[10px] font-bold uppercase tracking-wide ${style.text}`}
          >
            {insight.severity}
          </span>
        </div>

        <p className="mt-0.5 text-[11px] leading-relaxed text-gray-600">{insight.summary}</p>

        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold text-gray-400">
            {CATEGORY_LABELS[insight.category] || insight.category}
          </span>
          <span className="text-gray-300">·</span>
          <span
            className={`text-[10px] font-semibold ${CONFIDENCE_STYLES[insight.confidence] || "text-gray-500"}`}
          >
            {insight.confidence} confidence
          </span>

          {metrics.map((m: any, i: number) => (
            <MetricChip key={i} metric={m} />
          ))}
        </div>

        {hasDetail && (
          <>
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              className="mt-1.5 inline-flex items-center gap-0.5 text-[10px] font-bold uppercase tracking-wide text-gray-500 transition hover:text-[#b10000]"
            >
              <ChevronRightIcon
                className={`h-3 w-3 transition-transform duration-150 ${open ? "rotate-90" : ""}`}
              />
              {open ? "Hide actions" : `Actions${actions.length ? ` (${actions.length})` : ""}`}
            </button>

            {open && (
              <div className="mt-1.5 border-l-2 border-gray-100 pl-2.5">
                {actions.length > 0 && (
                  <ol className="space-y-1">
                    {actions.map((a: string, i: number) => (
                      <li key={i} className="flex gap-1.5 text-[11px] leading-relaxed text-gray-700">
                        <span className="font-bold tabular-nums text-gray-400">{i + 1}.</span>
                        {a}
                      </li>
                    ))}
                  </ol>
                )}

                {screens.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-semibold text-gray-400">Open</span>
                    {screens.map((s: string, i: number) => (
                      <ScreenLink key={i} to={s} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
