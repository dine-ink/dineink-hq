import { useAppSelector } from "@/store";
import { useGetInvestmentBranchRankingQuery } from "@/store/api/investmentApi";
import { fmtCategoryValue, signedText } from "./investmentCategories";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, SkeletonRows, Tally } from "@/components/common/dashboardUi";
import { BuildingStorefrontIcon, TrophyIcon } from "@heroicons/react/24/outline";

export default function BranchComparisonTab() {
  const { user } = useAppSelector((s) => s.auth);

  const { data: rows = [], isFetching: loading } = useGetInvestmentBranchRankingQuery(
    user?.restaurantId as number,
    { skip: !user?.restaurantId },
  );

  return (
    <Panel
      title="Investment Opportunities by Branch"
      icon={BuildingStorefrontIcon}
      trailing={!loading && rows.length > 0 ? <Tally>{rows.length}</Tally> : undefined}
    >
      <p className="border-b border-gray-100 px-3 py-1.5 text-[11px] text-gray-500">
        Which branch offers the highest ROI, the shortest payback, and the greatest long-term value?
      </p>

      {loading && <SkeletonRows count={4} />}

      {!loading && rows.length === 0 && (
        <EmptyState title="No branch-scoped investment projects yet." />
      )}

      {!loading && rows.length > 0 && (
        <div className="overflow-x-auto">
          <MobileTableCards>
            <table className="w-full min-w-[34rem] text-[11px]">
              <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-3 py-1.5 text-left">#</th>
                  <th className="px-3 py-1.5 text-left">Branch</th>
                  <th className="px-3 py-1.5 text-right">Projects</th>
                  <th className="px-3 py-1.5 text-right">Capital Deployed</th>
                  <th className="px-3 py-1.5 text-right">Total NPV</th>
                  <th className="px-3 py-1.5 text-right">Best ROI</th>
                  <th className="px-3 py-1.5 text-right">Shortest Payback</th>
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
                    <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                      {row.projectCount}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                      {fmtCategoryValue(row.totalCapitalDeployed, "currency")}
                    </td>
                    <td
                      className={`px-3 py-1.5 text-right font-bold tabular-nums ${signedText(row.totalNPV)}`}
                    >
                      {fmtCategoryValue(row.totalNPV, "currency")}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                      {row.bestROI != null ? `${row.bestROI.toFixed(1)}%` : "—"}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                      {row.shortestPaybackYears != null
                        ? `${row.shortestPaybackYears.toFixed(2)}y`
                        : "—"}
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
