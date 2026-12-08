import { useState } from "react";
import { useTabParam } from "@/hooks/useTabParam";
import { useAppSelector } from "@/store";
import {
  BuildingStorefrontIcon,
  ChatBubbleLeftRightIcon,
  ClipboardDocumentListIcon,
  ClockIcon,
  DocumentChartBarIcon,
  LightBulbIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";
import BriefTab from "./BriefTab";
import InsightsTab from "./InsightsTab";
import BranchNarrativesTab from "./BranchNarrativesTab";
import AskTab from "./AskTab";
import TimelineTab from "./TimelineTab";
import ReportsTab from "./ReportsTab";
import TabStrip from "@/components/common/TabStrip";
import { SegmentButton, Segmented } from "@/components/common/dashboardUi";
import { PERIOD_OPTIONS } from "./aiCategories";

const TABS = [
  { label: "Executive Brief", icon: ClipboardDocumentListIcon, scope: true, period: true },
  { label: "Insights", icon: LightBulbIcon, scope: true, period: true },
  { label: "Branch Narratives", icon: BuildingStorefrontIcon, scope: false, period: true },
  { label: "Ask AI", icon: ChatBubbleLeftRightIcon, scope: false, period: true },
  { label: "Timeline", icon: ClockIcon, scope: false, period: false },
  { label: "Reports", icon: DocumentChartBarIcon, scope: false, period: true },
] as const;

const TAB_IDS = TABS.map((t) => t.label) as unknown as readonly (typeof TABS)[number]["label"][];

export default function AIAdvisorDashboard() {
  const [activeTab, setActiveTab] = useTabParam(TAB_IDS, "Executive Brief");
  const { selectedBranch } = useAppSelector((s) => s.branch);

  /**
   * Scope and period used to be per-tab state, so setting "Current Quarter" on
   * the brief and switching to Insights silently dropped you back to the
   * current month — the two tabs were then answering different questions while
   * looking like one screen. They are one control now, owned here.
   */
  const [scope, setScope] = useState<"branch" | "restaurant">("branch");
  const [period, setPeriod] = useState("currentMonth");

  const current = TABS.find((t) => t.label === activeTab) ?? TABS[0];

  return (
    <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
      <div className="mx-auto flex h-full w-full flex-col gap-2 overflow-hidden">
        <div className="border border-gray-200 bg-white">
          <div className="flex flex-col gap-2 px-3 py-2.5 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-[#b10000]">
                <SparklesIcon className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-[17px] font-bold leading-tight tracking-tight text-gray-900">
                  AI Financial Advisor
                </h1>
                <p className="text-[11px] leading-tight text-gray-500">
                  Insights, risks and opportunities from Actuals, Budget, Scenario, Forecast and
                  Investment data
                </p>
              </div>
            </div>

            <TabStrip tabs={TABS} value={activeTab} onChange={setActiveTab} />
          </div>

          {(current.scope || current.period) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-gray-200 bg-gray-50 px-3 py-1.5">
              {current.scope ? (
                <Segmented>
                  <SegmentButton active={scope === "branch"} onClick={() => setScope("branch")}>
                    {selectedBranch?.name || "This Branch"}
                  </SegmentButton>
                  <SegmentButton
                    active={scope === "restaurant"}
                    onClick={() => setScope("restaurant")}
                  >
                    Entire Restaurant
                  </SegmentButton>
                </Segmented>
              ) : (
                <span className="text-[11px] font-semibold text-gray-500">Entire Restaurant</span>
              )}

              {current.period && (
                <Segmented>
                  {PERIOD_OPTIONS.map((p) => (
                    <SegmentButton
                      key={p.key}
                      active={period === p.key}
                      onClick={() => setPeriod(p.key)}
                    >
                      {p.label}
                    </SegmentButton>
                  ))}
                </Segmented>
              )}
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto border border-gray-200 bg-white p-3">
          {activeTab === "Executive Brief" && <BriefTab scope={scope} period={period} />}
          {activeTab === "Insights" && <InsightsTab scope={scope} period={period} />}
          {activeTab === "Branch Narratives" && <BranchNarrativesTab period={period} />}
          {activeTab === "Ask AI" && <AskTab period={period} />}
          {activeTab === "Timeline" && <TimelineTab />}
          {activeTab === "Reports" && <ReportsTab period={period} />}
        </div>
      </div>
    </main>
  );
}
