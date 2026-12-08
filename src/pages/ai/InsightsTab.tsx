import { useMemo, useState } from "react";
import { useAppSelector } from "@/store";
import { useGetAiInsightsQuery } from "@/store/api/aiApi";
import { CATEGORY_OPTIONS, SEVERITY_RANK, SEVERITY_STYLES } from "./aiCategories";
import InsightCard from "./InsightCard";
import { EmptyState, Panel, SkeletonRows, Tally } from "@/components/common/dashboardUi";
import { LightBulbIcon } from "@heroicons/react/24/outline";

const SEVERITY_ORDER = ["critical", "high", "medium", "low", "info"];

export default function InsightsTab({
  scope,
  period,
}: {
  scope: "branch" | "restaurant";
  period: string;
}) {
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);

  const [category, setCategory] = useState("all");

  // Each of these is a model call on the server, so the cache is not just a
  // latency win: the Reports tab asks for this same answer, and before this
  // the model ran twice for identical parameters.
  const { data: insights = [], isFetching: loading } = useGetAiInsightsQuery(
    {
      restaurantId: user?.restaurantId as number,
      period,
      branchId: scope === "branch" ? selectedBranch?.id : undefined,
    },
    { skip: !user?.restaurantId },
  );

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: insights.length };
    for (const opt of CATEGORY_OPTIONS) {
      if (opt.key !== "all") c[opt.key] = insights.filter((i) => i.category === opt.key).length;
    }
    return c;
  }, [insights]);

  const severityCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const i of insights) c[i.severity] = (c[i.severity] ?? 0) + 1;
    return c;
  }, [insights]);

  /**
   * Sorted by severity: the engines emit in their own order, which put an
   * informational note above a critical risk often enough that the list had to
   * be read end to end before you knew what mattered.
   */
  const filtered = useMemo(() => {
    const list = category === "all" ? insights : insights.filter((i) => i.category === category);
    return [...list].sort(
      (a, b) => (SEVERITY_RANK[a.severity] ?? 99) - (SEVERITY_RANK[b.severity] ?? 99),
    );
  }, [insights, category]);

  const activeLabel = CATEGORY_OPTIONS.find((c) => c.key === category)?.label.toLowerCase();

  return (
    <div className="space-y-2">
      {/* TOOLBAR — category filter and the severity mix on one line. */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-1">
          {CATEGORY_OPTIONS.map((opt) => {
            const count = counts[opt.key] ?? 0;
            const active = category === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setCategory(opt.key)}
                disabled={count === 0 && opt.key !== "all"}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  active
                    ? "border-[#b10000] bg-[#b10000] text-white"
                    : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                }`}
              >
                {opt.label}
                <span className={`tabular-nums ${active ? "text-white/70" : "text-gray-400"}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {!loading && insights.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            {SEVERITY_ORDER.filter((s) => severityCounts[s]).map((s) => (
              <span key={s} className="inline-flex items-center gap-1 text-[11px] text-gray-500">
                <span className={`h-1.5 w-1.5 rounded-full ${SEVERITY_STYLES[s].rail}`} />
                <span className="capitalize">{s}</span>
                <span className="font-bold tabular-nums text-gray-700">{severityCounts[s]}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      <Panel
        title={category === "all" ? "All Insights" : (activeLabel ?? "Insights")}
        icon={LightBulbIcon}
        trailing={!loading && filtered.length > 0 ? <Tally>{filtered.length}</Tally> : undefined}
      >
        {loading && <SkeletonRows count={6} />}

        {!loading && insights.length === 0 && (
          <EmptyState title="Nothing flagged for this scope and period yet." />
        )}

        {!loading && insights.length > 0 && filtered.length === 0 && (
          <EmptyState title={`No ${activeLabel} in this scope.`} />
        )}

        {!loading && filtered.length > 0 && (
          <div className="divide-y divide-gray-100">
            {filtered.map((insight, i) => (
              <InsightCard key={i} insight={insight} />
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
