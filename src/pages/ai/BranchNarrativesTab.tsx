import { useAppSelector } from "@/store";
import { useGetAiBranchNarrativesQuery } from "@/store/api/aiApi";
import { healthToneForScore } from "./aiCategories";
import { EmptyState, Panel, ScoreBar, SkeletonRows } from "@/components/common/dashboardUi";
import { BuildingStorefrontIcon } from "@heroicons/react/24/outline";

const SECTIONS = [
  { key: "strengths", label: "Strengths", head: "text-emerald-700", dot: "bg-emerald-500" },
  { key: "risks", label: "Risks", head: "text-red-700", dot: "bg-red-500" },
  { key: "opportunities", label: "Opportunities", head: "text-blue-700", dot: "bg-blue-500" },
] as const;

export default function BranchNarrativesTab({ period }: { period: string }) {
  const { user } = useAppSelector((s) => s.auth);

  const { data: narratives = [], isFetching: loading } = useGetAiBranchNarrativesQuery(
    { restaurantId: user?.restaurantId as number, period },
    { skip: !user?.restaurantId },
  );

  if (loading) {
    return (
      <Panel title="Branch Narratives" icon={BuildingStorefrontIcon}>
        <SkeletonRows count={4} />
      </Panel>
    );
  }

  if (narratives.length === 0) {
    return (
      <Panel title="Branch Narratives" icon={BuildingStorefrontIcon}>
        <EmptyState title="Narratives appear once more than one branch has data for this period." />
      </Panel>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
      {narratives.map((n) => (
        <section
          key={n.branchId}
          className="overflow-hidden border border-gray-200 bg-white"
        >
          <header className="flex items-center gap-3 border-b border-gray-200 bg-gray-50 px-3 py-2">
            <h4 className="min-w-0 flex-1 truncate text-[12px] font-bold text-gray-900">
              {n.branchName}
            </h4>
            <ScoreBar
              score={n.healthScore}
              tone={healthToneForScore(n.healthScore)}
              className="w-28 shrink-0"
            />
          </header>

          <p className="border-b border-gray-100 px-3 py-2 text-[11px] leading-relaxed text-gray-700">
            {n.narrative}
          </p>

          <div className="divide-y divide-gray-100">
            {SECTIONS.map(({ key, label, head, dot }) => {
              const items: string[] = n[key] ?? [];
              if (items.length === 0) return null;

              return (
                <div key={key} className="px-3 py-2">
                  <p className={`text-[10px] font-bold uppercase tracking-wide ${head}`}>{label}</p>
                  <ul className="mt-1 space-y-0.5">
                    {items.map((item: string, i: number) => (
                      <li key={i} className="flex gap-1.5 text-[11px] leading-relaxed text-gray-700">
                        <span className={`mt-1.5 h-1 w-1 shrink-0 rounded-full ${dot}`} />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
