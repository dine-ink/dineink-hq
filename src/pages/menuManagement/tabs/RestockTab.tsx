import { ArchiveBoxIcon } from "@heroicons/react/24/outline";
import MobileTableCards from "@/components/common/MobileTableCards";
import {
  TURNOVER_NOT_COMPUTABLE,
  type InventoryAnalytics,
} from "@/pages/menuManagement/useInventoryAnalytics";
import { Pagination, usePagination } from "@/design";
import { Panel, Segmented, SegmentButton } from "@/components/common/dashboardUi";

/**
 * Weekly restock sheets — opening stock, purchases, consumption and closing
 * stock per ingredient, with the spreadsheet upload that fills them in.
 *
 * Extracted from MenuManagement.tsx as part of breaking up a 6,000-line
 * component. Four of the ten values it referenced were derived figures shared
 * with Analytics and Item Mapping; those became useInventoryAnalytics, and the
 * tab takes that one object rather than four separate props.
 */

/** The sheet's columns, with the numeric ones right-aligned as a set. */
const COLUMNS: { label: string; numeric?: boolean }[] = [
  { label: "Ingredient" },
  { label: "Category" },
  { label: "Unit" },
  { label: "Opening Qty", numeric: true },
  { label: "Opening Value", numeric: true },
  { label: "Purchase Qty", numeric: true },
  { label: "Expense", numeric: true },
  { label: "Closing", numeric: true },
  { label: "Week Purchase", numeric: true },
];

interface RestockMonth {
  key: string;
  label: string;
}

interface RestockTabProps {
  analytics: InventoryAnalytics;
  restocks: any[];
  selectedWeek: string;
  setSelectedWeek: (week: string) => void;
  /** Only the weeks this month's upload actually contains. */
  availableWeeks: string[];
  months: RestockMonth[];
  selectedMonthKey: string;
  setSelectedMonthKey: (key: string) => void;
  uploadingRestock: boolean;
  downloadInventoryTemplate: () => void;
  handleUploadRestockSheet: (e: any) => void;
}

export default function RestockTab({ analytics, restocks, selectedWeek, setSelectedWeek, availableWeeks, months, selectedMonthKey, setSelectedMonthKey, uploadingRestock, downloadInventoryTemplate, handleUploadRestockSheet }: RestockTabProps) {
  // Aliased back to the names the markup already used, so this is a move
  // rather than a rewrite.
  const { avgFoodCost, inventoryValue, inventoryTurnover, totalConsumptionValue } =
    analytics;

  const restockPager = usePagination(restocks ?? [], 10);
  const rupees = (v: any) => `₹${Number(v || 0).toLocaleString("en-IN")}`;

  return (
            <div className="space-y-2">
              {/* ================= KPI STRIP ================= */}
              {/* The tab's own "Restock Analytics / Inventory purchase & stock
                  tracking" hero is gone: the page header directly above says the
                  same thing, and between the icon tile, the 24px title and the
                  four tinted KPI cards it was costing roughly a fifth of the
                  screen. The four figures survive as one divided strip — same
                  numbers, one row instead of a wall of coloured boxes. */}

              <div className="grid grid-cols-2 divide-x divide-y divide-gray-200 overflow-hidden border border-gray-200 bg-white lg:grid-cols-4 lg:divide-y-0">
                {/* Food cost is the one figure here that reads as a risk rather
                    than a fact, so it keeps its colour; the other three are
                    money and counts and stay neutral. */}
                <div className="px-3 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
                    Food Cost
                  </p>
                  <p className="mt-0.5 text-[15px] font-bold leading-tight tabular-nums text-red-600">
                    {avgFoodCost}%
                  </p>
                </div>

                <div className="px-3 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
                    Inventory
                  </p>
                  <p className="mt-0.5 text-[15px] font-bold leading-tight tabular-nums text-gray-900">
                    {rupees(inventoryValue)}
                  </p>
                </div>

                <div className="px-3 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
                    Turnover
                  </p>
                  {/* The "x" is part of a number, so it only belongs on one.
                      With no stock on hand the hook reports not-computable, and
                      "—x" would read as a broken figure rather than a missing
                      one. */}
                  <p className="mt-0.5 text-[15px] font-bold leading-tight tabular-nums text-gray-900">
                    {inventoryTurnover === TURNOVER_NOT_COMPUTABLE
                      ? inventoryTurnover
                      : `${inventoryTurnover}x`}
                  </p>
                </div>

                <div className="px-3 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
                    Usage
                  </p>
                  <p className="mt-0.5 text-[15px] font-bold leading-tight tabular-nums text-gray-900">
                    {rupees(totalConsumptionValue)}
                  </p>
                </div>
              </div>

              {/* ================= SHEET ================= */}

              <Panel
                icon={ArchiveBoxIcon}
                title="Inventory Sheet"
                trailing={
                  /* Template and upload sit inline in the header strip rather
                     than as a dropzone: a dashed drop target with a big icon is
                     a screenful of empty space for one file picker. The hidden
                     input is unchanged, so the accept/onChange wiring is too. */
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    {/* The month was printed from `new Date()` and the tab
                        could only ever show the current one, even though the
                        payload carries every month the branch has uploaded. */}
                    <select
                      value={selectedMonthKey}
                      onChange={(e) => setSelectedMonthKey(e.target.value)}
                      aria-label="Inventory sheet month"
                      className="h-7 border border-gray-200 bg-white px-2 text-[11px] font-semibold tabular-nums text-gray-700 outline-none focus:border-red-300"
                    >
                      {months.map((m) => (
                        <option key={m.key} value={m.key}>
                          {m.label}
                        </option>
                      ))}
                    </select>

                    {/* Only the weeks this month's sheet actually has. Weeks 1–5
                        were offered unconditionally, so a three-sheet month
                        showed two buttons that led nowhere. */}
                    {availableWeeks.length > 0 ? (
                      <Segmented>
                        {availableWeeks.map((week) => (
                          <SegmentButton
                            key={week}
                            active={selectedWeek === week}
                            onClick={() => setSelectedWeek(week)}
                          >
                            Week {week.replace("week", "")}
                          </SegmentButton>
                        ))}
                      </Segmented>
                    ) : (
                      <span className="text-[10px] text-gray-400">No sheets uploaded</span>
                    )}

                    <button
                      onClick={downloadInventoryTemplate}
                      className="border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-700 transition hover:bg-gray-50"
                    >
                      Restock Template
                    </button>

                    <label className="flex cursor-pointer items-center bg-[#b10000] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000]">
                      {uploadingRestock ? "Uploading..." : "Upload Restock"}

                      <input
                        type="file"
                        accept=".xlsx,.xls"
                        onChange={handleUploadRestockSheet}
                        className="hidden"
                      />
                    </label>
                  </div>
                }
              >
                <div className="overflow-auto">
                  <MobileTableCards>
                  <table className="min-w-full">
                    {/* HEADER */}

                    <thead className="sticky top-0 z-10 bg-gray-50">
                      <tr>
                        {COLUMNS.map(({ label, numeric }) => (
                          <th
                            key={label}
                            className={`whitespace-nowrap border-b border-gray-200 px-3 py-2 text-[10px] font-bold uppercase tracking-wide text-gray-500 ${numeric ? "text-right" : "text-left"}`}
                          >
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    {/* BODY */}

                    <tbody>
                      {/* Guarded on the page's own rows, not on the unpaged
                          array: the two could disagree, and it is the paged
                          rows that get rendered below. */}
                      {restockPager.pageRows.length ? (
                        restockPager.pageRows.map((row: any, index: number) => (
                          <tr
                            key={index}
                            className="border-b border-gray-100 transition hover:bg-gray-50"
                          >
                            {/* INGREDIENT */}
                            {/* The "Inventory Item" second line under every name
                                was the same constant on every row — a repeated
                                caption that told the reader nothing. */}

                            <td className="px-3 py-1.5 text-[12px] font-semibold text-gray-900">
                              {row.Ingredient}
                            </td>

                            {/* CATEGORY */}

                            <td className="px-3 py-1.5">
                              <div className="inline-flex bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-700">
                                {row.Category}
                              </div>
                            </td>

                            {/* UNIT */}

                            <td className="px-3 py-1.5 text-[12px] text-gray-700">
                              {row.Unit}
                            </td>

                            {/* OPENING */}

                            <td className="px-3 py-1.5 text-right text-[12px] tabular-nums text-gray-700">
                              {row.OpeningStockQty}
                            </td>

                            {/* OPENING VALUE */}
                            {/* Five money columns in four different colours read
                                as decoration, not signal. Only the two that are
                                money going out keep a colour; stock values are
                                facts and stay neutral. */}

                            <td className="px-3 py-1.5 text-right text-[12px] font-semibold tabular-nums text-gray-900">
                              {rupees(row.OpeningStockValue)}
                            </td>

                            {/* PURCHASE */}

                            <td className="px-3 py-1.5 text-right text-[12px] tabular-nums text-gray-700">
                              {row.Week1PurchaseQty}
                            </td>

                            {/* EXPENSE */}

                            <td className="px-3 py-1.5 text-right text-[12px] font-semibold tabular-nums text-red-600">
                              {rupees(row.Week1Expense)}
                            </td>

                            {/* CLOSING */}

                            <td className="px-3 py-1.5 text-right text-[12px] font-semibold tabular-nums text-gray-900">
                              {rupees(row.Week1ClosingValue)}
                            </td>

                            {/* WEEK PURCHASE — the sheet's own "Week Purchase"
                                column. The header used to read "Monthly
                                Purchase" over it; this sheet covers one week.
                                The "RM Expense" column that followed has gone:
                                it was sourced from the same field as Expense
                                two columns to the left, so it printed an
                                identical number under a different name. */}

                            <td className="px-3 py-1.5 text-right text-[12px] font-semibold tabular-nums text-gray-900">
                              {rupees(row.WeekPurchaseAmount)}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td
                            colSpan={10}
                            className="px-3 py-3 text-[11px] text-gray-400"
                          >
                            No inventory data available
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  </MobileTableCards>
                </div>
                <Pagination
                  page={restockPager.page}
                  totalPages={restockPager.totalPages}
                  onPageChange={restockPager.setPage}
                  pageSize={restockPager.pageSize}
                  onPageSizeChange={restockPager.setPageSize}
                  range={{ from: restockPager.from, to: restockPager.to, total: restockPager.total, noun: "restocks" }}
                />
              </Panel>
            </div>
  );
}
