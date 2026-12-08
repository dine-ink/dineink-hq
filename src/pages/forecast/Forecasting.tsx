import { useState } from "react";
import { useTabParam } from "@/hooks/useTabParam";
import { useAppSelector } from "@/store";
import {
  ArchiveBoxIcon,
  BuildingStorefrontIcon,
  ChartBarSquareIcon,
  ClockIcon,
  DocumentChartBarIcon,
  PresentationChartLineIcon,
  Squares2X2Icon,
} from "@heroicons/react/24/outline";
import OverviewTab from "./OverviewTab";
import BranchComparisonTab from "./BranchComparisonTab";
import AccuracyTab from "./AccuracyTab";
import ReportsTab from "./ReportsTab";
import PeakHourForecastTab from "./PeakHourForecastTab";
import DemandForecastTab from "./DemandForecastTab";
import InventoryForecastTab from "./InventoryForecastTab";
import TabStrip from "@/components/common/TabStrip";
import { SegmentButton, Segmented } from "@/components/common/dashboardUi";
import { MODEL_OPTIONS, PERIOD_OPTIONS } from "./forecastCategories";

const TABS = [
  { label: "Overview", icon: Squares2X2Icon, scope: true, period: true, model: true },
  { label: "Branch Comparison", icon: BuildingStorefrontIcon, scope: false, period: true, model: true },
  { label: "Peak Hour", icon: ClockIcon, scope: true, period: true, model: true },
  { label: "Demand", icon: ChartBarSquareIcon, scope: true, period: true, model: true },
  { label: "Inventory", icon: ArchiveBoxIcon, scope: true, period: false, model: true },
  { label: "Accuracy", icon: PresentationChartLineIcon, scope: true, period: false, model: false },
  { label: "Reports", icon: DocumentChartBarIcon, scope: true, period: true, model: true },
] as const;

const TAB_IDS = TABS.map((t) => t.label) as unknown as readonly (typeof TABS)[number]["label"][];

export default function Forecasting() {
  const [activeTab, setActiveTab] = useTabParam(TAB_IDS, "Overview");
  const { selectedBranch } = useAppSelector((s) => s.branch);

  /**
   * Scope, period and model were per-tab state in all seven tabs, so choosing
   * "Seasonal / Next Quarter" on the Overview and switching to Peak Hour
   * silently reverted to "Historical Trend / Next Month" — the two tabs were
   * then forecasting different futures while looking like one screen. On a
   * forecasting page that is worse than a cosmetic problem: which model
   * produced a number is part of reading it.
   */
  const [scope, setScope] = useState<"branch" | "restaurant">("branch");
  const [period, setPeriod] = useState("NEXT_MONTH");
  const [model, setModel] = useState("HISTORICAL_TREND");

  const current = TABS.find((t) => t.label === activeTab) ?? TABS[0];

  return (
    <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
      <div className="mx-auto flex h-full w-full flex-col gap-2 overflow-hidden">
        <div className="border border-gray-200 bg-white">
          <div className="flex flex-col gap-2 px-3 py-2.5 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-[#b10000]">
                <PresentationChartLineIcon className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-[17px] font-bold leading-tight tracking-tight text-gray-900">
                  Forecasting
                </h1>
                <p className="text-[11px] leading-tight text-gray-500">
                  Predicted future performance from your own historical data — forecasts never
                  overwrite actuals
                </p>
              </div>
            </div>

            <TabStrip tabs={TABS} value={activeTab} onChange={setActiveTab} />
          </div>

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

            {current.model && (
              <Segmented>
                {MODEL_OPTIONS.map((m) => (
                  <SegmentButton key={m.key} active={model === m.key} onClick={() => setModel(m.key)}>
                    {m.label}
                  </SegmentButton>
                ))}
              </Segmented>
            )}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto border border-gray-200 bg-white p-3">
          {activeTab === "Overview" && <OverviewTab scope={scope} period={period} model={model} />}
          {activeTab === "Branch Comparison" && <BranchComparisonTab period={period} model={model} />}
          {activeTab === "Peak Hour" && <PeakHourForecastTab scope={scope} period={period} model={model} />}
          {activeTab === "Demand" && <DemandForecastTab scope={scope} period={period} model={model} />}
          {activeTab === "Inventory" && <InventoryForecastTab scope={scope} model={model} />}
          {activeTab === "Accuracy" && <AccuracyTab scope={scope} />}
          {activeTab === "Reports" && <ReportsTab scope={scope} period={period} model={model} />}
        </div>
      </div>
    </main>
  );
}
