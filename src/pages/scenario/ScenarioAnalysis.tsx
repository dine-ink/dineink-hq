import { useState } from "react";
import { useTabParam } from "@/hooks/useTabParam";
import { useAppSelector } from "@/store";
import {
  BeakerIcon,
  BuildingStorefrontIcon,
  DocumentChartBarIcon,
  RectangleStackIcon,
  ScaleIcon,
  Squares2X2Icon,
} from "@heroicons/react/24/outline";
import ScenariosTab from "./ScenariosTab";
import OverviewTab from "./OverviewTab";
import ComparisonTab from "./ComparisonTab";
import BranchComparisonTab from "./BranchComparisonTab";
import ReportsTab from "./ReportsTab";
import TabStrip from "@/components/common/TabStrip";
import { SegmentButton, Segmented } from "@/components/common/dashboardUi";
import { SCENARIO_PERIODS } from "./scenarioCategories";
import { clampToToday, todayISO } from "@/utils/dates";

const TABS = [
  { label: "Overview", icon: Squares2X2Icon, scope: true, period: true, custom: true },
  { label: "Scenarios", icon: RectangleStackIcon, scope: true, period: false, custom: false },
  { label: "Comparison", icon: ScaleIcon, scope: true, period: true, custom: false },
  { label: "Branch Comparison", icon: BuildingStorefrontIcon, scope: false, period: true, custom: false },
  { label: "Reports", icon: DocumentChartBarIcon, scope: true, period: true, custom: true },
] as const;

const TAB_IDS = TABS.map((t) => t.label) as unknown as readonly (typeof TABS)[number]["label"][];

export default function ScenarioAnalysis() {
  const [activeTab, setActiveTab] = useTabParam(TAB_IDS, "Overview");
  const { branches } = useAppSelector((s) => s.branch);

  /**
   * Scope and period were per-tab state in five tabs, so picking a branch on
   * Overview and switching to Comparison silently reverted to restaurant-wide —
   * the two tabs were then answering about different businesses while looking
   * like one screen.
   *
   * This scope is deliberately NOT the global top-nav branch selector, and that
   * stays true now it lives here: a restaurant-wide custom scenario has to stay
   * visible regardless of which branch the top nav happens to be on.
   */
  const [scopeBranchId, setScopeBranchId] = useState<string>("restaurant");
  const [period, setPeriod] = useState("currentMonth");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const current = TABS.find((t) => t.label === activeTab) ?? TABS[0];

  /**
   * Only Overview and Reports accept a custom range; the comparison tabs take
   * the three fixed periods. Rather than reset the shared control when moving
   * between them, a custom range simply reads as the current month on a tab
   * that cannot express it.
   */
  const comparablePeriod = period === "custom" ? "currentMonth" : period;

  return (
    <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
      <div className="mx-auto flex h-full w-full flex-col gap-2 overflow-hidden">
        <div className="border border-gray-200 bg-white">
          <div className="flex flex-col gap-2 px-3 py-2.5 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-[#b10000]">
                <BeakerIcon className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-[17px] font-bold leading-tight tracking-tight text-gray-900">
                  Scenario Analysis
                </h1>
                <p className="text-[11px] leading-tight text-gray-500">
                  Plan what-if scenarios on top of the finance engine's actuals — a sandbox that
                  never touches live data
                </p>
              </div>
            </div>

            <TabStrip tabs={TABS} value={activeTab} onChange={setActiveTab} />
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-gray-200 bg-gray-50 px-3 py-1.5">
            {current.scope ? (
              <select
                value={scopeBranchId}
                onChange={(e) => setScopeBranchId(e.target.value)}
                aria-label="Scenario scope"
                className="rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-700 outline-none focus:border-[#b10000]"
              >
                <option value="restaurant">Restaurant-wide (all branches)</option>
                {(branches || []).map((b: any) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            ) : (
              <span className="text-[11px] font-semibold text-gray-500">Every branch</span>
            )}

            {current.period && (
              <Segmented>
                {SCENARIO_PERIODS.map((p) => (
                  <SegmentButton
                    key={p.key}
                    active={period === p.key}
                    onClick={() => setPeriod(p.key)}
                  >
                    {p.label}
                  </SegmentButton>
                ))}
                {current.custom && (
                  <SegmentButton active={period === "custom"} onClick={() => setPeriod("custom")}>
                    Custom
                  </SegmentButton>
                )}
              </Segmented>
            )}

            {current.period && current.custom && period === "custom" && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={customFrom}
                  max={customTo || todayISO()}
                  onChange={(e) => setCustomFrom(clampToToday(e.target.value))}
                  aria-label="From date"
                  className="rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] text-gray-700 outline-none focus:border-[#b10000]"
                />
                <span className="text-[11px] text-gray-400">to</span>
                <input
                  type="date"
                  value={customTo}
                  min={customFrom || undefined}
                  max={todayISO()}
                  onChange={(e) => setCustomTo(clampToToday(e.target.value))}
                  aria-label="To date"
                  className="rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] text-gray-700 outline-none focus:border-[#b10000]"
                />
              </div>
            )}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto border border-gray-200 bg-white p-3">
          {activeTab === "Overview" && (
            <OverviewTab
              scopeBranchId={scopeBranchId}
              period={period}
              customFrom={customFrom}
              customTo={customTo}
            />
          )}
          {activeTab === "Scenarios" && <ScenariosTab scopeBranchId={scopeBranchId} />}
          {activeTab === "Comparison" && (
            <ComparisonTab scopeBranchId={scopeBranchId} period={comparablePeriod} />
          )}
          {activeTab === "Branch Comparison" && <BranchComparisonTab period={comparablePeriod} />}
          {activeTab === "Reports" && (
            <ReportsTab
              scopeBranchId={scopeBranchId}
              period={period}
              customFrom={customFrom}
              customTo={customTo}
            />
          )}
        </div>
      </div>
    </main>
  );
}
