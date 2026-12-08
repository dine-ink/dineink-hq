import { useState } from "react";
import { useTabParam } from "@/hooks/useTabParam";
import { BanknotesIcon, ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import MonthlyExpensesTab from "./MonthlyExpensesTab";
import PaymentDayTrackerTab from "./PaymentDayTrackerTab";
import MonthComparisonTab from "./MonthComparisonTab";
import EbitdaTab from "./EbitdaTab";
import { monthYearLabel } from "./duesShared";
import TabStrip from "@/components/common/TabStrip";

const TABS = ["Monthly Expenses", "Payment Day Tracker", "Month Comparison", "EBITDA"];

export default function DuesTracker() {
  const [activeTab, setActiveTab] = useTabParam(TABS, "Monthly Expenses");
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());

  const goToPrevMonth = () => {
    if (month === 1) {
      setMonth(12);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const goToNextMonth = () => {
    if (month === 12) {
      setMonth(1);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  return (
    <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
      <div className="mx-auto flex h-full w-full flex-col gap-2 overflow-hidden">
        {/* HEADER */}
        <div className="border border-gray-200 bg-white px-3 py-2.5">
          <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-[#b10000]">
                <BanknotesIcon className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-[17px] font-bold leading-tight tracking-tight text-gray-900">Dues Tracker</h1>
                <p className="text-[11px] leading-tight text-gray-500">
                  Monthly expense dues, payment day calendar, month-over-month comparison, and EBITDA
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Month/year stepper — shared across all tabs */}
              <div className="flex items-center gap-1 border border-gray-200 bg-white px-1 py-0.5">
                <button
                  type="button"
                  onClick={goToPrevMonth}
                  aria-label="Previous month"
                  className="flex h-6 w-6 items-center justify-center text-gray-500 transition hover:bg-gray-100"
                >
                  <ChevronLeftIcon className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[104px] text-center text-[11px] font-semibold tabular-nums text-gray-800">
                  {monthYearLabel(month, year)}
                </span>
                <button
                  type="button"
                  onClick={goToNextMonth}
                  aria-label="Next month"
                  className="flex h-6 w-6 items-center justify-center text-gray-500 transition hover:bg-gray-100"
                >
                  <ChevronRightIcon className="h-3.5 w-3.5" />
                </button>
              </div>

              <TabStrip tabs={TABS} value={activeTab} onChange={setActiveTab} />
            </div>
          </div>
        </div>

        {/* CONTENT — the tabs draw their own bordered panels, so this region is
            just the scroll container. A white card around cards was one border
            too many. */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {activeTab === "Monthly Expenses" && <MonthlyExpensesTab month={month} year={year} />}
          {activeTab === "Payment Day Tracker" && <PaymentDayTrackerTab month={month} year={year} />}
          {activeTab === "Month Comparison" && <MonthComparisonTab month={month} year={year} />}
          {activeTab === "EBITDA" && <EbitdaTab month={month} year={year} />}
        </div>
      </div>
    </main>
  );
}
