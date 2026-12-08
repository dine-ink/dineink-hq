import {
  ChartBarIcon,
  ChartPieIcon,
  ArchiveBoxIcon,
  ArrowPathRoundedSquareIcon,
  CubeTransparentIcon,
  BanknotesIcon,
  BellAlertIcon,
} from "@heroicons/react/24/outline";
import { useState } from "react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";
import MobileTableCards from "@/components/common/MobileTableCards";
import {
  Panel,
  Tally,
  EmptyState,
  ScoreBar,
  Segmented,
  SegmentButton,
} from "@/components/common/dashboardUi";
import { formatQty } from "@/utils/units";
import { chartPalette } from "@/design";
import { tooltipFormatter } from "@/utils/chartFormatters";
import { useNavigate } from "react-router-dom";
import type { InventoryAnalytics } from "@/pages/menuManagement/useInventoryAnalytics";
import {
  TURNOVER_NOT_COMPUTABLE,
  formatUsagePct,
  usageShares,
} from "@/pages/menuManagement/useInventoryAnalytics";
import { Pagination, usePagination } from "@/design";

/**
 * Ingredient consumption analytics — what the kitchen actually used, what it
 * cost, and which ingredients dominate the bill.
 *
 * Extracted from MenuManagement.tsx as part of breaking up a 6,000-line
 * component. It came out cheaply because the arithmetic had already moved to
 * useInventoryAnalytics: of the eight values it borrowed from the parent, four
 * were derived figures now reachable through that one object, and three more
 * (the chart's view mode, the category filter, and the router) were used by no
 * other tab and came down with it. What is left as props is the ingredient list
 * the page still passes down and the alert set it assembles.
 */

interface AnalyticsTabProps {
  analytics: InventoryAnalytics;
  /**
   * Read by the page that renders this tab, not by the tab: the stock value it
   * used to reduce here now comes off `analytics`. Kept on the interface so the
   * call site does not have to change with it.
   */
  allIngredients: any[];
  aiAlerts: any[];
}

/** Alerts beyond this are counted in the header rather than dropped in silence. */
const ALERT_LIMIT = 6;

export default function AnalyticsTab({ analytics, aiAlerts }: AnalyticsTabProps) {
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useState("pie");
  const [selectedCategory, setSelectedCategory] = useState("all");

  // Aliased back to the names the markup already used, so this is a move
  // rather than a rewrite.
  const {
    ingredientAnalytics,
    avgFoodCost,
    avgProfitMargin,
    totalConsumptionValue,
    inventoryValue,
    inventoryTurnover,
  } = analytics;

  // One money rule for the whole tab. The Cost column printed `₹{item.cost}`
  // ungrouped while the highlights strip an inch away grouped the same kind of
  // figure through `toLocaleString`, so ₹184320 and ₹1,84,320 sat side by side.
  const rupees = (v: number) =>
    `₹${Math.round(Number(v) || 0).toLocaleString("en-IN")}`;

  // Filtered first, shares computed second. The other order let the legend and
  // the slices disagree — see usageShares. Hoisted from the table view's IIFE
  // so the pager (a hook) can page it.
  const filteredData = usageShares(
    (ingredientAnalytics || []).filter(
      (i: any) =>
        selectedCategory === "all" ||
        (i.category || "Other") === selectedCategory,
    ),
  ).map((i: any) => ({
    ingredient: i.ingredient,
    usage: i.usage,
    consumed: formatQty(Number(i.consumed || 0), i.unit),
    cost: Math.round(Number(i.totalCost || 0)),
    category: i.category || "Other",
  }));
  const itemPager = usePagination(filteredData, 10);

  // The five headline figures, as one divided strip rather than five tinted
  // chips. Colour stays on the figure, which is where it carries meaning.
  const kpis = [
    { label: "Food Cost", icon: ChartPieIcon, value: `${avgFoodCost}%`, tone: "text-red-600" },
    {
      label: "Inventory",
      icon: ArchiveBoxIcon,
      value: rupees(inventoryValue),
      tone: "text-indigo-600",
    },
    {
      label: "Turnover",
      icon: ArrowPathRoundedSquareIcon,
      // No "x" on the dash: with no stock on hand the ratio is not computable,
      // and the tile used to divide by a floor of ₹1 and print the whole
      // consumption figure as a multiple instead of saying so.
      value:
        inventoryTurnover === TURNOVER_NOT_COMPUTABLE
          ? TURNOVER_NOT_COMPUTABLE
          : `${inventoryTurnover}x`,
      tone: "text-emerald-600",
    },
    {
      label: "Usage",
      icon: CubeTransparentIcon,
      value: rupees(totalConsumptionValue),
      tone: "text-orange-600",
    },
    { label: "Margin", icon: BanknotesIcon, value: `${avgProfitMargin}%`, tone: "text-emerald-600" },
  ];

  const sorted = [...ingredientAnalytics].sort(
    (a: any, b: any) => Number(b.consumed || 0) - Number(a.consumed || 0),
  );
  const costSorted = [...ingredientAnalytics].sort(
    (a: any, b: any) => Number(b.totalCost || 0) - Number(a.totalCost || 0),
  );
  const highlights = [
    {
      label: "Highest Usage",
      value: sorted[0]?.ingredient || "—",
      sub: sorted[0] ? formatQty(Number(sorted[0].consumed || 0), sorted[0].unit) : "No data",
      color: "text-red-600",
    },
    {
      // Was labelled "Fastest Moving" under the caption "High kitchen demand",
      // and was `sorted[1]` — the runner-up by consumed volume. Nothing here
      // measures a rate: the tab is handed totals for the period, with no dates
      // and no period length to divide them by, so consumption per day is not
      // derivable from what this component receives. The tile now says what the
      // number has always been rather than naming a measurement nobody makes.
      label: "2nd Highest Usage",
      value: sorted[1]?.ingredient || "—",
      sub: sorted[1] ? formatQty(Number(sorted[1].consumed || 0), sorted[1].unit) : "No data",
      color: "text-emerald-600",
    },
    {
      label: "Highest Cost",
      value: costSorted[0]?.ingredient || "—",
      sub: costSorted[0] ? rupees(Number(costSorted[0].totalCost || 0)) : "No data",
      color: "text-orange-600",
    },
    {
      label: "Total Consumption",
      value: rupees(totalConsumptionValue),
      sub: `${ingredientAnalytics.length} ingredients tracked`,
      color: "text-indigo-600",
    },
  ];

  return (
    <div className="space-y-2">
      {/* ================= KPI STRIP =================
          Separators are a 1px background showing through `gap-px`, not
          `divide-x`/`divide-y`: in a grid that reflows from five columns to two,
          `divide-y` puts a top border on every child but the first, which draws
          a stray line above the second tile of the top row. */}
      <div className="grid grid-cols-2 gap-px border border-gray-200 bg-gray-200 sm:grid-cols-3 lg:grid-cols-5">
        {kpis.map(({ label, icon: Icon, value, tone }) => (
          <div key={label} className="bg-white px-3 py-2">
            <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-gray-500">
              <Icon className="h-3 w-3 shrink-0" />
              {label}
            </p>
            <p className={`mt-0.5 text-[15px] font-bold tabular-nums ${tone}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-2 xl:grid-cols-[1.2fr_0.8fr]">
        {/* ================= INGREDIENT INTELLIGENCE ================= */}
        <Panel
          title="Ingredient Intelligence"
          icon={ChartBarIcon}
          trailing={
            <div className="flex items-center gap-1.5">
              <Segmented>
                {["pie", "table"].map((mode) => (
                  <SegmentButton
                    key={mode}
                    active={viewMode === mode}
                    onClick={() => setViewMode(mode)}
                  >
                    {mode.charAt(0).toUpperCase() + mode.slice(1)}
                  </SegmentButton>
                ))}
              </Segmented>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                aria-label="Filter ingredients by category"
                className="h-7 border border-gray-200 bg-white px-2 text-[12px] font-medium text-gray-700 outline-none"
              >
                <option value="all">All Categories</option>
                {[
                  ...new Set(
                    ingredientAnalytics.map((i: any) => i.category || "Other"),
                  ),
                ].map((cat) => (
                  <option key={String(cat)} value={String(cat)}>
                    {String(cat)}
                  </option>
                ))}
              </select>
            </div>
          }
        >
          {/* ================= PIE VIEW ================= */}
          {viewMode === "pie" &&
            (filteredData.length === 0 ? (
              <EmptyState title="No ingredient consumption recorded for this category." />
            ) : (
              /* The legend sits beside the pie as a divided list rather than
                 wrapping under it as bordered chips — it scans like the table
                 view it shares a panel with, and a long ingredient list scrolls
                 inside the chart's own height instead of pushing the page down. */
              <div className="grid grid-cols-1 items-center gap-2 p-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,220px)]">
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={filteredData}
                        dataKey="usage"
                        nameKey="ingredient"
                        innerRadius={50}
                        outerRadius={80}
                        paddingAngle={3}
                      >
                        {filteredData.map((_, index) => {
                          return (
                            <Cell
                              key={`cell-${index}`}
                              fill={chartPalette[index % chartPalette.length]}
                            />
                          );
                        })}
                      </Pie>

                      {/* Without a formatter the tooltip surfaced the raw
                          `usage` figure at full precision, so hovering a wedge
                          contradicted the legend row beside it. */}
                      <Tooltip
                        contentStyle={{ fontSize: 11 }}
                        formatter={tooltipFormatter((v) => `${formatUsagePct(v)}%`)}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                {/* LEGEND — swatches read from `chartPalette`, the same array the
                    slices are filled from. The previous hard-coded five-colour
                    list disagreed with the seven-colour palette, so the legend
                    named the wrong slice from the second entry on. */}
                <div className="max-h-[220px] divide-y divide-gray-100 overflow-y-auto border border-gray-200">
                  {filteredData.map((item, index) => (
                    // Ingredient names are not unique across categories, so the
                    // name alone collided as a key — pair it with the index.
                    <div
                      key={`${item.ingredient}-${index}`}
                      className="flex items-center gap-2 px-2 py-1"
                    >
                      <span
                        className="h-2 w-2 shrink-0"
                        style={{ backgroundColor: chartPalette[index % chartPalette.length] }}
                      />
                      <p className="min-w-0 flex-1 truncate text-[11px] font-semibold text-gray-700">
                        {item.ingredient}
                      </p>
                      <span className="shrink-0 text-[11px] font-semibold tabular-nums text-gray-500">
                        {formatUsagePct(item.usage)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}

          {/* ================= TABLE VIEW ================= */}
          {viewMode === "table" &&
            (filteredData.length === 0 ? (
              <EmptyState title="No ingredient consumption recorded for this category." />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <MobileTableCards>
                    <table className="min-w-full">
                      {/* HEAD */}
                      <thead className="bg-gray-50">
                        <tr>
                          {[
                            { head: "Ingredient", numeric: false },
                            { head: "Category", numeric: false },
                            { head: "Usage %", numeric: false },
                            { head: "Consumed", numeric: true },
                            { head: "Cost", numeric: true },
                          ].map(({ head, numeric }) => (
                            <th
                              key={head}
                              className={`px-3 py-2 text-[10px] font-bold uppercase tracking-wide text-gray-500 ${
                                numeric ? "text-right" : "text-left"
                              }`}
                            >
                              {head}
                            </th>
                          ))}
                        </tr>
                      </thead>

                      {/* BODY */}
                      <tbody>
                        {/* Keyed by ingredient, not by the row's index within
                            the page: page 2 reused the keys 0..9 of page 1, so
                            React matched unrelated rows across a page turn. */}
                        {itemPager.pageRows.map((item) => (
                          <tr
                            key={`${item.ingredient}-${item.category}`}
                            className="border-t border-gray-100 hover:bg-gray-50"
                          >
                            <td className="px-3 py-1.5 text-[12px] font-semibold text-gray-900">
                              {item.ingredient}
                            </td>

                            <td className="px-3 py-1.5 text-[11px] text-gray-500">
                              {item.category}
                            </td>

                            <td className="px-3 py-1.5">
                              <div className="flex items-center gap-2">
                                {/* Share of consumption is a magnitude, not a
                                    status, so the track stays neutral. */}
                                <ScoreBar score={item.usage} showValue={false} className="w-24" />
                                {/* w-12, not w-9: the share now carries a
                                    decimal and "100.0%" overflowed the old
                                    column. */}
                                <span className="w-12 shrink-0 text-right text-[11px] font-semibold tabular-nums text-gray-700">
                                  {formatUsagePct(item.usage)}%
                                </span>
                              </div>
                            </td>

                            <td className="px-3 py-1.5 text-right text-[12px] tabular-nums text-gray-600">
                              {item.consumed}
                            </td>

                            <td className="px-3 py-1.5 text-right text-[12px] font-semibold tabular-nums text-gray-900">
                              {rupees(item.cost)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </MobileTableCards>
                </div>
                <Pagination
                  page={itemPager.page}
                  totalPages={itemPager.totalPages}
                  onPageChange={itemPager.setPage}
                  pageSize={itemPager.pageSize}
                  onPageSizeChange={itemPager.setPageSize}
                  range={{
                    from: itemPager.from,
                    to: itemPager.to,
                    total: itemPager.total,
                    noun: "items",
                  }}
                />
              </>
            ))}
        </Panel>

        {/* ================= ALERTS + HIGHLIGHTS ================= */}
        <div className="space-y-2">
          <Panel
            title="Operational Alerts"
            icon={BellAlertIcon}
            trailing={
              /* The list is capped, and used to be capped in silence: twenty
                 low-stock alerts rendered as six with nothing to say the other
                 fourteen existed. The count only appears when something is
                 actually being held back. */
              <div className="flex items-center gap-1.5">
                {aiAlerts.length > ALERT_LIMIT && (
                  <Tally>{`${ALERT_LIMIT} of ${aiAlerts.length}`}</Tally>
                )}
                <Tally>AI Monitoring</Tally>
              </div>
            }
          >
            {/* Divided rows, and the severity dot moved to the leading edge so a
                column of alerts can be scanned by colour down one line. */}
            <div className="divide-y divide-gray-100">
              {/* Keyed by content, not position. These alerts carry no id —
                  the page rebuilds the array on every render — but title plus
                  description identifies one uniquely and survives the list
                  reordering as stock moves, which an index does not. */}
              {aiAlerts.slice(0, ALERT_LIMIT).map((alert: any) => (
                <div
                  key={`${alert.title}|${alert.desc}`}
                  className="flex items-start gap-2 px-3 py-1.5"
                >
                  <span
                    className={`mt-1 h-2 w-2 shrink-0 rounded-full ${alert.color || "bg-gray-400"}`}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-[12px] font-semibold text-gray-900">
                        {alert.title}
                      </p>

                      <span className="shrink-0 text-[10px] font-semibold text-gray-400">
                        Live
                      </span>
                    </div>

                    <p className={`text-[11px] ${alert.text || "text-gray-500"}`}>{alert.desc}</p>

                    {alert.vendorId && (
                      <button
                        type="button"
                        onClick={() =>
                          navigate("/dashboard/vendors", {
                            state: {
                              restockVendorId: alert.vendorId,
                              restockIngredientName: alert.ingredientName,
                            },
                          })
                        }
                        className="mt-1 border border-gray-200 px-1.5 py-0.5 text-[11px] font-semibold text-gray-700 transition hover:bg-gray-50"
                      >
                        Restock from {alert.vendorName}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          {/* Same gap-px separator as the KPI strip, for the same reflow reason. */}
          <div className="grid grid-cols-2 gap-px border border-gray-200 bg-gray-200">
            {highlights.map((c) => (
              <div key={c.label} className="bg-white px-3 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  {c.label}
                </p>
                <p className={`mt-0.5 truncate text-[13px] font-bold tabular-nums ${c.color}`}>
                  {c.value}
                </p>
                <p className="truncate text-[10px] tabular-nums text-gray-500">{c.sub}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
