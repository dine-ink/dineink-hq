import { useEffect, useState } from "react";
import { useAppSelector } from "@/store";
import {
  useGetExecutiveAlertsQuery,
  useGetExecutiveOverviewQuery,
  useGetExecutivePreferencesQuery,
  useGetHealthScoreQuery,
  useSaveExecutivePreferencesMutation,
} from "@/store/api/executiveApi";
import { ALL_KPI_LABELS, fmtCategoryValue, statusOf, WIDGET_KPIS } from "./executiveCategories";
import { AlertRow, StatusLabel, TrendDelta } from "./executiveUi";
import { EmptyState, Panel, ScoreBar, Skeleton, Tally } from "@/components/common/dashboardUi";
import MobileTableCards from "@/components/common/MobileTableCards";
import {
  BellAlertIcon,
  Cog6ToothIcon,
  EyeIcon,
  EyeSlashIcon,
  HeartIcon,
  TableCellsIcon,
} from "@heroicons/react/24/outline";

export default function OverviewTab({
  scope,
  period,
}: {
  scope: "branch" | "restaurant";
  period: string;
}) {
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);

  const [showCustomize, setShowCustomize] = useState(false);
  const [pinnedKpis, setPinnedKpis] = useState<string[]>(WIDGET_KPIS);

  const restaurantId = user?.restaurantId as number;
  const skip = !user?.restaurantId;
  const execScope = {
    restaurantId,
    branchId: scope === "branch" ? selectedBranch?.id : null,
    period,
  };

  const overviewQuery = useGetExecutiveOverviewQuery(execScope, { skip });
  const healthQuery = useGetHealthScoreQuery(execScope, { skip });
  const alertsQuery = useGetExecutiveAlertsQuery(execScope, { skip });
  const { data: preferences } = useGetExecutivePreferencesQuery({ restaurantId }, { skip });
  const [savePreferencesMutation] = useSaveExecutivePreferencesMutation();

  const overview = overviewQuery.data;
  const health = healthQuery.data;
  const alerts: any[] = alertsQuery.data ?? [];
  const loading = overviewQuery.isFetching || healthQuery.isFetching || alertsQuery.isFetching;

  // Applies the saved layout once it arrives. Local state after that, because
  // the person edits it directly. The period preference lives on the dashboard,
  // which owns that control.
  useEffect(() => {
    if (preferences?.pinnedKpis) setPinnedKpis(preferences.pinnedKpis);
  }, [preferences]);

  /**
   * These saves are optimistic — the pin or reorder is applied on screen first
   * and persisted after. When the save failed, nothing happened at all: the new
   * layout stayed on screen and quietly reverted on the next page load, which
   * reads as the app forgetting the setting rather than as a failure.
   *
   * `rollback` puts the UI back instead. An alert on every pin click would be
   * disproportionate for a layout preference; the pin visibly snapping back is
   * the feedback, and the real reason goes to the console for diagnosis.
   */
  const savePreferences = async (next: { pinnedKpis: string[] }, rollback: () => void) => {
    if (!user?.restaurantId) return;
    try {
      // `.unwrap()` is what makes a rejected save throw — without it the
      // promise resolves either way and the rollback below never runs.
      await savePreferencesMutation({ restaurantId, ...next }).unwrap();
    } catch (error) {
      console.error("[executive] could not save dashboard preferences:", error);
      rollback();
    }
  };

  const togglePin = (key: string) => {
    const previous = pinnedKpis;
    const next = pinnedKpis.includes(key)
      ? pinnedKpis.filter((k) => k !== key)
      : [...pinnedKpis, key];
    setPinnedKpis(next);
    savePreferences({ pinnedKpis: next }, () => setPinnedKpis(previous));
  };

  const moveKpi = (index: number, direction: -1 | 1) => {
    const previous = pinnedKpis;
    const next = [...pinnedKpis];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setPinnedKpis(next);
    savePreferences({ pinnedKpis: next }, () => setPinnedKpis(previous));
  };

  if (loading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-11 w-full " />
        <Skeleton className="h-16 w-full " />
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-20 " />
          ))}
        </div>
        <Skeleton className="h-64 w-full " />
      </div>
    );
  }

  if (!overview) {
    return (
      <Panel title="Overview">
        <EmptyState title="No executive data for this scope and period yet." />
      </Panel>
    );
  }

  const kpisByKey = Object.fromEntries(overview.kpis.map((k: any) => [k.key, k]));
  const healthStyle = health ? statusOf(health.status) : statusOf("no-data");
  const unpinned = Object.keys(ALL_KPI_LABELS).filter((k) => !pinnedKpis.includes(k));

  return (
    <div className="space-y-2">
      {/* HEALTH — one row, then the category breakdown as a divided strip. */}
      {health && (
        <Panel
          title="Business Health"
          icon={HeartIcon}
          iconClass={healthStyle.text}
          trailing={
            <button
              type="button"
              onClick={() => setShowCustomize((v) => !v)}
              className="inline-flex items-center gap-1 rounded border border-gray-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-gray-600 transition hover:bg-gray-50"
            >
              <Cog6ToothIcon className="h-3 w-3" />
              {showCustomize ? "Done" : "Customize"}
            </button>
          }
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-gray-100 px-3 py-2">
            <div className="flex items-baseline gap-2">
              <span className={`text-[20px] font-bold leading-none tabular-nums ${healthStyle.text}`}>
                {health.overall}
              </span>
              <span className="text-[11px] text-gray-400">/100</span>
              <StatusLabel status={health.status} />
            </div>
            <ScoreBar
              score={health.overall}
              tone={healthStyle.tone}
              showValue={false}
              className="min-w-[140px] max-w-[280px] flex-1"
            />
          </div>

          <div className="grid grid-cols-2 divide-x divide-y divide-gray-100 sm:grid-cols-3 lg:grid-cols-5 lg:divide-y-0">
            {health.categories.map((c: any) => {
              const style = statusOf(c.status);
              return (
                <div key={c.key} className="px-3 py-2">
                  <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                    {c.label}
                  </p>
                  <p className={`mt-0.5 text-[15px] font-bold tabular-nums ${style.text}`}>
                    {c.clampedScore != null ? c.clampedScore.toFixed(0) : "—"}
                  </p>
                </div>
              );
            })}
          </div>

          {health.suggestions?.length > 0 && (
            <ul className="divide-y divide-gray-100 border-t border-gray-100">
              {health.suggestions.map((s: string, i: number) => (
                <li key={i} className="px-3 py-1.5 text-[11px] leading-relaxed text-gray-600">
                  {s}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {/* CUSTOMIZE */}
      {showCustomize && (
        <Panel title="Pinned KPI cards" icon={Cog6ToothIcon}>
          <ul className="divide-y divide-gray-100">
            {pinnedKpis.map((key, i) => (
              <li key={key} className="flex items-center gap-2 px-3 py-1.5">
                <span className="flex-1 truncate text-[11px] font-medium text-gray-700">
                  {ALL_KPI_LABELS[key] || key}
                </span>
                <button
                  type="button"
                  onClick={() => moveKpi(i, -1)}
                  aria-label={`Move ${ALL_KPI_LABELS[key] || key} up`}
                  className="rounded px-1.5 text-[11px] text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => moveKpi(i, 1)}
                  aria-label={`Move ${ALL_KPI_LABELS[key] || key} down`}
                  className="rounded px-1.5 text-[11px] text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => togglePin(key)}
                  aria-label={`Hide ${ALL_KPI_LABELS[key] || key}`}
                  className="rounded p-0.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
                >
                  <EyeSlashIcon className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>

          {unpinned.length > 0 && (
            <div className="flex flex-wrap gap-1 border-t border-gray-100 px-3 py-2">
              <span className="mr-1 text-[10px] font-bold uppercase tracking-wide text-gray-400">
                Add
              </span>
              {unpinned.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => togglePin(k)}
                  className="inline-flex items-center gap-1 rounded border border-gray-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-gray-600 transition hover:bg-gray-50"
                >
                  <EyeIcon className="h-3 w-3" /> {ALL_KPI_LABELS[k]}
                </button>
              ))}
            </div>
          )}
        </Panel>
      )}

      {/* ALERTS */}
      {alerts.length > 0 && (
        <Panel
          title="Alert Center"
          icon={BellAlertIcon}
          iconClass="text-[#b10000]"
          trailing={<Tally>{alerts.length}</Tally>}
        >
          <div className="divide-y divide-gray-100">
            {alerts.map((a, i) => (
              <AlertRow key={i} alert={a} />
            ))}
          </div>
        </Panel>
      )}

      {/* PINNED KPI CARDS */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        {pinnedKpis.map((key) => {
          const row = kpisByKey[key];
          if (!row) return null;
          const style = statusOf(row.status);
          return (
            <div key={key} className="border border-gray-200 bg-white px-2.5 py-2">
              <div className="flex items-start justify-between gap-1">
                <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                  {row.label}
                </p>
                <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} />
              </div>

              <p className="mt-1 text-[17px] font-bold leading-tight tracking-tight tabular-nums text-gray-900">
                {fmtCategoryValue(row.current, row.unit)}
              </p>

              <div className="mt-1 flex items-center justify-between gap-1">
                <TrendDelta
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

              {row.achievementPercentage != null && (
                <ScoreBar
                  score={row.achievementPercentage}
                  tone={style.tone}
                  showValue={false}
                  className="mt-1.5"
                />
              )}
            </div>
          );
        })}
      </div>

      {/* FULL KPI TABLE */}
      <Panel
        title="All KPIs"
        icon={TableCellsIcon}
        trailing={<Tally>{overview.kpis.length}</Tally>}
      >
        {overview.kpis.length === 0 ? (
          <EmptyState title="No KPIs computed for this scope." />
        ) : (
          <div className="overflow-x-auto">
            <MobileTableCards>
              <table className="w-full text-[11px]">
                <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-3 py-1.5 text-left">KPI</th>
                    <th className="px-3 py-1.5 text-right">Current</th>
                    <th className="px-3 py-1.5 text-right">Target</th>
                    <th className="px-3 py-1.5 text-right">Previous</th>
                    <th className="px-3 py-1.5 text-right">Achievement</th>
                    <th className="px-3 py-1.5 text-right">Trend</th>
                    <th className="px-3 py-1.5 text-left">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.kpis.map((row: any) => (
                    <tr
                      key={row.key}
                      className="border-t border-gray-100 transition-colors hover:bg-gray-50/70"
                    >
                      <td className="px-3 py-1.5 font-semibold text-gray-800">{row.label}</td>
                      <td className="px-3 py-1.5 text-right font-bold tabular-nums text-gray-900">
                        {fmtCategoryValue(row.current, row.unit)}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                        {row.target != null ? fmtCategoryValue(row.target, row.unit) : "—"}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                        {row.previousPeriod != null
                          ? fmtCategoryValue(row.previousPeriod, row.unit)
                          : "—"}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                        {row.achievementPercentage != null
                          ? `${row.achievementPercentage.toFixed(0)}%`
                          : "—"}
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        <TrendDelta
                          direction={row.trendDirection}
                          higherIsBetter={row.higherIsBetter}
                          variancePercentage={row.variancePercentage}
                        />
                      </td>
                      <td className="px-3 py-1.5">
                        <StatusLabel status={row.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </MobileTableCards>
          </div>
        )}
      </Panel>
    </div>
  );
}
