import { useMemo, useState } from "react";
import { useAppSelector } from "@/store";
import { useGetScorecardsQuery } from "@/store/api/executiveApi";
import { fmtCategoryValue, statusOf } from "./executiveCategories";
import { StatusLabel, TrendDelta } from "./executiveUi";
import { EmptyState, Panel, SkeletonRows, Tally } from "@/components/common/dashboardUi";
import MobileTableCards from "@/components/common/MobileTableCards";
import { ClipboardDocumentCheckIcon } from "@heroicons/react/24/outline";

const STATUS_ORDER = ["critical", "warning", "good", "excellent", "no-data"];

/**
 * A table rather than a card per KPI. Seventeen scorecards as tinted blocks
 * took several screens to read and made the one comparison that matters —
 * which KPIs are behind — the hardest thing to see.
 */
export default function ScorecardsTab({
  scope,
  period,
}: {
  scope: "branch" | "restaurant";
  period: string;
}) {
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);

  const [status, setStatus] = useState("all");

  const { data: rows = [], isFetching: loading } = useGetScorecardsQuery(
    {
      restaurantId: user?.restaurantId as number,
      branchId: scope === "branch" ? selectedBranch?.id : null,
      period,
    },
    { skip: !user?.restaurantId },
  );

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of rows) c[r.status] = (c[r.status] ?? 0) + 1;
    return c;
  }, [rows]);

  const filtered = useMemo(
    () => (status === "all" ? rows : rows.filter((r) => r.status === status)),
    [rows, status],
  );

  return (
    <div className="space-y-2">
      {!loading && rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setStatus("all")}
            className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
              status === "all"
                ? "border-[#b10000] bg-[#b10000] text-white"
                : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
            }`}
          >
            All <span className="tabular-nums opacity-70">{rows.length}</span>
          </button>

          {STATUS_ORDER.filter((s) => counts[s]).map((s) => {
            const style = statusOf(s);
            const active = status === s;
            return (
              <button
                key={s}
                type="button"
                onClick={() => setStatus(s)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold capitalize transition ${
                  active
                    ? "border-[#b10000] bg-[#b10000] text-white"
                    : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${active ? "bg-white/80" : style.dot}`} />
                {s.replace("-", " ")}
                <span className="tabular-nums opacity-70">{counts[s]}</span>
              </button>
            );
          })}
        </div>
      )}

      <Panel
        title="KPI Scorecards"
        icon={ClipboardDocumentCheckIcon}
        trailing={!loading && filtered.length > 0 ? <Tally>{filtered.length}</Tally> : undefined}
      >
        {loading && <SkeletonRows count={8} />}

        {!loading && rows.length === 0 && (
          <EmptyState title="No scorecards for this scope and period yet." />
        )}

        {!loading && rows.length > 0 && filtered.length === 0 && (
          <EmptyState title="No KPIs with that status." />
        )}

        {!loading && filtered.length > 0 && (
          <div className="overflow-x-auto">
            <MobileTableCards>
              <table className="w-full text-[11px]">
                <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-3 py-1.5 text-left">KPI</th>
                    <th className="px-3 py-1.5 text-right">Current</th>
                    <th className="px-3 py-1.5 text-right">Target</th>
                    <th className="px-3 py-1.5 text-right">Budget</th>
                    <th className="px-3 py-1.5 text-right">Forecast</th>
                    <th className="px-3 py-1.5 text-right">Previous</th>
                    <th className="px-3 py-1.5 text-right">Achievement</th>
                    <th className="px-3 py-1.5 text-right">Trend</th>
                    <th className="px-3 py-1.5 text-left">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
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
                        {row.budget != null ? fmtCategoryValue(row.budget, row.unit) : "—"}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                        {row.forecast != null ? fmtCategoryValue(row.forecast, row.unit) : "—"}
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
