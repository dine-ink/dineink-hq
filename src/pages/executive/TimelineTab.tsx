import { useAppSelector } from "@/store";
import { useGetExecutiveTimelineQuery } from "@/store/api/executiveApi";
import { fmtCategoryValue } from "./executiveCategories";
import {
  BudgetAchievementChart,
  ForecastVsActualChart,
  RevenueHeatMap,
  TrendChart,
} from "./ExecutiveCharts";
import { EmptyState, Panel, Skeleton, Tally } from "@/components/common/dashboardUi";
import MobileTableCards from "@/components/common/MobileTableCards";
import { BanknotesIcon } from "@heroicons/react/24/outline";

const INVESTMENT_STATUS_LABEL: Record<string, string> = {
  PLANNED: "Planned",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export default function TimelineTab({
  scope,
  granularity,
}: {
  scope: "branch" | "restaurant";
  granularity: string;
}) {
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);

  const { data: timeline, isFetching: loading } = useGetExecutiveTimelineQuery(
    {
      restaurantId: user?.restaurantId as number,
      branchId: scope === "branch" ? selectedBranch?.id : null,
      granularity,
    },
    { skip: !user?.restaurantId },
  );

  if (loading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-64 w-full " />
        <Skeleton className="h-56 w-full " />
      </div>
    );
  }

  if (!timeline) {
    return (
      <Panel title="Executive Timeline">
        <EmptyState title="No timeline data for this scope yet." />
      </Panel>
    );
  }

  return (
    <div className="space-y-2">
      <TrendChart points={timeline.points} />
      {granularity === "daily" && <RevenueHeatMap points={timeline.points} />}
      <BudgetAchievementChart data={timeline.budgetAchievementTrend} />
      <ForecastVsActualChart snapshots={timeline.forecastSnapshots} />

      <Panel
        title="Investment Timeline"
        icon={BanknotesIcon}
        trailing={
          timeline.investmentTimeline.length > 0 ? (
            <Tally>{timeline.investmentTimeline.length}</Tally>
          ) : undefined
        }
      >
        {timeline.investmentTimeline.length === 0 ? (
          <EmptyState title="No investment projects yet." />
        ) : (
          <div className="overflow-x-auto">
            <MobileTableCards>
              <table className="w-full min-w-[32rem] text-[11px]">
                <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-3 py-1.5 text-left">Project</th>
                    <th className="px-3 py-1.5 text-left">Type</th>
                    <th className="px-3 py-1.5 text-left">Planned Start</th>
                    <th className="px-3 py-1.5 text-right">Initial Investment</th>
                    <th className="px-3 py-1.5 text-left">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {timeline.investmentTimeline.map((p: any) => (
                    <tr
                      key={p.id}
                      className="border-t border-gray-100 transition-colors hover:bg-gray-50/70"
                    >
                      <td className="px-3 py-1.5 font-semibold text-gray-800">{p.name}</td>
                      <td className="px-3 py-1.5 text-gray-600">{p.type}</td>
                      <td className="px-3 py-1.5 tabular-nums text-gray-600">
                        {new Date(p.plannedStartDate).toLocaleDateString("en-IN")}
                      </td>
                      <td className="px-3 py-1.5 text-right font-bold tabular-nums text-gray-900">
                        {fmtCategoryValue(p.initialInvestment, "currency")}
                      </td>
                      <td className="px-3 py-1.5 text-gray-600">
                        {INVESTMENT_STATUS_LABEL[p.status] || p.status}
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
