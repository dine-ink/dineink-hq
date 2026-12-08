import { useEffect, useMemo, useState } from "react";
import { useAppSelector } from "@/store";
import {
  useGetBranchScenarioComparisonQuery,
  useGetScenariosQuery,
} from "@/store/api/scenariosApi";
import { fmtCategoryValue } from "./scenarioCategories";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, ScoreBar, SkeletonRows, Tally } from "@/components/common/dashboardUi";
import { BuildingStorefrontIcon, TrophyIcon } from "@heroicons/react/24/outline";

// "Apply a scenario across every branch" (spec section 10) reuses the
// existing per-scenario what-if endpoint — no new backend aggregation route.
// Each branch always has its own auto-created "Expected" built-in scenario
// (ensureBuiltInScenariosService runs on every list call), so that's used as
// the per-branch carrier: the chosen template scenario's overrides are sent
// as live (unsaved) overrides on top of that branch's own real actuals.
const RANK_KPIS = ["revenue", "netProfit", "ebitda", "foodCost", "primeCost", "labour"];

const RANK_KPI_LABELS: Record<string, string> = {
  revenue: "Revenue",
  netProfit: "Net Profit",
  ebitda: "EBITDA",
  foodCost: "Food Cost",
  primeCost: "Prime Cost",
  labour: "Labour",
};

const OVERRIDE_KEYS = [
  "revenueGrowthPercentage", "orderGrowthPercentage", "avgOrderValue", "rent", "utilities", "marketing",
  "maintenance", "packaging", "foodCostTargetPercentage", "labourTargetPercentage", "deliveryPercentage",
  "swiggyCommissionPercentage", "zomatoCommissionPercentage", "royaltyPercentage", "franchiseFeePercentage",
  "salaryIncrementPercentage", "inflationPercentage", "rentEscalationPercentage", "workingDays", "businessHours",
];

const achievementTone = (value: number | null) =>
  value == null ? "gray" : value >= 100 ? "emerald" : value >= 90 ? "amber" : "red";

export default function BranchComparisonTab({ period }: { period: string }) {
  const { branches } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);
  const restaurantId = user?.restaurantId as number;

  const [templateId, setTemplateId] = useState<number | null>(null);

  const { data: templates = [] } = useGetScenariosQuery(
    { restaurantId, branchId: null, activeOnly: true },
    { skip: !user?.restaurantId },
  );

  useEffect(() => {
    setTemplateId(
      templates.find((t) => t.type === "OPTIMISTIC")?.id ?? templates[0]?.id ?? null,
    );
  }, [templates]);

  const template = templates.find((t) => t.id === templateId);
  const liveOverrides = Object.fromEntries(
    OVERRIDE_KEYS.map((k) => [k, (template?.[k] as number | null | undefined) ?? null]),
  );

  // Two requests per branch, expressed as one query — see
  // getBranchScenarioComparison. Ranking stays here because it is presentation,
  // not data access.
  const { data: perBranch = [], isFetching: loading } = useGetBranchScenarioComparisonQuery(
    {
      restaurantId,
      branchIds: (branches || []).map((b: any) => b.id),
      period,
      overrides: liveOverrides,
    },
    { skip: !templateId || !user?.restaurantId || !branches?.length },
  );

  const rows = useMemo(() => {
    const byId = new Map((branches || []).map((b: any) => [b.id, b]));
    const withRank = perBranch.map(({ branchId, kpis }) => {
      const byKey = Object.fromEntries(kpis.map((k) => [k.key, k]));
      const achievements = RANK_KPIS.map((k) => byKey[k]?.achievementPercentage as number | undefined)
        .filter((v): v is number => v !== null && v !== undefined);
      const avgAchievement =
        achievements.length > 0 ? achievements.reduce((sum, v) => sum + v, 0) / achievements.length : null;
      return { branch: byId.get(branchId), byKey, avgAchievement };
    }).filter((r): r is { branch: any; byKey: Record<string, any>; avgAchievement: number | null } =>
      Boolean(r.branch),
    );
    return [...withRank].sort((a, b) => (b.avgAchievement ?? -Infinity) - (a.avgAchievement ?? -Infinity));
  }, [perBranch, branches]);

  if (!branches || branches.length === 0) {
    return (
      <Panel title="Branch Scenario Comparison" icon={BuildingStorefrontIcon}>
        <EmptyState title="No branches to compare." />
      </Panel>
    );
  }

  return (
    <Panel
      title="Branch Scenario Comparison"
      icon={BuildingStorefrontIcon}
      trailing={
        <div className="flex items-center gap-2">
          <select
            value={templateId ?? ""}
            onChange={(e) => setTemplateId(Number(e.target.value))}
            aria-label="Scenario to apply"
            className="rounded-md border border-gray-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-gray-700 outline-none focus:border-[#b10000]"
          >
            {templates.map((t) => (
              <option key={t.id} value={t.id}>Apply: {t.name}</option>
            ))}
          </select>
          {!loading && rows.length > 0 && <Tally>{rows.length}</Tally>}
        </div>
      }
    >
      <p className="border-b border-gray-100 px-3 py-1.5 text-[10px] text-gray-500">
        Applies the selected scenario's assumptions to every branch's own actuals — e.g. "what if
        every branch grew revenue by 10%."
      </p>

      {loading && <SkeletonRows count={4} />}

      {!loading && rows.length === 0 && (
        <EmptyState title="No projections returned for these branches." />
      )}

      {!loading && rows.length > 0 && (
        <div className="overflow-x-auto">
          <MobileTableCards>
            <table className="w-full min-w-[38rem] text-[11px]">
              <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-3 py-1.5 text-left">#</th>
                  <th className="px-3 py-1.5 text-left">Branch</th>
                  {RANK_KPIS.map((k) => (
                    <th key={k} className="px-3 py-1.5 text-right">{RANK_KPI_LABELS[k]}</th>
                  ))}
                  <th className="w-32 px-3 py-1.5 text-left">Avg Achievement</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr
                    key={row.branch.id}
                    className="border-t border-gray-100 transition-colors hover:bg-gray-50/70"
                  >
                    <td className="px-3 py-1.5 tabular-nums text-gray-400">
                      {i === 0 ? <TrophyIcon className="h-3.5 w-3.5 text-amber-500" /> : i + 1}
                    </td>
                    <td className="px-3 py-1.5 font-semibold text-gray-900">{row.branch.name}</td>
                    {RANK_KPIS.map((k) => (
                      <td key={k} className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                        {fmtCategoryValue(row.byKey[k]?.projected, row.byKey[k]?.unit || "currency")}
                      </td>
                    ))}
                    <td className="px-3 py-1.5">
                      {row.avgAchievement != null ? (
                        <ScoreBar
                          score={row.avgAchievement}
                          tone={achievementTone(row.avgAchievement)}
                        />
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
