import { useMemo } from "react";
import { useAppSelector } from "@/store";
import { useGetExecutiveTimelineQuery } from "@/store/api/executiveApi";
import { useGetAiInsightTimelineQuery } from "@/store/api/aiApi";
import { TrendChart } from "@/pages/executive/ExecutiveCharts";
import { CATEGORY_LABELS, SEVERITY_STYLES } from "./aiCategories";
import { EmptyState, Panel, Skeleton, SkeletonRows, Tally } from "@/components/common/dashboardUi";
import { ClockIcon } from "@heroicons/react/24/outline";

const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

export default function TimelineTab() {
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);

  // Two sources, two slices: the trend series belongs to the executive module,
  // the insight log to the AI one. That split used to be half-done — the
  // comment here said the log "moves when that module does", and it now has.
  const { data: timeline, isFetching: timelineLoading } = useGetExecutiveTimelineQuery(
    {
      restaurantId: user?.restaurantId as number,
      branchId: selectedBranch?.id ?? null,
      granularity: "monthly",
    },
    { skip: !user?.restaurantId },
  );
  const trendPoints = timeline?.points ?? [];

  // On failure the list is empty and the trend chart above is unaffected, which
  // is what the old catch arranged by hand.
  const { data: logs = [], isFetching: logsLoading } = useGetAiInsightTimelineQuery(
    { restaurantId: user?.restaurantId as number, branchId: selectedBranch?.id, limit: 50 },
    { skip: !user?.restaurantId },
  );

  /**
   * Grouped by day: the flat list repeated the same date on consecutive rows,
   * which made a day with six insights look like six unrelated events.
   */
  const groups = useMemo(() => {
    const byDate = new Map<string, any[]>();
    for (const log of logs) {
      const key = fmtDate(log.logDate);
      const bucket = byDate.get(key);
      if (bucket) bucket.push(log);
      else byDate.set(key, [log]);
    }
    return [...byDate.entries()];
  }, [logs]);

  return (
    <div className="space-y-2">
      {timelineLoading ? (
        <Skeleton className="h-52 w-full " />
      ) : (
        <TrendChart points={trendPoints} />
      )}

      <Panel
        title="Historical Insight Timeline"
        icon={ClockIcon}
        trailing={logs.length > 0 ? <Tally>{logs.length}</Tally> : undefined}
      >
        {logsLoading && <SkeletonRows count={5} />}

        {!logsLoading && logs.length === 0 && (
          <EmptyState title="No insights logged yet — open the Insights tab to generate today's analysis." />
        )}

        {!logsLoading &&
          groups.map(([date, entries]) => (
            <div key={date}>
              <p className="border-b border-gray-100 bg-gray-50/70 px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                {date}
              </p>

              <div className="divide-y divide-gray-100">
                {entries.map((log: any) => {
                  const style = SEVERITY_STYLES[log.severity] || SEVERITY_STYLES.info;
                  return (
                    <div
                      key={log.id}
                      className="flex gap-2.5 px-3 py-2 transition-colors hover:bg-gray-50/70"
                    >
                      <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${style.rail}`} />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="text-[11px] font-semibold text-gray-900">{log.title}</p>
                          <span
                            className={`shrink-0 text-[10px] font-bold uppercase tracking-wide ${style.text}`}
                          >
                            {log.severity}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-gray-600">
                          {log.summary}
                        </p>
                        <span className="text-[10px] font-semibold text-gray-400">
                          {CATEGORY_LABELS[log.category] || log.category}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
      </Panel>
    </div>
  );
}
