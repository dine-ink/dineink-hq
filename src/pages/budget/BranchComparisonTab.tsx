import { useMemo } from "react";
import { useAppSelector } from "@/store";
import { useGetBudgetsQuery, useGetBudgetVarianceBatchQuery } from "@/store/api/budgetsApi";
import { fmtCategoryValue } from "./budgetCategories";
import { AchievementBar } from "./budgetUi";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, SkeletonRows, Tally } from "@/components/common/dashboardUi";
import { BuildingStorefrontIcon, TrophyIcon } from "@heroicons/react/24/outline";

// Reuses the existing per-budget variance endpoint (no new backend
// aggregation route) — one call per branch-scoped budget, then ranked
// client-side. The Finance/Ratio Engine remains the sole source of the
// underlying actuals; this only composes results already computed there.
const RANK_CATEGORIES = ["revenue", "foodCost", "ebitda", "netProfit"];

const RANK_LABELS: Record<string, string> = {
  revenue: "Revenue",
  foodCost: "Food Cost",
  ebitda: "EBITDA",
  netProfit: "Net Profit",
};

export default function BranchComparisonTab({ period }: { period: string }) {
  const { user } = useAppSelector((s) => s.auth);
  const restaurantId = user?.restaurantId as number;

  const { data: budgets = [] } = useGetBudgetsQuery(
    { restaurantId, status: "PUBLISHED" },
    { skip: !user?.restaurantId },
  );
  const branchBudgets = budgets.filter((b) => b.branchId !== null);
  const hasBranchBudgets = branchBudgets.length > 0;

  // One cache entry for the whole set — a hook cannot be called per budget.
  const { data: varianceByBudget = {}, isFetching: loading } = useGetBudgetVarianceBatchQuery(
    { restaurantId, budgetIds: branchBudgets.map((b) => b.id), period },
    { skip: !user?.restaurantId || branchBudgets.length === 0 },
  );

  // Ranking is presentation, so it stays here rather than in the endpoint.
  const rows = useMemo(() => {
    const withRank = branchBudgets.map((budget) => {
      const byCategory = Object.fromEntries(
        (varianceByBudget[budget.id]?.rows ?? []).map((r) => [r.category, r]),
      );
      const achievements = RANK_CATEGORIES.map(
        (c) => byCategory[c]?.achievementPercentage as number | undefined,
      ).filter((v): v is number => v !== null && v !== undefined);
      const avgAchievement =
        achievements.length > 0 ? achievements.reduce((sum, v) => sum + v, 0) / achievements.length : null;
      return { budget, byCategory, avgAchievement };
    });
    return [...withRank].sort((a, b) => (b.avgAchievement ?? -Infinity) - (a.avgAchievement ?? -Infinity));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [varianceByBudget, budgets]);

  return (
    <Panel
      title="Branch Budget vs Actual"
      icon={BuildingStorefrontIcon}
      trailing={!loading && rows.length > 0 ? <Tally>{rows.length}</Tally> : undefined}
    >
      {loading && <SkeletonRows count={4} />}

      {!loading && !hasBranchBudgets && (
        <EmptyState title="No published branch-level budgets yet — publish at least one to compare branches." />
      )}

      {!loading && hasBranchBudgets && (
        <div className="overflow-x-auto">
          <MobileTableCards>
            <table className="w-full min-w-[34rem] text-[11px]">
              <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-3 py-1.5 text-left">#</th>
                  <th className="px-3 py-1.5 text-left">Branch</th>
                  {RANK_CATEGORIES.map((c) => (
                    <th key={c} className="px-3 py-1.5 text-right">{RANK_LABELS[c]}</th>
                  ))}
                  <th className="w-32 px-3 py-1.5 text-left">Avg Achievement</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr
                    key={row.budget.id}
                    className="border-t border-gray-100 transition-colors hover:bg-gray-50/70"
                  >
                    <td className="px-3 py-1.5 tabular-nums text-gray-400">
                      {i === 0 ? <TrophyIcon className="h-3.5 w-3.5 text-amber-500" /> : i + 1}
                    </td>
                    <td className="px-3 py-1.5 font-semibold text-gray-900">
                      {row.budget.branch?.name}
                    </td>
                    {RANK_CATEGORIES.map((c) => (
                      <td key={c} className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                        {fmtCategoryValue(
                          row.byCategory[c]?.actual,
                          row.byCategory[c]?.unit || "currency",
                        )}
                      </td>
                    ))}
                    <td className="px-3 py-1.5">
                      {row.avgAchievement != null ? (
                        <div className="flex items-center gap-2">
                          <AchievementBar percentage={row.avgAchievement} />
                          <span className="shrink-0 text-[11px] font-bold tabular-nums text-gray-700">
                            {row.avgAchievement.toFixed(0)}%
                          </span>
                        </div>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </MobileTableCards>
        </div>
      )}
    </Panel>
  );
}
