import { useEffect, useMemo, useState } from "react";
import { useAppSelector } from "@/store";
import { useGetBudgetsQuery, useGetBudgetVarianceQuery } from "@/store/api/budgetsApi";
import {
  BUDGET_CATEGORIES,
  BUDGET_CATEGORY_GROUPS,
  fmtCategoryValue,
  fmtSignedPercentage,
  signedText,
  varianceStatusOf,
} from "./budgetCategories";
import { AchievementBar, VarianceStatusLabel } from "./budgetUi";
import BudgetCharts from "./BudgetCharts";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, Skeleton, Tally } from "@/components/common/dashboardUi";
import {
  CheckCircleIcon,
  ExclamationTriangleIcon,
  TableCellsIcon,
} from "@heroicons/react/24/outline";

const WIDGET_CATEGORIES = ["revenue", "foodCost", "labour", "ebitda", "netProfit"];

/** Category order for the variance table, so it can be grouped like the budget grid. */
const CATEGORY_GROUP = new Map(BUDGET_CATEGORIES.map((c) => [c.key, c.group]));

export default function OverviewTab({
  period,
  customFrom,
  customTo,
}: {
  period: string;
  customFrom: string;
  customTo: string;
}) {
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);
  const restaurantId = user?.restaurantId as number;

  const [selectedBudgetId, setSelectedBudgetId] = useState<number | null>(null);

  const { data: budgets = [] } = useGetBudgetsQuery(
    { restaurantId, status: "PUBLISHED" },
    { skip: !user?.restaurantId },
  );

  const rangeReady = period !== "custom" || Boolean(customFrom && customTo);
  const { data: variance, isFetching: loading } = useGetBudgetVarianceQuery(
    { restaurantId, budgetId: selectedBudgetId as number, period, from: customFrom, to: customTo },
    { skip: !selectedBudgetId || !user?.restaurantId || !rangeReady },
  );

  // Prefer a published budget matching the currently selected branch, else
  // restaurant-wide, else the first.
  useEffect(() => {
    const preferred =
      budgets.find((b) => b.branchId === selectedBranch?.id) ||
      budgets.find((b) => b.branchId === null) ||
      budgets[0];
    setSelectedBudgetId(preferred?.id ?? null);
  }, [budgets, selectedBranch?.id]);

  const rowsByCategory = useMemo(() => {
    const map = new Map<string, any>();
    (variance?.rows || []).forEach((r: any) => map.set(r.category, r));
    return map;
  }, [variance]);

  const alerts = useMemo(
    () => (variance?.rows || []).filter((r: any) => r.status === "critical" || r.status === "warning"),
    [variance],
  );

  if (budgets.length === 0) {
    return (
      <Panel title="Budget vs Actual">
        <EmptyState title="No published budgets yet — publish one under the Budgets tab to track performance here." />
      </Panel>
    );
  }

  return (
    <div className="space-y-2">
      {/* BUDGET PICKER */}
      <div className="flex flex-wrap items-center gap-2 border border-gray-200 bg-white px-3 py-2">
        <label className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Budget</label>
        <select
          value={selectedBudgetId ?? ""}
          onChange={(e) => setSelectedBudgetId(Number(e.target.value))}
          aria-label="Budget"
          className="rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-700 outline-none focus:border-[#b10000]"
        >
          {budgets.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.branch?.name || "Restaurant-wide"})
            </option>
          ))}
        </select>
      </div>

      {loading && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-20 " />
            ))}
          </div>
          <Skeleton className="h-56 w-full " />
        </div>
      )}

      {!loading && variance && (
        <>
          {/* HEADLINE CATEGORIES */}
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
            {WIDGET_CATEGORIES.map((catKey) => {
              const row = rowsByCategory.get(catKey);
              if (!row) return null;
              const style = varianceStatusOf(row.status);
              return (
                <div key={catKey} className="border border-gray-200 bg-white px-2.5 py-2">
                  <div className="flex items-start justify-between gap-1">
                    <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                      {row.label}
                    </p>
                    <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} />
                  </div>

                  <p className="mt-1 text-[17px] font-bold leading-tight tracking-tight tabular-nums text-gray-900">
                    {fmtCategoryValue(row.actual, row.unit)}
                  </p>
                  <p className="text-[10px] tabular-nums text-gray-400">
                    budget {fmtCategoryValue(row.budget, row.unit)}
                  </p>

                  <div className="mt-1 flex items-center justify-between gap-1">
                    <span
                      className={`text-[11px] font-semibold tabular-nums ${signedText(row.variancePercentage)}`}
                    >
                      {fmtSignedPercentage(row.variancePercentage)}
                    </span>
                    <span className="text-[10px] tabular-nums text-gray-400">
                      {row.achievementPercentage != null
                        ? `${row.achievementPercentage.toFixed(0)}%`
                        : "—"}
                    </span>
                  </div>

                  <AchievementBar percentage={row.achievementPercentage} />
                </div>
              );
            })}
          </div>

          {/* ALERTS */}
          {alerts.length > 0 ? (
            <Panel
              title="Attention Needed"
              icon={ExclamationTriangleIcon}
              iconClass="text-amber-500"
              trailing={<Tally>{alerts.length}</Tally>}
            >
              <div className="divide-y divide-gray-100">
                {alerts.map((r: any) => {
                  const style = varianceStatusOf(r.status);
                  return (
                    <div
                      key={r.category}
                      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 transition-colors hover:bg-gray-50/70"
                    >
                      <span className="flex items-center gap-1.5">
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} />
                        <span className="text-[12px] font-semibold text-gray-900">{r.label}</span>
                      </span>
                      <span className="text-[11px] tabular-nums text-gray-600">
                        {fmtCategoryValue(r.actual, r.unit)} vs budget{" "}
                        {fmtCategoryValue(r.budget, r.unit)}
                        <span className={`ml-2 font-semibold ${style.text}`}>
                          {r.achievementPercentage != null
                            ? `${r.achievementPercentage.toFixed(0)}% achieved`
                            : "no data"}
                        </span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </Panel>
          ) : (
            <p className="flex items-center gap-1.5 border border-gray-200 bg-white px-3 py-2 text-[11px] font-semibold text-emerald-700">
              <CheckCircleIcon className="h-3.5 w-3.5" />
              All tracked categories are on track for this period.
            </p>
          )}

          <BudgetCharts budget={budgets.find((b) => b.id === selectedBudgetId)} />

          {/* FULL VARIANCE TABLE — grouped like the budget grid it mirrors. */}
          <Panel
            title="All Categories"
            icon={TableCellsIcon}
            trailing={<Tally>{(variance.rows || []).length}</Tally>}
          >
            <div className="overflow-x-auto">
              <MobileTableCards>
                <table className="w-full min-w-[34rem] text-[11px]">
                  <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                    <tr>
                      <th className="px-3 py-1.5 text-left">Category</th>
                      <th className="px-3 py-1.5 text-right">Budget</th>
                      <th className="px-3 py-1.5 text-right">Actual</th>
                      <th className="px-3 py-1.5 text-right">Variance</th>
                      <th className="px-3 py-1.5 text-right">Variance %</th>
                      <th className="w-28 px-3 py-1.5 text-left">Achievement</th>
                      <th className="px-3 py-1.5 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {BUDGET_CATEGORY_GROUPS.map((group) => {
                      const groupRows = (variance.rows || []).filter(
                        (r: any) => CATEGORY_GROUP.get(r.category) === group,
                      );
                      if (groupRows.length === 0) return null;

                      return [
                        <tr key={group} className="border-t border-gray-200 bg-gray-50/70">
                          <td
                            colSpan={7}
                            className="px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-gray-500"
                          >
                            {group}
                          </td>
                        </tr>,
                        ...groupRows.map((r: any) => (
                          <tr
                            key={r.category}
                            className="border-t border-gray-100 transition-colors hover:bg-gray-50/70"
                          >
                            <td className="px-3 py-1.5 font-semibold text-gray-800">{r.label}</td>
                            <td className="px-3 py-1.5 text-right tabular-nums text-gray-500">
                              {fmtCategoryValue(r.budget, r.unit)}
                            </td>
                            <td className="px-3 py-1.5 text-right font-bold tabular-nums text-gray-900">
                              {fmtCategoryValue(r.actual, r.unit)}
                            </td>
                            <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                              {r.variance != null ? fmtCategoryValue(r.variance, r.unit) : "—"}
                            </td>
                            <td
                              className={`px-3 py-1.5 text-right font-semibold tabular-nums ${signedText(r.variancePercentage)}`}
                            >
                              {fmtSignedPercentage(r.variancePercentage)}
                            </td>
                            <td className="px-3 py-1.5">
                              <AchievementBar percentage={r.achievementPercentage} />
                            </td>
                            <td className="px-3 py-1.5">
                              <VarianceStatusLabel status={r.status} />
                            </td>
                          </tr>
                        )),
                      ];
                    })}
                  </tbody>
                </table>
              </MobileTableCards>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
