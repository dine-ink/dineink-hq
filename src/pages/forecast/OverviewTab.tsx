import { useMemo } from "react";
import { useAppSelector } from "@/store";
import { useGenerateForecastQuery } from "@/store/api/forecastApi";
import {
  fmtCategoryValue,
  fmtSignedPercentage,
  FORECAST_KPI_GROUPS,
  FORECAST_KPIS,
  PERIOD_OPTIONS,
  signedText,
  WIDGET_KPIS,
} from "./forecastCategories";
import { AlertRow, ForecastProvenance, VarianceDelta } from "./forecastUi";
import ForecastCharts from "./ForecastCharts";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, Skeleton, Tally } from "@/components/common/dashboardUi";
import { BellAlertIcon, CheckCircleIcon, TableCellsIcon } from "@heroicons/react/24/outline";

export default function OverviewTab({
  scope,
  period,
  model,
}: {
  scope: "branch" | "restaurant";
  period: string;
  model: string;
}) {
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);

  // Reports runs this same query. Cached, so switching between the two tabs no
  // longer re-runs the model on the server for parameters it already has.
  const {
    data: forecast,
    isFetching: loading,
    isError,
  } = useGenerateForecastQuery(
    {
      restaurantId: user?.restaurantId as number,
      branchId: scope === "branch" ? selectedBranch?.id : undefined,
      period,
      model,
    },
    { skip: !user?.restaurantId },
  );

  const kpisByKey = useMemo(() => {
    const map = new Map<string, any>();
    (forecast?.kpis || []).forEach((k: any) => map.set(k.key, k));
    return map;
  }, [forecast]);

  const periodLabel = PERIOD_OPTIONS.find((p) => p.key === period)?.label;

  if (loading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-10 w-full " />
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-20 " />
          ))}
        </div>
        <Skeleton className="h-56 w-full " />
      </div>
    );
  }

  if (isError) {
    return (
      <p className="border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
        Could not generate a forecast just now. Check the connection and try again.
      </p>
    );
  }

  if (!forecast) {
    return (
      <Panel title="Forecast">
        <EmptyState title="No forecast available for this scope and period." />
      </Panel>
    );
  }

  const alerts: any[] = forecast.alerts ?? [];

  return (
    <div className="space-y-2">
      <ForecastProvenance
        confidence={forecast.overallConfidence}
        modelUsed={forecast.modelUsed}
        historicalPeriodsUsed={forecast.historicalPeriodsUsed}
        reasons={forecast.confidenceReasons ?? []}
      />

      {/* ALERTS */}
      {alerts.length > 0 ? (
        <Panel
          title="Upcoming Risks & Signals"
          icon={BellAlertIcon}
          iconClass="text-[#b10000]"
          trailing={<Tally>{alerts.length}</Tally>}
        >
          <div className="divide-y divide-gray-100">
            {alerts.map((a: any, i: number) => (
              <AlertRow key={i} alert={a} />
            ))}
          </div>
        </Panel>
      ) : (
        <p className="flex items-center gap-1.5 border border-gray-200 bg-white px-3 py-2 text-[11px] font-semibold text-emerald-700">
          <CheckCircleIcon className="h-3.5 w-3.5" />
          No risks detected for {periodLabel?.toLowerCase()}.
        </p>
      )}

      {/* HEADLINE KPIs */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        {WIDGET_KPIS.map((key) => {
          const row = kpisByKey.get(key);
          if (!row) return null;
          return (
            <div key={key} className="border border-gray-200 bg-white px-2.5 py-2">
              <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                {row.label}
              </p>
              <p className="mt-1 text-[17px] font-bold leading-tight tracking-tight tabular-nums text-gray-900">
                {fmtCategoryValue(row.predicted, row.unit)}
              </p>
              <p className="text-[10px] tabular-nums text-gray-400">
                was {fmtCategoryValue(row.baseline, row.unit)}
              </p>
              <div className="mt-1 flex items-center justify-between gap-1">
                <VarianceDelta
                  direction={row.trendDirection}
                  higherIsBetter={row.higherIsBetter}
                  variancePercentage={row.variancePercentage}
                />
                <span className="text-[10px] tabular-nums text-gray-400">
                  {row.achievementPercentage != null
                    ? `${row.achievementPercentage.toFixed(0)}%`
                    : "—"}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <ForecastCharts kpis={forecast.kpis} />

      {/* FULL KPI TABLE — grouped, because twenty-three flat rows is a wall. */}
      <Panel title="All Forecast KPIs" icon={TableCellsIcon}>
        <div className="overflow-x-auto">
          <MobileTableCards>
            <table className="w-full min-w-[32rem] text-[11px]">
              <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-3 py-1.5 text-left">KPI</th>
                  <th className="px-3 py-1.5 text-right">Last Period</th>
                  <th className="px-3 py-1.5 text-right">Forecast</th>
                  <th className="px-3 py-1.5 text-right">Variance</th>
                  <th className="px-3 py-1.5 text-right">Achievement</th>
                </tr>
              </thead>
              <tbody>
                {FORECAST_KPI_GROUPS.map((group) => {
                  const defs = FORECAST_KPIS.filter(
                    (d) => d.group === group && kpisByKey.has(d.key),
                  );
                  if (defs.length === 0) return null;

                  return [
                    <tr key={group} className="border-t border-gray-200 bg-gray-50/70">
                      <td
                        colSpan={5}
                        className="px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-gray-500"
                      >
                        {group}
                      </td>
                    </tr>,
                    ...defs.map((def) => {
                      const row = kpisByKey.get(def.key);
                      return (
                        <tr
                          key={def.key}
                          className="border-t border-gray-100 transition-colors hover:bg-gray-50/70"
                        >
                          <td className="px-3 py-1.5 font-semibold text-gray-800">{def.label}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-gray-500">
                            {fmtCategoryValue(row.baseline, row.unit)}
                          </td>
                          <td className="px-3 py-1.5 text-right font-bold tabular-nums text-gray-900">
                            {fmtCategoryValue(row.predicted, row.unit)}
                          </td>
                          <td
                            className={`px-3 py-1.5 text-right font-semibold tabular-nums ${signedText(row.variancePercentage)}`}
                          >
                            {fmtSignedPercentage(row.variancePercentage)}
                          </td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                            {row.achievementPercentage != null
                              ? `${row.achievementPercentage.toFixed(0)}%`
                              : "—"}
                          </td>
                        </tr>
                      );
                    }),
                  ];
                })}
              </tbody>
            </table>
          </MobileTableCards>
        </div>
      </Panel>
    </div>
  );
}
