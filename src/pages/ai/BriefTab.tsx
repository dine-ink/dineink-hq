import { useAppSelector } from "@/store";
import { useGetAiExecutiveBriefQuery } from "@/store/api/aiApi";
import { HEALTH_STYLES, healthToneForScore } from "./aiCategories";
import InsightCard from "./InsightCard";
import { EmptyState, Panel, ScoreBar, Skeleton, Tally } from "@/components/common/dashboardUi";
import {
  BuildingStorefrontIcon,
  ClipboardDocumentCheckIcon,
  ShieldExclamationIcon,
  TrophyIcon,
} from "@heroicons/react/24/outline";

const SUMMARY_FIELDS = [
  { key: "budgetPerformance", label: "Budget Performance" },
  { key: "forecastSummary", label: "Forecast Summary" },
  { key: "investmentUpdates", label: "Investment Updates" },
] as const;

export default function BriefTab({
  scope,
  period,
}: {
  scope: "branch" | "restaurant";
  period: string;
}) {
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);

  const { data: brief = null, isFetching: loading } = useGetAiExecutiveBriefQuery(
    {
      restaurantId: user?.restaurantId as number,
      period,
      branchId: scope === "branch" ? selectedBranch?.id : undefined,
    },
    { skip: !user?.restaurantId },
  );

  if (loading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-12 w-full " />
        <Skeleton className="h-20 w-full " />
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          <Skeleton className="h-40 " />
          <Skeleton className="h-40 " />
        </div>
      </div>
    );
  }

  if (!brief) {
    return (
      <Panel title="Executive Brief" icon={ClipboardDocumentCheckIcon}>
        <EmptyState title="No brief available for this scope and period." />
      </Panel>
    );
  }

  const health = HEALTH_STYLES[brief.businessHealth.status] || HEALTH_STYLES["no-data"];
  const priorities: string[] = brief.immediatePriorities ?? [];
  const rankings: any[] = brief.branchRankings ?? [];
  const wins: any[] = brief.biggestWins ?? [];
  const risks: any[] = brief.biggestRisks ?? [];

  return (
    <div className="space-y-2">
      {/* HEALTH — one row: score, status, scale, and when it was generated. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border border-gray-200 bg-white px-3 py-2">
        <div className="flex items-baseline gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wide text-gray-500">
            Business Health
          </span>
          <span className={`text-[20px] font-bold leading-none tabular-nums ${health.text}`}>
            {brief.businessHealth.overall}
          </span>
          <span className="text-[11px] text-gray-400">/100</span>
          <span className={`text-[12px] font-semibold capitalize ${health.text}`}>
            {brief.businessHealth.status.replace("-", " ")}
          </span>
        </div>

        <ScoreBar
          score={brief.businessHealth.overall}
          tone={health.tone}
          className="min-w-[140px] max-w-[260px] flex-1"
        />

        <span className="text-[11px] text-gray-500">{health.blurb}</span>

        {brief.generatedAt && (
          <span className="ml-auto text-[10px] text-gray-400">
            Generated {new Date(brief.generatedAt).toLocaleString("en-IN")}
          </span>
        )}
      </div>

      {/* THREE SUMMARIES — one panel with dividers rather than three floating cards. */}
      <div className="grid grid-cols-1 divide-y divide-gray-200 overflow-hidden border border-gray-200 bg-white md:grid-cols-3 md:divide-x md:divide-y-0">
        {SUMMARY_FIELDS.map(({ key, label }) => (
          <div key={key} className="px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">{label}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-gray-700">{brief[key]}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        {/* PRIORITIES — ranked, because "immediate" implies an order. */}
        <Panel
          title="Immediate Priorities"
          icon={ClipboardDocumentCheckIcon}
          iconClass="text-[#b10000]"
          trailing={priorities.length > 0 ? <Tally>{priorities.length}</Tally> : undefined}
        >
          {priorities.length === 0 ? (
            <EmptyState title="Nothing flagged for immediate action." />
          ) : (
            <ol className="divide-y divide-gray-100">
              {priorities.map((p: string, i: number) => (
                <li
                  key={i}
                  className="flex gap-2 px-3 py-2 text-[11px] leading-relaxed text-gray-700 transition-colors hover:bg-gray-50/70"
                >
                  <span className="shrink-0 font-bold tabular-nums text-[#b10000]">{i + 1}.</span>
                  {p}
                </li>
              ))}
            </ol>
          )}
        </Panel>

        {/* BRANCH RANKINGS — a track makes the spread between branches visible. */}
        {rankings.length > 0 && (
          <Panel title="Branch Rankings" icon={BuildingStorefrontIcon}>
            <ul className="divide-y divide-gray-100">
              {rankings.map((b: any, i: number) => (
                <li
                  key={i}
                  className="flex items-center gap-2.5 px-3 py-2 transition-colors hover:bg-gray-50/70"
                >
                  <span className="w-4 shrink-0 text-[11px] font-bold tabular-nums text-gray-400">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-gray-800">
                    {b.name}
                  </span>
                  <ScoreBar
                    score={b.healthScore}
                    tone={healthToneForScore(b.healthScore)}
                    className="w-32 shrink-0"
                  />
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        <Panel
          title="Biggest Wins"
          icon={TrophyIcon}
          iconClass="text-emerald-600"
          trailing={wins.length > 0 ? <Tally>{wins.length}</Tally> : undefined}
        >
          {wins.length === 0 ? (
            <EmptyState title="No standout wins this period." />
          ) : (
            <div className="divide-y divide-gray-100">
              {wins.map((w: any, i: number) => (
                <InsightCard key={i} insight={w} defaultOpen />
              ))}
            </div>
          )}
        </Panel>

        <Panel
          title="Biggest Risks"
          icon={ShieldExclamationIcon}
          iconClass="text-red-600"
          trailing={risks.length > 0 ? <Tally>{risks.length}</Tally> : undefined}
        >
          {risks.length === 0 ? (
            <EmptyState title="No significant risks flagged." />
          ) : (
            <div className="divide-y divide-gray-100">
              {risks.map((r: any, i: number) => (
                <InsightCard key={i} insight={r} defaultOpen />
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
