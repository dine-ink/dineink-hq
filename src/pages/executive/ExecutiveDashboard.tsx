import { useEffect, useState } from "react";
import { useTabParam } from "@/hooks/useTabParam";
import { useAppSelector } from "@/store";
import {
  useGetExecutivePreferencesQuery,
  useSaveExecutivePreferencesMutation,
} from "@/store/api/executiveApi";
import {
  ArrowTrendingUpIcon,
  BuildingStorefrontIcon,
  ClipboardDocumentCheckIcon,
  DocumentChartBarIcon,
  Squares2X2Icon,
} from "@heroicons/react/24/outline";
import OverviewTab from "./OverviewTab";
import ScorecardsTab from "./ScorecardsTab";
import MultiBranchTab from "./MultiBranchTab";
import TimelineTab from "./TimelineTab";
import ReportsTab from "./ReportsTab";
import TabStrip from "@/components/common/TabStrip";
import { SegmentButton, Segmented } from "@/components/common/dashboardUi";
import { GRANULARITY_OPTIONS, PERIOD_OPTIONS } from "./executiveCategories";

const TABS = [
  { label: "Overview", icon: Squares2X2Icon, scope: true, period: true, granularity: false },
  { label: "Scorecards", icon: ClipboardDocumentCheckIcon, scope: true, period: true, granularity: false },
  { label: "Multi-Branch", icon: BuildingStorefrontIcon, scope: false, period: true, granularity: false },
  { label: "Timeline", icon: ArrowTrendingUpIcon, scope: true, period: false, granularity: true },
  { label: "Reports", icon: DocumentChartBarIcon, scope: true, period: true, granularity: false },
] as const;

const TAB_IDS = TABS.map((t) => t.label) as unknown as readonly (typeof TABS)[number]["label"][];

const SELECTABLE_PERIODS = PERIOD_OPTIONS.filter((p) => p.key !== "custom");

export default function ExecutiveDashboard() {
  const [activeTab, setActiveTab] = useTabParam(TAB_IDS, "Overview");
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);
  const restaurantId = user?.restaurantId as number;

  /**
   * Scope, period and granularity used to be per-tab state, so choosing
   * "Current Quarter" on the Overview and switching to Scorecards silently
   * dropped you back to the current month — two tabs answering different
   * questions while looking like one screen. They are one control now.
   */
  const [scope, setScope] = useState<"branch" | "restaurant">("branch");
  const [period, setPeriod] = useState("currentMonth");
  const [granularity, setGranularity] = useState("monthly");

  // `defaultPeriod` is a saved preference, so it has to be seeded and persisted
  // wherever the period control lives — which is here now rather than in the
  // Overview tab. `pinnedKpis` stays with the Overview, which owns that layout.
  const { data: preferences } = useGetExecutivePreferencesQuery(
    { restaurantId },
    { skip: !restaurantId },
  );
  const [savePreferences] = useSaveExecutivePreferencesMutation();

  useEffect(() => {
    if (preferences?.defaultPeriod) setPeriod(preferences.defaultPeriod);
  }, [preferences]);

  /**
   * Optimistic, like the Overview's pin reorder: the period applies on screen
   * first and rolls back if the save is rejected, so a failure reads as the
   * control snapping back rather than as the app quietly forgetting.
   */
  const changePeriod = async (next: string) => {
    if (next === period) return;
    const previous = period;
    setPeriod(next);
    if (!restaurantId) return;
    try {
      await savePreferences({ restaurantId, defaultPeriod: next }).unwrap();
    } catch (error) {
      console.error("[executive] could not save default period:", error);
      setPeriod(previous);
    }
  };

  const current = TABS.find((t) => t.label === activeTab) ?? TABS[0];

  return (
    <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
      <div className="mx-auto flex h-full w-full flex-col gap-2 overflow-hidden">
        <div className="border border-gray-200 bg-white">
          <div className="flex flex-col gap-2 px-3 py-2.5 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-[#b10000]">
                <Squares2X2Icon className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-[17px] font-bold leading-tight tracking-tight text-gray-900">
                  Executive Dashboard
                </h1>
                <p className="text-[11px] leading-tight text-gray-500">
                  Actuals, Budget, Scenario, Forecast and Investment — unified into one executive
                  view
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
                {SELECTABLE_PERIODS.map((p) => (
                  <SegmentButton
                    key={p.key}
                    active={period === p.key}
                    onClick={() => changePeriod(p.key)}
                  >
                    {p.label}
                  </SegmentButton>
                ))}
              </Segmented>
            )}

            {current.granularity && (
              <Segmented>
                {GRANULARITY_OPTIONS.map((g) => (
                  <SegmentButton
                    key={g.key}
                    active={granularity === g.key}
                    onClick={() => setGranularity(g.key)}
                  >
                    {g.label}
                  </SegmentButton>
                ))}
              </Segmented>
            )}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto border border-gray-200 bg-white p-3">
          {activeTab === "Overview" && <OverviewTab scope={scope} period={period} />}
          {activeTab === "Scorecards" && <ScorecardsTab scope={scope} period={period} />}
          {activeTab === "Multi-Branch" && <MultiBranchTab period={period} />}
          {activeTab === "Timeline" && <TimelineTab scope={scope} granularity={granularity} />}
          {activeTab === "Reports" && <ReportsTab scope={scope} period={period} />}
        </div>
      </div>
    </main>
  );
}
