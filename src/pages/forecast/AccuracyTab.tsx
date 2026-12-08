import { useEffect, useState } from "react";
import { useAppSelector } from "@/store";
import {
  useGetForecastSnapshotsQuery,
  useGetForecastAccuracyQuery,
  useGetForecastVsActualQuery,
} from "@/store/api/forecastApi";
import { fmtCategoryValue } from "./forecastCategories";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, SkeletonRows, Tally } from "@/components/common/dashboardUi";
import { ClockIcon, PresentationChartLineIcon } from "@heroicons/react/24/outline";

const localDateStr = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const PERIOD_LABELS: Record<string, string> = {
  NEXT_WEEK: "Week", NEXT_MONTH: "Month", NEXT_QUARTER: "Quarter", NEXT_6_MONTHS: "6 Months", NEXT_YEAR: "Year",
};

/** Accuracy is the one figure here where higher is unambiguously better. */
const accuracyTone = (value: number) =>
  value >= 90 ? "text-emerald-700" : value >= 75 ? "text-amber-700" : "text-red-700";

export default function AccuracyTab({ scope }: { scope: "branch" | "restaurant" }) {
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);

  const [selectedId, setSelectedId] = useState<number | null>(null);

  const scopeArgs = {
    restaurantId: user?.restaurantId as number,
    branchId: scope === "branch" ? selectedBranch?.id : undefined,
  };
  const skip = { skip: !user?.restaurantId };

  const { data: snapshots = [], isFetching: snapshotsLoading } =
    useGetForecastSnapshotsQuery(scopeArgs, skip);
  const { data: accuracyReport, isFetching: accuracyLoading } =
    useGetForecastAccuracyQuery(scopeArgs, skip);
  const loading = snapshotsLoading || accuracyLoading;

  // The old code picked the first snapshot inside the fetch. It still has to be
  // picked somewhere, and it has to re-pick when the branch or scope changes
  // brings back a different list — so the selection follows the data rather
  // than the request.
  const firstId = snapshots[0]?.id ?? null;
  useEffect(() => {
    setSelectedId(firstId);
  }, [firstId]);

  const { data: comparison } = useGetForecastVsActualQuery(
    { restaurantId: user?.restaurantId as number, forecastId: selectedId as number },
    { skip: !user?.restaurantId || !selectedId },
  );

  if (loading) {
    return (
      <div className="space-y-2">
        <Panel title="Average Accuracy" icon={PresentationChartLineIcon}>
          <SkeletonRows count={3} />
        </Panel>
      </div>
    );
  }

  const hasAccuracy = accuracyReport && accuracyReport.completedForecastCount > 0;

  return (
    <div className="space-y-2">
      <Panel
        title="Average Accuracy"
        icon={PresentationChartLineIcon}
        trailing={
          hasAccuracy ? (
            <Tally>
              {accuracyReport.completedForecastCount} completed forecast
              {accuracyReport.completedForecastCount === 1 ? "" : "s"}
            </Tally>
          ) : undefined
        }
      >
        {!hasAccuracy ? (
          <EmptyState title="No completed forecasts yet — accuracy becomes available once a forecasted period ends and real actuals exist." />
        ) : (
          <div className="grid grid-cols-2 divide-x divide-y divide-gray-100 sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
            {accuracyReport.kpiAccuracy.map((k: any) => (
              <div key={k.key} className="px-3 py-2">
                <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                  {k.label}
                </p>
                <p
                  className={`mt-0.5 text-[16px] font-bold leading-tight tabular-nums ${accuracyTone(k.averageAccuracyPercentage)}`}
                >
                  {k.averageAccuracyPercentage.toFixed(1)}%
                </p>
                <p className="text-[10px] tabular-nums text-gray-400">
                  {k.sampleSize} sample{k.sampleSize === 1 ? "" : "s"}
                </p>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {snapshots.length === 0 ? (
        <Panel title="Forecast History" icon={ClockIcon}>
          <EmptyState title="No forecasts have been saved for this scope yet." />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 gap-2 xl:grid-cols-3">
          <Panel
            title="Forecast History"
            icon={ClockIcon}
            trailing={<Tally>{snapshots.length}</Tally>}
            className="xl:col-span-1"
          >
            <div className="max-h-[420px] divide-y divide-gray-100 overflow-y-auto">
              {snapshots.map((s) => {
                const active = selectedId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedId(s.id)}
                    aria-current={active ? "true" : undefined}
                    className={`flex w-full items-center gap-2 px-3 py-1.5 text-left transition ${
                      active ? "bg-[#b10000]/5" : "hover:bg-gray-50/70"
                    }`}
                  >
                    <span
                      className={`h-3.5 w-0.5 shrink-0 ${active ? "bg-[#b10000]" : "bg-transparent"}`}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block text-[11px] font-semibold ${active ? "text-[#b10000]" : "text-gray-900"}`}
                      >
                        {PERIOD_LABELS[s.periodType] || s.periodType}
                      </span>
                      <span className="block text-[10px] tabular-nums text-gray-400">
                        {localDateStr(s.targetStartDate)} → {localDateStr(s.targetEndDate)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </Panel>

          <div className="xl:col-span-2">
            {comparison ? (
              <Panel
                title={`${localDateStr(comparison.targetStartDate)} → ${localDateStr(comparison.targetEndDate)}`}
                trailing={
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wide ${comparison.isComplete ? "text-emerald-700" : "text-gray-500"}`}
                  >
                    {comparison.isComplete ? "Completed" : "In Progress"}
                  </span>
                }
              >
                <div className="overflow-x-auto">
                  <MobileTableCards>
                    <table className="w-full min-w-[30rem] text-[11px]">
                      <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                        <tr>
                          <th className="px-3 py-1.5 text-left">KPI</th>
                          <th className="px-3 py-1.5 text-right">Forecast</th>
                          <th className="px-3 py-1.5 text-right">Actual</th>
                          <th className="px-3 py-1.5 text-right">Variance</th>
                          <th className="px-3 py-1.5 text-right">Accuracy</th>
                        </tr>
                      </thead>
                      <tbody>
                        {comparison.rows.map((r: any) => (
                          <tr
                            key={r.key}
                            className="border-t border-gray-100 transition-colors hover:bg-gray-50/70"
                          >
                            <td className="px-3 py-1.5 font-semibold text-gray-800">{r.label}</td>
                            <td className="px-3 py-1.5 text-right tabular-nums text-gray-500">
                              {fmtCategoryValue(r.forecast, r.unit)}
                            </td>
                            <td className="px-3 py-1.5 text-right font-bold tabular-nums text-gray-900">
                              {r.actual != null ? fmtCategoryValue(r.actual, r.unit) : "Pending"}
                            </td>
                            <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                              {r.variancePercentage != null
                                ? `${r.variancePercentage.toFixed(1)}%`
                                : "—"}
                            </td>
                            <td
                              className={`px-3 py-1.5 text-right font-bold tabular-nums ${r.accuracyPercentage != null ? accuracyTone(r.accuracyPercentage) : "text-gray-400"}`}
                            >
                              {r.accuracyPercentage != null
                                ? `${r.accuracyPercentage.toFixed(1)}%`
                                : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </MobileTableCards>
                </div>
              </Panel>
            ) : (
              <Panel title="Forecast vs Actual">
                <EmptyState title="Pick a forecast on the left to compare it against actuals." />
              </Panel>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
