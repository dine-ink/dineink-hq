import { useState } from "react";
import { useAppDispatch, useAppSelector } from "@/store";
import { aiApi } from "@/store/api/aiApi";
import { ASK_QUESTIONS } from "./aiCategories";
import { MetricChip, ScreenLink } from "./aiUi";
import { EmptyState, Panel, Skeleton } from "@/components/common/dashboardUi";
import { ChatBubbleLeftRightIcon, TrashIcon } from "@heroicons/react/24/outline";

export default function AskTab({ period }: { period: string }) {
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);
  const dispatch = useAppDispatch();

  const [percentage, setPercentage] = useState(10);
  const [pending, setPending] = useState<string | null>(null);
  const [history, setHistory] = useState<any[]>([]);

  const branchParam = selectedBranch?.id ? `&branchId=${selectedBranch.id}` : "";

  /**
   * Asked on a button press, so `initiate` rather than a hook query — the
   * answers accumulate into a history list rather than replacing one another.
   *
   * Going through the cache means asking the same question twice in a row does
   * not cost two model calls, which on this screen is easy to do by accident:
   * the buttons are right there and nothing about them says "expensive".
   */
  const ask = async (key: string, label: string, needsPercentage: boolean) => {
    if (!user?.restaurantId) return;
    setPending(label.replace("X", String(percentage)));
    try {
      const query = needsPercentage
        ? `percentage=${percentage}&period=${period}`
        : `period=${period}${branchParam}`;
      const answer = await dispatch(
        aiApi.endpoints.askAi.initiate({ restaurantId: user.restaurantId, key, query }),
      ).unwrap();
      setHistory((prev) => [answer, ...prev]);
    } catch {
      // fetch error — silently ignored
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="space-y-2">
      <Panel
        title="Ask the advisor"
        icon={ChatBubbleLeftRightIcon}
        iconClass="text-[#b10000]"
        trailing={
          <label className="flex items-center gap-1.5 text-[10px] font-semibold text-gray-500">
            Sales change %
            <input
              type="number"
              value={percentage}
              onChange={(e) => setPercentage(Number(e.target.value))}
              className="w-12 rounded border border-gray-200 bg-white px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-gray-900 outline-none focus:border-[#b10000]"
            />
          </label>
        }
      >
        <div className="grid grid-cols-1 gap-px bg-gray-100 sm:grid-cols-2 lg:grid-cols-3">
          {ASK_QUESTIONS.map((q) => {
            const label = q.label.replace("X", String(percentage));
            return (
              <button
                key={q.key}
                type="button"
                onClick={() => ask(q.key, q.label, q.needsPercentage)}
                disabled={!!pending}
                className="bg-white px-3 py-2 text-left text-[11px] font-semibold text-gray-700 transition hover:bg-[#b10000]/5 hover:text-[#b10000] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {label}
              </button>
            );
          })}
        </div>
      </Panel>

      {/* ANSWERS — newest first, so a fresh answer lands directly under the questions. */}
      <Panel
        title="Answers"
        trailing={
          history.length > 0 ? (
            <button
              type="button"
              onClick={() => setHistory([])}
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-gray-400 transition hover:text-red-600"
            >
              <TrashIcon className="h-3 w-3" />
              Clear
            </button>
          ) : undefined
        }
      >
        {pending && (
          <div className="space-y-1.5 px-3 py-2.5">
            <p className="text-[11px] font-semibold text-gray-700">{pending}</p>
            <Skeleton className="h-2.5 w-4/5" />
            <Skeleton className="h-2.5 w-3/5" />
          </div>
        )}

        {history.length === 0 && !pending && (
          <EmptyState title="Pick a question above to get a data-backed answer." />
        )}

        {history.length > 0 && (
          <div className="divide-y divide-gray-100">
            {history.map((a, i) => (
              <div key={i} className="px-3 py-2.5">
                <p className="text-[11px] font-semibold text-gray-500">{a.question}</p>
                <p className="mt-1 text-[12px] leading-relaxed text-gray-900">{a.answer}</p>

                {(a.supportingMetrics?.length > 0 || a.relatedScreens?.length > 0) && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {a.supportingMetrics?.map((m: any, j: number) => (
                      <MetricChip key={j} metric={m} />
                    ))}
                    {a.relatedScreens?.length > 0 && (
                      <>
                        <span className="text-[10px] font-semibold text-gray-400">Open</span>
                        {a.relatedScreens.map((s: string, j: number) => (
                          <ScreenLink key={j} to={s} />
                        ))}
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
