import { useAppSelector } from "@/store";
import { useGetBranchRankingQuery } from "@/store/api/forecastApi";
import { fmtCategoryValue, fmtSignedPercentage, signedText } from "./forecastCategories";
import { ConfidenceLabel } from "./forecastUi";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, SkeletonRows, Tally } from "@/components/common/dashboardUi";
import { BuildingStorefrontIcon, TrophyIcon } from "@heroicons/react/24/outline";

export default function BranchComparisonTab({
  period,
  model,
}: {
  period: string;
  model: string;
}) {
  const { user } = useAppSelector((s) => s.auth);

  // Reports runs the same ranking query; the cache means only one of the two
  // tabs actually pays for it.
  const { data: rows = [], isFetching: loading } = useGetBranchRankingQuery(
    { restaurantId: user?.restaurantId as number, period, model },
    { skip: !user?.restaurantId },
  );

  return (
    <Panel
      title="Branch Forecast Comparison"
      icon={BuildingStorefrontIcon}
      trailing={!loading && rows.length > 0 ? <Tally>{rows.length}</Tally> : undefined}
    >
      {loading && <SkeletonRows count={4} />}

      {!loading && rows.length === 0 && <EmptyState title="No branches to compare." />}

      {!loading && rows.length > 0 && (
        <div className="overflow-x-auto">
          <MobileTableCards>
            <table className="w-full min-w-[32rem] text-[11px]">
              <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-3 py-1.5 text-left">#</th>
                  <th className="px-3 py-1.5 text-left">Branch</th>
                  <th className="px-3 py-1.5 text-right">Expected Revenue</th>
                  <th className="px-3 py-1.5 text-right">Expected Profit</th>
                  <th className="px-3 py-1.5 text-right">Expected EBITDA</th>
                  <th className="px-3 py-1.5 text-right">Growth</th>
                  <th className="px-3 py-1.5 text-left">Confidence</th>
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
                    <td className="px-3 py-1.5 text-right font-bold tabular-nums text-gray-900">
                      {fmtCategoryValue(row.revenue, "currency")}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                      {fmtCategoryValue(row.netProfit, "currency")}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                      {fmtCategoryValue(row.ebitda, "currency")}
                    </td>
                    <td
                      className={`px-3 py-1.5 text-right font-semibold tabular-nums ${signedText(row.growthPercentage)}`}
                    >
                      {fmtSignedPercentage(row.growthPercentage)}
                    </td>
                    <td className="px-3 py-1.5">
                      <ConfidenceLabel confidence={row.confidence} />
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
