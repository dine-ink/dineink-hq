import { useAppSelector } from "@/store";
import { useMemo } from "react";
import { Pagination, usePagination } from "@/design";
import { useGetMenuEngineeringQuery } from "@/store/api/inventoryApi";
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  ZAxis,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  ReferenceLine,
} from "recharts";
import {
  ArchiveBoxXMarkIcon,
  ChartBarIcon,
  ReceiptPercentIcon,
  Squares2X2Icon,
  TableCellsIcon,
} from "@heroicons/react/24/outline";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, SkeletonRows, Tally } from "@/components/common/dashboardUi";
import { rupeeTick } from "@/utils/chartFormatters";

/**
 * Menu Engineering — the Star / Plowhorse / Puzzle / Dog matrix, plotting each
 * dish by popularity against margin.
 *
 * Self-contained: it takes no props. Its data and loading flag were the only
 * things it read from the parent, and the fetch behind them was already guarded
 * on `activeTab === "engineering"`, so it only ever ran for this tab. Rendering
 * the component conditionally is that guard, and both pieces of state came down
 * with it.
 *
 * First tab out of MenuManagement, which was 6,359 lines and 44 useState hooks
 * in a single component.
 */

/**
 * The one screen in this design system where quadrant colour is the content
 * rather than decoration, so it is defined once and reused by the scatter dots,
 * the quadrant strip and the table badge — three places that previously carried
 * three separate copies of the same four-branch ternary and could drift.
 *
 * `dot`/`text` keep colour to a signal (a dot, a coloured figure) instead of a
 * tinted fill; `edge` is the coloured left border the quadrant strip uses.
 */
const QUADRANTS = {
  STAR: {
    label: "Stars",
    badge: "⭐ Star — protect it",
    fill: "#10b981",
    dot: "bg-emerald-500",
    text: "text-emerald-700",
    edge: "border-l-emerald-500",
  },
  PLOWHORSE: {
    label: "Plowhorses",
    badge: "🐴 Plowhorse — reprice/cost down",
    fill: "#3b82f6",
    dot: "bg-blue-500",
    text: "text-blue-700",
    edge: "border-l-blue-500",
  },
  PUZZLE: {
    label: "Puzzles",
    badge: "🧩 Puzzle — promote more",
    fill: "#f97316",
    dot: "bg-orange-500",
    text: "text-orange-700",
    edge: "border-l-orange-500",
  },
  DOG: {
    label: "Dogs",
    badge: "🐶 Dog — reconsider",
    fill: "#ef4444",
    dot: "bg-red-500",
    text: "text-red-700",
    edge: "border-l-red-500",
  },
} as const;

type QuadrantKey = keyof typeof QUADRANTS;

// DOG was the fallback arm of the old ternaries, so an unrecognised
// classification still lands there — same colour, same badge as before.
const quadrantOf = (classification: string) =>
  QUADRANTS[classification as QuadrantKey] ?? QUADRANTS.DOG;

/**
 * NUMBER PRESENTATION — one gate for every figure on this tab.
 *
 * What was fragile: of the five numeric columns in the dish table, four
 * (`price`, `margin`, `marginPct`, `popularityShare`) were interpolated raw and
 * survived a missing value by printing nothing, while `cost` did
 * `item.cost.toFixed(2)` with no guard. One row missing `cost` — or carrying it
 * as the string the analytics endpoint sometimes sends — threw during render,
 * and a render-time throw unmounts the entire tab rather than blanking one
 * cell. The category breakdown had the same shape twice over
 * (`c.cost.toLocaleString`, `c.revenue.toLocaleString`).
 *
 * The same asymmetry also made the table disagree with itself about precision:
 * `cost` rounded to two places while `margin` printed whatever float the API
 * sent, so one row could read ₹68.50 of cost against ₹111.49999999999999 of
 * margin. Now every rupee figure is two decimals and every percentage one,
 * whichever panel it sits in.
 *
 * Deliberately not `formatCurrency` from src/pages/dues/duesShared.ts: that one
 * is `Math.round(value || 0)`, which prints an absent figure as ₹0 — and here
 * "we have no cost for this dish" and "this dish costs nothing" are different
 * claims. `||` conflates them, which is the bug this codebase has been bitten
 * by before, so the checks below are `== null` and a genuine 0 still reads 0.
 * The em-dash convention itself is borrowed from `fmtCategoryValue` in
 * src/pages/budget/budgetCategories.ts.
 *
 * Presentation only — nothing here feeds the quadrant classification, which is
 * the server's and is read straight off `item.classification`.
 */
const toNum = (value: unknown): number | null => {
  // NaN and ±Infinity are "no number" too, not values to print.
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  // Numerics have arrived as strings from this endpoint before. An empty or
  // blank string is absent rather than zero — `Number("")` is 0, which would
  // quietly invent a figure.
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

/** Rupees: grouped en-IN, always two decimals. `null` → "—", `0` → "₹0.00". */
const money = (value: unknown): string => {
  const n = toNum(value);
  return n === null
    ? "—"
    : `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

/** Percentages: one decimal, so 62 and 62.04 cannot sit side by side as "62" and "62.04". */
const pct = (value: unknown): string => {
  const n = toNum(value);
  return n === null ? "—" : `${n.toFixed(1)}%`;
};

/** Whole counts — quadrant tallies, quantity sold. `0` is a real answer here. */
const count = (value: unknown): string => {
  const n = toNum(value);
  return n === null ? "—" : Math.round(n).toLocaleString("en-IN");
};

/**
 * The chart's tooltip body.
 *
 * It used to be an inline `content` arrow sitting beside a `formatter` /
 * `labelFormatter` pair that never ran: recharts' `content` replaces the default
 * renderer outright, and `formatter` is the default renderer's hook. So the
 * "Popularity share" / "Margin/unit" relabelling in that formatter had never
 * reached a screen. Dropped, with one thing carried across — the formatter said
 * "Margin/unit" where this says "Margin", and per-unit is what the number is.
 * The rest of it was strictly worse than what renders here: `₹${value}` against
 * `money()`'s grouped two decimals, and no dish name at all.
 *
 * Lifted out of the JSX so a test can reach it. ResponsiveContainer sizes itself
 * through ResizeObserver, which is stubbed to never fire under jsdom, so the
 * chart never lays out and nothing rendered inside it is reachable from a test.
 */
export function MatrixTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: any }>;
}) {
  if (!active || !payload?.length) return null;
  const d: any = payload[0].payload;
  return (
    // A dot carries no label, so the tooltip is the only place the dish name
    // appears on this chart — capped in width and wrapped rather than
    // truncated, so a long name stays whole.
    <div className="max-w-[16rem] border border-gray-300 bg-white px-2.5 py-1.5 text-[11px]">
      <p className="break-words font-bold text-gray-900">{d?.name}</p>
      <p className="tabular-nums text-gray-500">
        Margin/unit {money(d?.margin)} · {pct(d?.popularityShare)} of sales
      </p>
      <p className="tabular-nums text-gray-500">{count(d?.quantitySold)} sold</p>
    </div>
  );
}

export default function MenuEngineeringMatrixTab() {
  const { user } = useAppSelector((s) => s.auth);
  const { selectedBranch } = useAppSelector((s) => s.branch);

  // On failure `data` is undefined, which the empty state below already
  // handles — the same outcome the old catch arranged by setting null.
  const { data: menuEngineering, isFetching: engineeringLoading } =
    useGetMenuEngineeringQuery(
      { restaurantId: user?.restaurantId as number, branchId: selectedBranch?.id },
      { skip: !user?.restaurantId },
    );

  // `Array.isArray` rather than `?? []`: spreading a non-array `items` (an
  // object, a string) throws inside the memo, which is the same unmount-the-tab
  // failure as the unguarded `.toFixed` below, just earlier. The comparator is
  // fed through `toNum` for the same reason a raw subtraction is not enough —
  // a missing `quantitySold` returns NaN, and a NaN comparator leaves the sort
  // order up to the engine. For well-formed rows the order is unchanged.
  const items = menuEngineering?.items;
  const rankedItems = useMemo(
    () =>
      (Array.isArray(items) ? [...items] : []).sort(
        (a: any, b: any) => (toNum(b?.quantitySold) ?? 0) - (toNum(a?.quantitySold) ?? 0),
      ),
    [items],
  );
  const itemPager = usePagination(rankedItems, 10);

  // `summary` was read as `menuEngineering.summary.star` even though only
  // `items` was length-checked, so a response carrying items and no summary
  // took the tab down. An absent summary is now an object with nothing in it:
  // the four tallies and the two reference lines degrade to "—" / not drawn.
  const summary = menuEngineering?.summary ?? {};
  const popularityThreshold = toNum(summary.popularityThresholdPct);
  const avgMargin = toNum(summary.avgMargin);

  if (engineeringLoading) {
    return (
      <div className="space-y-2">
        <Panel title="Popularity vs. Margin" icon={ChartBarIcon}>
          <SkeletonRows count={4} />
        </Panel>
      </div>
    );
  }

  // Was `menuEngineering.items.length`, which threw on a response with no
  // `items` key at all. `rankedItems` is the same rows, already normalised to
  // an array, so it answers the same question without the dereference.
  if (!menuEngineering || rankedItems.length === 0) {
    return (
      <div className="space-y-2">
        <Panel title="Popularity vs. Margin" icon={ChartBarIcon}>
          <EmptyState title="No sales recorded yet — items need at least one sale to be classified." />
        </Panel>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {/* QUADRANT MIX — the four counts, kept apart by a coloured left edge
          rather than four tinted cards. */}
      <Panel
        title="Quadrant Mix"
        icon={Squares2X2Icon}
        trailing={<Tally>{rankedItems.length} classified</Tally>}
        bodyClass="grid grid-cols-2 xl:grid-cols-4"
      >
        {[
          { label: QUADRANTS.STAR.label, value: summary.star, q: QUADRANTS.STAR },
          { label: QUADRANTS.PLOWHORSE.label, value: summary.plowhorse, q: QUADRANTS.PLOWHORSE },
          { label: QUADRANTS.PUZZLE.label, value: summary.puzzle, q: QUADRANTS.PUZZLE },
          { label: QUADRANTS.DOG.label, value: summary.dog, q: QUADRANTS.DOG },
        ].map((k) => (
          <div key={k.label} className={`border-l-2 px-3 py-2 ${k.q.edge}`}>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
              {k.label}
            </p>
            <p className={`text-[16px] font-bold leading-tight tabular-nums ${k.q.text}`}>
              {count(k.value)}
            </p>
          </div>
        ))}
      </Panel>

      {/* QUADRANT CHART */}
      <Panel title="Popularity vs. Margin" icon={ChartBarIcon} bodyClass="p-2">
        <p className="px-1 pb-1 text-[10px] text-gray-500">
          Each dot is a dish. Top-right = Star, bottom-right =
          Plowhorse, top-left = Puzzle, bottom-left = Dog.
        </p>
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart
              margin={{ top: 12, right: 16, bottom: 4, left: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#f1f5f9"
              />
              <XAxis
                type="number"
                dataKey="popularityShare"
                name="Popularity"
                unit="%"
                tick={{ fontSize: 10, fill: "#9ca3af" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="number"
                dataKey="margin"
                name="Margin"
                tickFormatter={rupeeTick}
                tick={{ fontSize: 10, fill: "#9ca3af" }}
                axisLine={false}
                tickLine={false}
              />
              <ZAxis
                type="number"
                dataKey="quantitySold"
                range={[40, 260]}
              />
              {/* `content` and nothing else: it replaces the default renderer,
                  so the `formatter`/`labelFormatter` that used to sit here were
                  never called. See MatrixTooltip. */}
              <Tooltip cursor={{ strokeDasharray: "3 3" }} content={MatrixTooltip} />
              {/* Each threshold line is drawn only when there is a number to
                  draw it at. Passing `undefined` would have put a line at the
                  axis origin, which reads as a real threshold of zero and
                  would silently move every dot's apparent quadrant. */}
              {popularityThreshold !== null && (
                <ReferenceLine
                  x={popularityThreshold}
                  stroke="#9ca3af"
                  strokeDasharray="4 2"
                />
              )}
              {avgMargin !== null && (
                <ReferenceLine
                  y={avgMargin}
                  stroke="#9ca3af"
                  strokeDasharray="4 2"
                />
              )}
              <Scatter data={menuEngineering.items}>
                {menuEngineering.items.map((item: any) => (
                  <Cell
                    key={item.id}
                    fill={quadrantOf(item.classification).fill}
                  />
                ))}
              </Scatter>
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      {/* ITEM TABLE */}
      <Panel
        title="Dish Classification"
        icon={TableCellsIcon}
        trailing={<Tally>{rankedItems.length}</Tally>}
      >
        <div className="overflow-x-auto">
          <MobileTableCards>
          <table className="min-w-full text-[12px]">
            <thead className="bg-gray-50 border-b border-gray-200 text-[10px] font-bold uppercase tracking-wide text-gray-500">
              <tr>
                {[
                  { label: "Dish", right: false },
                  { label: "Category", right: false },
                  { label: "Price", right: true },
                  { label: "Cost", right: true },
                  { label: "Margin", right: true },
                  { label: "Qty Sold", right: true },
                  { label: "Popularity", right: true },
                  { label: "Classification", right: false },
                ].map((h) => (
                  <th
                    key={h.label}
                    className={`whitespace-nowrap px-3 py-1.5 ${h.right ? "text-right" : "text-left"}`}
                  >
                    {h.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {itemPager.pageRows.map((item: any) => {
                const q = quadrantOf(item.classification);
                return (
                  <tr
                    key={item.id}
                    className="transition-colors hover:bg-gray-50/70"
                  >
                    <td className="px-3 py-1.5 font-semibold text-gray-900">
                      {item.name}
                    </td>
                    <td className="px-3 py-1.5 text-gray-500">
                      {item.category}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-gray-700">
                      {money(item.price)}
                    </td>
                    {/* This cell was `₹{item.cost.toFixed(2)}`. One row without
                        a cost, and the tab was gone. */}
                    <td className="px-3 py-1.5 text-right tabular-nums text-gray-500">
                      {money(item.cost)}
                    </td>
                    <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-gray-900">
                      {money(item.margin)}{" "}
                      <span className="font-normal text-gray-400">
                        ({pct(item.marginPct)})
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-gray-700">
                      {count(item.quantitySold)}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-gray-500">
                      {pct(item.popularityShare)}
                    </td>
                    <td className="px-3 py-1.5">
                      {/* Dot plus coloured label, not a filled pill: eight of
                          these down a page read as a table, not as stripes. */}
                      <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold ${q.text}`}>
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${q.dot}`} aria-hidden />
                        {q.badge}
                      </span>
                    </td>
                  </tr>
                );
              })}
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
          range={{ from: itemPager.from, to: itemPager.to, total: itemPager.total, noun: "items" }}
        />
      </Panel>

      {menuEngineering.notSold?.length > 0 && (
        <Panel
          title="Not Sold This Period"
          icon={ArchiveBoxXMarkIcon}
          trailing={<Tally>{menuEngineering.notSold.length}</Tally>}
          bodyClass="flex flex-wrap gap-1 px-3 py-2"
        >
          {menuEngineering.notSold.map((item: any) => (
            <span
              key={item.id}
              className="bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600"
            >
              {item.name}
            </span>
          ))}
        </Panel>
      )}

      {menuEngineering.categoryCostBreakdown?.length > 0 && (
        <Panel title="Category Cost %" icon={ReceiptPercentIcon}>
          <p className="border-b border-gray-100 px-3 py-1.5 text-[10px] text-gray-500">
            Recipe cost ÷ revenue, per category — generalizes
            "Beverage Cost %" to every category on the menu
          </p>
          <div className="grid grid-cols-2 divide-x divide-y divide-gray-100 xl:grid-cols-4 xl:divide-y-0">
            {menuEngineering.categoryCostBreakdown.map((c: any) => {
              // `c.cost.toLocaleString(...)` and `c.revenue.toLocaleString(...)`
              // were the same unguarded dereference as the cost cell above, so
              // this panel could take the tab down on its own.
              const costPct = toNum(c?.costPercentage);
              return (
                <div key={c.category} className="px-3 py-2">
                  <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                    {c.category}
                  </p>
                  <p
                    className={`text-[16px] font-bold leading-tight tabular-nums ${
                      // Grey, not green, when there is no percentage: the
                      // comparison used to run against `undefined`, which is
                      // never > 35, so an unknown cost read as a healthy one.
                      costPct === null
                        ? "text-gray-500"
                        : costPct > 35
                          ? "text-red-600"
                          : "text-emerald-600"
                    }`}
                  >
                    {pct(c.costPercentage)}
                  </p>
                  <p className="text-[10px] tabular-nums text-gray-400">
                    {money(c.cost)} cost / {money(c.revenue)} revenue
                  </p>
                </div>
              );
            })}
          </div>
        </Panel>
      )}
    </div>
  );
}
