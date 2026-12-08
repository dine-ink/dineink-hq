import { useState } from "react";
import { useTabParam } from "@/hooks/useTabParam";
import {
  BuildingStorefrontIcon,
  ChartBarSquareIcon,
  DocumentChartBarIcon,
  RectangleStackIcon,
  Squares2X2Icon,
} from "@heroicons/react/24/outline";
import BudgetsTab from "./BudgetsTab";
import OverviewTab from "./OverviewTab";
import BranchComparisonTab from "./BranchComparisonTab";
import ReportsTab from "./ReportsTab";
import TabStrip from "@/components/common/TabStrip";
import { SegmentButton, Segmented } from "@/components/common/dashboardUi";
import { BUDGET_PERIODS } from "./budgetCategories";
import { clampToToday, todayISO } from "@/utils/dates";

const TABS = [
  { label: "Overview", icon: Squares2X2Icon, period: true, custom: true },
  { label: "Budgets", icon: RectangleStackIcon, period: false, custom: false },
  { label: "Branch Comparison", icon: BuildingStorefrontIcon, period: true, custom: false },
  { label: "Reports", icon: DocumentChartBarIcon, period: true, custom: true },
] as const;

const TAB_IDS = TABS.map((t) => t.label) as unknown as readonly (typeof TABS)[number]["label"][];

export default function BudgetVsActual() {
  const [activeTab, setActiveTab] = useTabParam(TAB_IDS, "Overview");

  /**
   * Period was per-tab state in three tabs, so choosing "Current Quarter" on
   * the Overview and switching to Branch Comparison silently reverted to the
   * current month — the two tabs were then measuring different windows while
   * looking like one screen.
   */
  const [period, setPeriod] = useState("currentMonth");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const current = TABS.find((t) => t.label === activeTab) ?? TABS[0];

  /**
   * Branch Comparison takes the three fixed periods only. Rather than reset the
   * shared control when moving between tabs, a custom range reads as the
   * current month on a tab that cannot express it.
   */
  const comparablePeriod = period === "custom" ? "currentMonth" : period;

  return (
    <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
      <div className="mx-auto flex h-full w-full flex-col gap-2 overflow-hidden">
        <div className="border border-gray-200 bg-white">
          <div className="flex flex-col gap-2 px-3 py-2.5 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-[#b10000]">
                <ChartBarSquareIcon className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-[17px] font-bold leading-tight tracking-tight text-gray-900">
                  Budget vs Actual
                </h1>
                <p className="text-[11px] leading-tight text-gray-500">
                  Plan budgets and track performance against the finance engine's actuals
                </p>
              </div>
            </div>

            <TabStrip tabs={TABS} value={activeTab} onChange={setActiveTab} />
          </div>

          {current.period && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-gray-200 bg-gray-50 px-3 py-1.5">
              <Segmented>
                {BUDGET_PERIODS.map((p) => (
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

              {current.custom && period === "custom" && (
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
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto border border-gray-200 bg-white p-3">
          {activeTab === "Overview" && (
            <OverviewTab period={period} customFrom={customFrom} customTo={customTo} />
          )}
          {activeTab === "Budgets" && <BudgetsTab />}
          {activeTab === "Branch Comparison" && <BranchComparisonTab period={comparablePeriod} />}
          {activeTab === "Reports" && (
            <ReportsTab period={period} customFrom={customFrom} customTo={customTo} />
          )}
        </div>
      </div>
    </main>
  );
}
