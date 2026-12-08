import { useEffect, useMemo, useState } from "react";
import { useAppSelector } from "@/store";
import { useGetScenariosQuery, useGetWhatIfBatchQuery } from "@/store/api/scenariosApi";
import { useGetBudgetsQuery, useGetBudgetVarianceQuery } from "@/store/api/budgetsApi";
import { fmtCategoryValue, SCENARIO_KPI_GROUPS, SCENARIO_KPIS } from "./scenarioCategories";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, SkeletonRows } from "@/components/common/dashboardUi";
import { ScaleIcon } from "@heroicons/react/24/outline";

// KPI keys BUDGET_CATEGORIES also tracks (dineink-backend/budget.types.ts) —
// only these can show a "Budget" column; everything else (e.g. Prime Cost %,
// Break-even) simply reads "—" for Budget, same as Budget's own "no-data" rows.
const BUDGET_COMPARABLE_KEYS = new Set([
  "revenue", "orders", "avgOrderValue", "foodCost", "foodCostPercentage", "primeCost",
  "labour", "labourPercentage", "rent", "utilities", "operatingExpenses", "ebitda", "netProfit", "cashFlow",
]);

const MAX_SELECTED_SCENARIOS = 4;

export default function ComparisonTab({
  scopeBranchId,
  period,
}: {
  scopeBranchId: string;
  period: string;
}) {
  const { user } = useAppSelector((s) => s.auth);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const restaurantId = user?.restaurantId as number;
  const branchId = scopeBranchId === "restaurant" ? null : Number(scopeBranchId);

  const { data: scenarios = [] } = useGetScenariosQuery(
    { restaurantId, branchId, activeOnly: true },
    { skip: !user?.restaurantId },
  );

  // One cache entry for the whole selected set — a hook cannot be called once
  // per id, so the fan-out lives in the endpoint (see getWhatIfBatch).
  const { data: results = {}, isFetching: loading } = useGetWhatIfBatchQuery(
    { restaurantId, scenarioIds: selectedIds, period },
    { skip: !user?.restaurantId || selectedIds.length === 0 },
  );

  // Pre-select up to the max so the table isn't empty on first load, without
  // silently dropping scenarios beyond the cap — the rest are just left
  // unselected, still pickable via the chips below.
  useEffect(() => {
    setSelectedIds(scenarios.slice(0, MAX_SELECTED_SCENARIOS).map((s) => s.id));
  }, [scenarios]);

  // The optional Budget column, now on the budgets slice — this was the call
  // deliberately left on fetch when the scenarios module was migrated, because
  // it belongs to a different module.
  const { data: publishedBudgets = [] } = useGetBudgetsQuery(
    { restaurantId, branchId, status: "PUBLISHED" },
    { skip: !user?.restaurantId || selectedIds.length === 0 },
  );

  const budget = branchId
    ? publishedBudgets.find((b) => b.branchId === branchId)
    : publishedBudgets.find((b) => b.branchId === null) || publishedBudgets[0];

  const { data: budgetVariance } = useGetBudgetVarianceQuery(
    { restaurantId, budgetId: budget?.id as number, period },
    { skip: !budget?.id },
  );

  // No published budget for this scope is an ordinary state, not a failure —
  // the column simply does not render.
  const budgetColumn = useMemo(() => {
    if (!budgetVariance?.rows) return null;
    const byCategory: Record<string, number | null> = {};
    budgetVariance.rows.forEach((r) => { byCategory[r.category] = r.budget; });
    return byCategory;
  }, [budgetVariance]);

  const toggleScenario = (id: number) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= MAX_SELECTED_SCENARIOS) return prev; // cap reached — ignore until one is deselected
      return [...prev, id];
    });
  };

  // Every selected scenario's what-if call resolves against the SAME real
  // actuals for this scope/period, so `baseline` is identical across all of
  // them — read it from whichever result came back first instead of a
  // separate "actuals" call.
  const actualByKpi = useMemo(() => {
    const first = Object.values(results)[0];
    const map = new Map<string, number | null>();
    (first?.kpis || []).forEach((k: any) => map.set(k.key, k.baseline));
    return map;
  }, [results]);

  const cellHighlight = (value: number | null, actual: number | null, higherIsBetter: boolean) => {
    if (value === null || actual === null || value === actual) return "text-gray-600";
    const better = higherIsBetter ? value > actual : value < actual;
    return better ? "font-semibold text-emerald-700" : "font-semibold text-red-700";
  };

  const columnCount = 2 + (budgetColumn ? 1 : 0) + selectedIds.length;

  return (
    <div className="space-y-2">
      {/* SCENARIO PICKER */}
      <div className="flex flex-wrap items-center gap-1">
        {scenarios.map((s) => {
          const selected = selectedIds.includes(s.id);
          const disabled = !selected && selectedIds.length >= MAX_SELECTED_SCENARIOS;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => toggleScenario(s.id)}
              disabled={disabled}
              title={disabled ? `Up to ${MAX_SELECTED_SCENARIOS} scenarios can be compared at once — deselect one first` : undefined}
              className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition disabled:cursor-not-allowed ${
                selected
                  ? "border-[#b10000] bg-[#b10000] text-white"
                  : disabled
                    ? "border-gray-100 bg-gray-50 text-gray-300"
                    : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
              }`}
            >
              {s.name}
            </button>
          );
        })}
        <span className="ml-1 text-[10px] font-semibold text-gray-400">
          {selectedIds.length}/{MAX_SELECTED_SCENARIOS}
        </span>
      </div>

      <Panel title="Actual vs Budget vs Scenarios" icon={ScaleIcon}>
        {loading && <SkeletonRows count={6} />}

        {!loading && selectedIds.length === 0 && (
          <EmptyState title="Select at least one scenario above to compare." />
        )}

        {!loading && selectedIds.length > 0 && (
          <div className="overflow-x-auto">
            <MobileTableCards>
              <table className="w-full text-[11px]">
                <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-3 py-1.5 text-left">KPI</th>
                    <th className="px-3 py-1.5 text-right">Actual</th>
                    {budgetColumn && <th className="px-3 py-1.5 text-right">Budget</th>}
                    {selectedIds.map((id) => (
                      <th key={id} className="px-3 py-1.5 text-right">
                        {scenarios.find((s) => s.id === id)?.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {SCENARIO_KPI_GROUPS.map((group) => {
                    const defs = SCENARIO_KPIS.filter((def) => {
                      if (def.group !== group) return false;
                      const actual = actualByKpi.get(def.key) ?? null;
                      return (
                        actual !== null ||
                        selectedIds.some(
                          (id) => results[id]?.kpis?.find((k: any) => k.key === def.key)?.projected,
                        )
                      );
                    });
                    if (defs.length === 0) return null;

                    return [
                      <tr key={group} className="border-t border-gray-200 bg-gray-50/70">
                        <td
                          colSpan={columnCount}
                          className="px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-gray-500"
                        >
                          {group}
                        </td>
                      </tr>,
                      ...defs.map((def) => {
                        const actual = actualByKpi.get(def.key) ?? null;
                        return (
                          <tr
                            key={def.key}
                            className="border-t border-gray-100 transition-colors hover:bg-gray-50/70"
                          >
                            <td className="px-3 py-1.5 font-semibold text-gray-800">{def.label}</td>
                            <td className="px-3 py-1.5 text-right font-bold tabular-nums text-gray-900">
                              {fmtCategoryValue(actual, def.unit)}
                            </td>
                            {budgetColumn && (
                              <td className="px-3 py-1.5 text-right tabular-nums text-gray-500">
                                {BUDGET_COMPARABLE_KEYS.has(def.key) && budgetColumn[def.key] != null
                                  ? fmtCategoryValue(budgetColumn[def.key], def.unit)
                                  : "—"}
                              </td>
                            )}
                            {selectedIds.map((id) => {
                              const row = results[id]?.kpis?.find((k: any) => k.key === def.key);
                              return (
                                <td
                                  key={id}
                                  className={`px-3 py-1.5 text-right tabular-nums ${cellHighlight(row?.projected ?? null, actual, row?.higherIsBetter ?? true)}`}
                                >
                                  {fmtCategoryValue(row?.projected ?? null, def.unit)}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      }),
                    ];
                  })}
                </tbody>
              </table>
            </MobileTableCards>
          </div>
        )}
      </Panel>
    </div>
  );
}
