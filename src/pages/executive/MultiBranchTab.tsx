import { useAppSelector } from "@/store";
import { useGetInsightPanelsQuery, useGetMultiBranchQuery } from "@/store/api/executiveApi";
import { fmtCategoryValue, statusOf } from "./executiveCategories";
import { BranchRankingChart, InvestmentPerformanceChart } from "./ExecutiveCharts";
import { EmptyState, Panel, Skeleton, Tally } from "@/components/common/dashboardUi";
import MobileTableCards from "@/components/common/MobileTableCards";
import {
  ArrowDownIcon,
  ArrowTrendingUpIcon,
  BuildingStorefrontIcon,
  ExclamationTriangleIcon,
  TrophyIcon,
} from "@heroicons/react/24/outline";

const HIGHLIGHTS = [
  { key: "bestPerforming", label: "Best Performing", icon: TrophyIcon, tone: "text-emerald-700" },
  { key: "mostImproved", label: "Most Improved", icon: ArrowTrendingUpIcon, tone: "text-blue-700" },
  { key: "highestRisk", label: "Highest Risk", icon: ExclamationTriangleIcon, tone: "text-red-700" },
  { key: "lowestPerforming", label: "Lowest Performing", icon: ArrowDownIcon, tone: "text-gray-600" },
] as const;

export default function MultiBranchTab({ period }: { period: string }) {
  const { user } = useAppSelector((s) => s.auth);

  const restaurantId = user?.restaurantId as number;
  const skip = !user?.restaurantId;
  const multiBranchQuery = useGetMultiBranchQuery({ restaurantId, period }, { skip });
  const panelsQuery = useGetInsightPanelsQuery({ restaurantId, period }, { skip });
  const multiBranch = multiBranchQuery.data;
  const panels = panelsQuery.data;
  const loading = multiBranchQuery.isFetching || panelsQuery.isFetching;

  if (loading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-16 w-full " />
        <Skeleton className="h-64 w-full " />
      </div>
    );
  }

  if (!multiBranch || multiBranch.branches.length === 0) {
    return (
      <Panel title="Multi-Branch" icon={BuildingStorefrontIcon}>
        <EmptyState title="No branches to compare for this period." />
      </Panel>
    );
  }

  return (
    <div className="space-y-2">
      {/* HIGHLIGHTS — one strip of four, divided rather than four tinted cards. */}
      <div className="grid grid-cols-2 divide-x divide-y divide-gray-200 overflow-hidden border border-gray-200 bg-white lg:grid-cols-4 lg:divide-y-0">
        {HIGHLIGHTS.map(({ key, label, icon: Icon, tone }) => {
          const item = multiBranch[key];
          return (
            <div key={key} className="px-3 py-2">
              <p
                className={`flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide ${tone}`}
              >
                <Icon className="h-3 w-3" />
                {label}
              </p>
              <p className="mt-1 truncate text-[13px] font-bold text-gray-900">
                {item?.branch?.name || "—"}
              </p>
              <p className="text-[10px] text-gray-500">
                Health <span className="font-bold tabular-nums">{item?.healthScore ?? "—"}</span>
              </p>
            </div>
          );
        })}
      </div>

      {/* RANKED TABLE */}
      <Panel
        title="Branch Comparison"
        icon={BuildingStorefrontIcon}
        trailing={<Tally>{multiBranch.branches.length}</Tally>}
      >
        <div className="overflow-x-auto">
          <MobileTableCards>
            <table className="w-full text-[11px]">
              <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-3 py-1.5 text-left">#</th>
                  <th className="px-3 py-1.5 text-left">Branch</th>
                  <th className="px-3 py-1.5 text-right">Revenue</th>
                  <th className="px-3 py-1.5 text-right">Profit</th>
                  <th className="px-3 py-1.5 text-right">EBITDA</th>
                  <th className="px-3 py-1.5 text-right">Food %</th>
                  <th className="px-3 py-1.5 text-right">Labour %</th>
                  <th className="px-3 py-1.5 text-right">Budget</th>
                  <th className="px-3 py-1.5 text-right">ROI</th>
                  <th className="px-3 py-1.5 text-right">Repeat</th>
                  <th className="px-3 py-1.5 text-right">Health</th>
                </tr>
              </thead>
              <tbody>
                {multiBranch.branches.map((row: any, i: number) => {
                  const style = statusOf(row.healthStatus);
                  return (
                    <tr
                      key={row.branch.id}
                      className="border-t border-gray-100 transition-colors hover:bg-gray-50/70"
                    >
                      <td className="px-3 py-1.5 tabular-nums text-gray-400">
                        {i === 0 ? (
                          <TrophyIcon className="h-3.5 w-3.5 text-amber-500" />
                        ) : (
                          i + 1
                        )}
                      </td>
                      <td className="px-3 py-1.5 font-semibold text-gray-900">{row.branch.name}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                        {fmtCategoryValue(row.revenue, "currency")}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                        {fmtCategoryValue(row.netProfit, "currency")}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                        {fmtCategoryValue(row.ebitda, "currency")}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                        {row.foodCostPercentage != null
                          ? `${row.foodCostPercentage.toFixed(1)}%`
                          : "—"}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                        {row.labourCostPercentage != null
                          ? `${row.labourCostPercentage.toFixed(1)}%`
                          : "—"}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                        {row.budgetAchievementPercentage != null
                          ? `${row.budgetAchievementPercentage.toFixed(0)}%`
                          : "—"}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                        {row.roi != null ? `${row.roi.toFixed(1)}%` : "—"}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                        {row.repeatCustomerRate != null
                          ? `${row.repeatCustomerRate.toFixed(0)}%`
                          : "—"}
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        <span
                          className={`inline-flex items-center gap-1.5 font-bold tabular-nums ${style.text}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                          {row.healthScore}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </MobileTableCards>
        </div>
      </Panel>

      {/* CHARTS */}
      <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
        <BranchRankingChart branches={multiBranch.branches} />
        {panels && (
          <InvestmentPerformanceChart
            projects={[...panels.topOpportunities, ...panels.topRisks]}
          />
        )}
      </div>

      {/* INSIGHT PANELS */}
      {panels && (
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-2 xl:grid-cols-3">
          <Panel title="Actual vs Budget">
            {panels.actualVsBudget ? (
              <ul className="divide-y divide-gray-100">
                {panels.actualVsBudget.rows.map((r: any) => (
                  <li key={r.category} className="flex justify-between gap-2 px-3 py-1.5">
                    <span className="truncate text-[11px] text-gray-600">{r.label}</span>
                    <span className="shrink-0 text-[11px] font-semibold text-gray-900">
                      {r.status}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No published budget for this scope yet." />
            )}
          </Panel>

          <Panel title="Forecast">
            <dl className="divide-y divide-gray-100">
              <div className="flex justify-between gap-2 px-3 py-1.5">
                <dt className="text-[11px] text-gray-600">Model</dt>
                <dd className="text-[11px] font-semibold text-gray-900">
                  {panels.forecastSummary.modelUsed}
                </dd>
              </div>
              <div className="flex justify-between gap-2 px-3 py-1.5">
                <dt className="text-[11px] text-gray-600">Confidence</dt>
                <dd className="text-[11px] font-semibold capitalize text-gray-900">
                  {panels.forecastSummary.confidence}
                </dd>
              </div>
            </dl>
          </Panel>

          <Panel title="Scenarios">
            {panels.scenarioSummary.length === 0 ? (
              <EmptyState title="No scenarios saved yet." />
            ) : (
              <div className="flex flex-wrap gap-1 px-3 py-2">
                {panels.scenarioSummary.map((s: any) => (
                  <span
                    key={s.id}
                    className="rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[10px] font-semibold text-gray-600"
                  >
                    {s.name}
                  </span>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Investment Portfolio">
            <dl className="divide-y divide-gray-100">
              <div className="flex justify-between gap-2 px-3 py-1.5">
                <dt className="text-[11px] text-gray-600">Capital deployed</dt>
                <dd className="text-[11px] font-semibold tabular-nums text-gray-900">
                  {fmtCategoryValue(
                    panels.investmentPortfolioSummary.totalCapitalDeployed,
                    "currency",
                  )}
                </dd>
              </div>
              <div className="flex justify-between gap-2 px-3 py-1.5">
                <dt className="text-[11px] text-gray-600">Projects</dt>
                <dd className="text-[11px] font-semibold tabular-nums text-gray-900">
                  {panels.investmentPortfolioSummary.projectCount}
                </dd>
              </div>
              <div className="flex justify-between gap-2 px-3 py-1.5">
                <dt className="text-[11px] text-gray-600">Average ROI</dt>
                <dd className="text-[11px] font-semibold tabular-nums text-gray-900">
                  {panels.investmentPortfolioSummary.averageROI != null
                    ? `${panels.investmentPortfolioSummary.averageROI.toFixed(1)}%`
                    : "—"}
                </dd>
              </div>
            </dl>
          </Panel>

          <Panel title="Top Opportunities" icon={ArrowTrendingUpIcon} iconClass="text-emerald-600">
            {panels.topOpportunities.length === 0 ? (
              <EmptyState title="None flagged yet." />
            ) : (
              <ul className="divide-y divide-gray-100">
                {panels.topOpportunities.map((p: any) => (
                  <li key={p.project.id} className="flex justify-between gap-2 px-3 py-1.5">
                    <span className="truncate text-[11px] text-gray-700">{p.project.name}</span>
                    <span className="shrink-0 text-[11px] font-semibold tabular-nums text-emerald-700">
                      {fmtCategoryValue(p.metrics.npv, "currency")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Top Risks" icon={ExclamationTriangleIcon} iconClass="text-red-600">
            {panels.topRisks.length === 0 ? (
              <EmptyState title="None — every investment looks healthy." />
            ) : (
              <ul className="divide-y divide-gray-100">
                {panels.topRisks.map((p: any) => (
                  <li key={p.project.id} className="flex justify-between gap-2 px-3 py-1.5">
                    <span className="truncate text-[11px] text-gray-700">{p.project.name}</span>
                    <span className="shrink-0 text-[11px] font-semibold tabular-nums text-red-700">
                      {fmtCategoryValue(p.metrics.npv, "currency")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
