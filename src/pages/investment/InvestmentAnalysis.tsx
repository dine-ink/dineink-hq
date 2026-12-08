import { useTabParam } from "@/hooks/useTabParam";
import {
  BuildingLibraryIcon,
  BuildingStorefrontIcon,
  DocumentChartBarIcon,
  RectangleStackIcon,
  Squares2X2Icon,
} from "@heroicons/react/24/outline";
import OverviewTab from "./OverviewTab";
import ProjectsTab from "./ProjectsTab";
import BranchComparisonTab from "./BranchComparisonTab";
import ReportsTab from "./ReportsTab";
import TabStrip from "@/components/common/TabStrip";

const TABS = [
  { label: "Overview", icon: Squares2X2Icon },
  { label: "Projects", icon: RectangleStackIcon },
  { label: "Branch Comparison", icon: BuildingStorefrontIcon },
  { label: "Reports", icon: DocumentChartBarIcon },
] as const;

const TAB_IDS = TABS.map((t) => t.label) as unknown as readonly (typeof TABS)[number]["label"][];

export default function InvestmentAnalysis() {
  const [activeTab, setActiveTab] = useTabParam(TAB_IDS, "Overview");

  return (
    <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
      <div className="mx-auto flex h-full w-full flex-col gap-2 overflow-hidden">
        <div className="border border-gray-200 bg-white">
          <div className="flex flex-col gap-2 px-3 py-2.5 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-[#b10000]">
                <BuildingLibraryIcon className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-[17px] font-bold leading-tight tracking-tight text-gray-900">
                  Investment Analysis
                </h1>
                <p className="text-[11px] leading-tight text-gray-500">
                  Evaluate capital investments — new branches, upgrades, renovations — before
                  committing money
                </p>
              </div>
            </div>

            <TabStrip tabs={TABS} value={activeTab} onChange={setActiveTab} />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto border border-gray-200 bg-white p-3">
          {activeTab === "Overview" && <OverviewTab />}
          {activeTab === "Projects" && <ProjectsTab />}
          {activeTab === "Branch Comparison" && <BranchComparisonTab />}
          {activeTab === "Reports" && <ReportsTab />}
        </div>
      </div>
    </main>
  );
}
