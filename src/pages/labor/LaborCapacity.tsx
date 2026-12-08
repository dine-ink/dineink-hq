import { useTabParam } from "@/hooks/useTabParam";
import { UserGroupIcon } from "@heroicons/react/24/outline";
import { useAppSelector } from "@/store";
import StaffingPlanTab from "./StaffingPlanTab";
import CapacitySweepTab from "./CapacitySweepTab";
import StationsTab from "./StationsTab";
import LaborStandardsTab from "./LaborStandardsTab";
import SkillMatrixTab from "./SkillMatrixTab";
import CalibrationTab from "./CalibrationTab";
import TabStrip from "@/components/common/TabStrip";

// Tab shell copied in structure from Forecasting.tsx so the two pages navigate
// identically — same header block, same pill tabs, same scrolling content card.
const TABS = ["Staffing Plan", "Capacity by Hour", "Stations", "Labor Standards", "Skill Matrix", "Calibration"];

export default function LaborCapacity() {
  const [activeTab, setActiveTab] = useTabParam(TABS, "Staffing Plan");
  const { selectedBranch } = useAppSelector((s) => s.branch);

  return (
    <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
      <div className="mx-auto flex h-full w-full flex-col gap-2 overflow-hidden">
        {/* HEADER */}
        <div className="border border-gray-200 bg-white px-3 py-2.5">
          <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-[#b10000]">
                <UserGroupIcon className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-[17px] font-bold leading-tight tracking-tight text-gray-900">
                  Labor &amp; Capacity
                </h1>
                <p className="text-[11px] leading-tight text-gray-500">
                  Station-level workload from your own order history — whether you need more people, more equipment, or more tables
                </p>
              </div>
            </div>

            <TabStrip tabs={TABS} value={activeTab} onChange={setActiveTab} />
          </div>
        </div>

        {/* CONTENT — the tabs draw their own bordered panels, so this region is
            just the scroll container. A white card around cards was one border
            too many, and its p-5 pushed every tab in from the page edge. */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* Every tab here is branch-scoped — stations, equipment, rosters and
              order history all belong to one kitchen, so there is no meaningful
              restaurant-wide view to fall back to. */}
          {!selectedBranch?.id ? (
            <div className="border border-gray-200 bg-white px-3 py-3">
              <p className="text-[12px] font-semibold text-gray-700">Select a branch to continue</p>
              <p className="text-[11px] text-gray-500">
                Kitchen stations, equipment, staff rosters and order history are all per-branch, so
                staffing and capacity can only be analysed one kitchen at a time.
              </p>
            </div>
          ) : (
            <>
              {activeTab === "Staffing Plan" && <StaffingPlanTab />}
              {activeTab === "Capacity by Hour" && <CapacitySweepTab />}
              {activeTab === "Stations" && <StationsTab />}
              {activeTab === "Labor Standards" && <LaborStandardsTab />}
              {activeTab === "Skill Matrix" && <SkillMatrixTab />}
              {activeTab === "Calibration" && <CalibrationTab />}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
