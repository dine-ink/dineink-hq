import {
  ArrowTrendingDownIcon,
  ArrowTrendingUpIcon,
  ChartBarIcon,
  MinusIcon,
} from "@heroicons/react/24/outline";
import { Panel } from "@/components/common/dashboardUi";

type RatioRow = {
  key: string;
  monthly: number | null;
  previousMonth: number | null;
  variancePercentage: number | null;
  target: number | null;
  achievementPercentage: number | null;
  trendDirection: "up" | "down" | "flat" | null;
  unit: "currency" | "percentage";
};

type Props = {
  analytics?: any;
  /** Finance-Engine-sourced revenue for the currently selected date range (GET /api/finance/.../summary) — preferred over analytics.totalRevenue, which is an independent, separately-computed figure from analytics.service.ts. */
  revenue?: number | null;
  ebitda?: number | null;
  ebitdaPct?: number | null;
  /** Ratio/Period Engine rows (GET /api/finance/:restaurantId/:branchId/ratios) — enriches the Revenue/EBITDA cards with previous-period, target, achievement %, and trend when supplied. */
  ratios?: RatioRow[];
  /** Drill-down — navigates to the full Financial Statements view when a finance-engine-backed card is clicked. */
  onDrillDown?: () => void;
};

/**
 * One cell of the KPI strip.
 *
 * Declared rather than inferred from the array literal: only two of the six
 * carry a ratio row, so the inferred union made every `stat.ratio` read an
 * error and the file papered over it with `(stat as any)` at each use.
 */
type StatCell = {
  name: string;
  value: string | number;
  sub: string;
  /** Colour is a signal here, not decoration — see `tone` on the EBITDA cell. */
  tone: string;
  ratio?: RatioRow;
  higherIsBetter?: boolean;
  clickable?: boolean;
};

const TrendIcon = ({
  direction,
}: {
  direction: "up" | "down" | "flat" | null;
}) => {
  if (direction === "up") return <ArrowTrendingUpIcon className="h-3 w-3" />;
  if (direction === "down") return <ArrowTrendingDownIcon className="h-3 w-3" />;
  return <MinusIcon className="h-3 w-3" />;
};

export default function AnalyticsOverview({
  analytics,
  revenue,
  ebitda,
  ebitdaPct,
  ratios,
  onDrillDown,
}: Props) {
  const ebitdaPositive = ebitda == null || ebitda >= 0;
  const revenueRatio = ratios?.find((r) => r.key === "revenue");
  const ebitdaRatio = ratios?.find((r) => r.key === "ebitdaPercentage");

  const trendColor = (
    direction: "up" | "down" | "flat" | null,
    higherIsBetter: boolean,
  ) => {
    if (direction === "flat" || direction === null) return "text-gray-400";
    const isGood = higherIsBetter ? direction === "up" : direction === "down";
    return isGood ? "text-emerald-600" : "text-red-500";
  };

  /**
   * Every figure reads in plain gray-900. The per-tile icon chip and the
   * coloured accent bar that used to sit on each cell picked their colour off
   * the tile's *name* — red for Revenue, blue for Orders — so the six colours
   * on screen said nothing about the six numbers under them. The one cell that
   * has something to signal is EBITDA, and it signals it in the figure itself.
   */
  const stats: StatCell[] = [
    {
      name: "Revenue",
      value: `₹${Math.round(revenue ?? analytics?.totalRevenue ?? 0).toLocaleString("en-IN")}`,
      sub: "Total earnings",
      tone: "text-gray-900",
      ratio: revenueRatio,
      higherIsBetter: true,
      clickable: !!onDrillDown,
    },
    {
      name: "Orders",
      value: analytics?.totalOrders || 0,
      sub: "Completed orders",
      tone: "text-gray-900",
    },
    {
      name: "Avg Order",
      value: `₹${Math.round(analytics?.avgOrderValue || 0)}`,
      sub: "Per transaction",
      tone: "text-gray-900",
    },
    {
      name: "Customers",
      value: analytics?.totalCustomers || 0,
      sub: "Unique visitors",
      tone: "text-gray-900",
    },
    {
      name: "Peak Hours",
      value: analytics?.peakHours || "N/A",
      sub: "Busiest time",
      tone: "text-gray-900",
    },
    {
      name: "EBITDA",
      value:
        ebitda == null ? "—" : `₹${Math.round(ebitda).toLocaleString("en-IN")}`,
      // An absent EBITDA used to take the same emerald treatment as a profitable
      // one, because `ebitdaPositive` is true for null — so "we could not
      // compute this" was painted as good news. Gray for unknown, red for a
      // loss, plain for a profit.
      tone:
        ebitda == null
          ? "text-gray-400"
          : ebitdaPositive
            ? "text-gray-900"
            : "text-red-700",
      sub:
        ebitda == null
          ? "Set expenses in Insights"
          : ebitdaPct != null
            ? `${ebitdaPct > 0 ? "+" : ""}${ebitdaPct.toFixed(1)}% margin`
            : ebitdaPositive
              ? "Profitable period"
              : "Loss period",
      ratio: ebitdaRatio,
      higherIsBetter: true,
      clickable: !!onDrillDown,
    },
  ];

  return (
    // The "LIVE" chip that used to sit in this header was a hardcoded green
    // pill: it was never driven by a socket, a poll or a timestamp, so it said
    // "live" just as confidently over a stale cache as over a fresh fetch. The
    // date range in the page header is the honest version of what it claimed.
    <Panel title="Analytics Overview" icon={ChartBarIcon}>
      <div className="grid grid-cols-2 divide-x divide-y divide-gray-100 sm:grid-cols-3 xl:grid-cols-6 xl:divide-y-0">
        {stats.map((stat) => {
          const ratio = stat.ratio;
          const body = (
            <>
              <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                {stat.name}
              </p>
              <p
                className={`mt-0.5 text-[15px] font-bold tabular-nums ${stat.tone}`}
              >
                {stat.value}
              </p>
              <p className="mt-0.5 text-[10px] leading-tight text-gray-400">
                {stat.sub}
              </p>
              {/* Guarded on the two fields it actually prints: a ratio row with
                  neither a variance nor a target used to render an empty
                  flex-wrap div and a line of margin under the cell. */}
              {ratio &&
                (ratio.variancePercentage != null || ratio.target != null) && (
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    {ratio.variancePercentage != null && (
                      <span
                        className={`flex items-center gap-0.5 text-[10px] font-semibold tabular-nums ${trendColor(ratio.trendDirection, !!stat.higherIsBetter)}`}
                      >
                        <TrendIcon direction={ratio.trendDirection} />
                        {ratio.variancePercentage > 0 ? "+" : ""}
                        {ratio.variancePercentage.toFixed(1)}% vs last month
                      </span>
                    )}
                    {ratio.target != null && (
                      <span className="text-[10px] tabular-nums text-gray-400">
                        Target{" "}
                        {ratio.unit === "percentage"
                          ? `${ratio.target}%`
                          : `₹${Math.round(ratio.target).toLocaleString("en-IN")}`}
                        {ratio.achievementPercentage != null
                          ? ` · ${ratio.achievementPercentage.toFixed(0)}%`
                          : ""}
                      </span>
                    )}
                  </div>
                )}
            </>
          );

          // A real <button>, not a <div onClick>. The drill-down cells carried
          // a cursor and a hover tint but no role, no tab stop and no key
          // handler, so the route into Financial Statements could not be
          // reached from the keyboard at all.
          return stat.clickable ? (
            <button
              key={stat.name}
              type="button"
              onClick={onDrillDown}
              title="Open Financial Statements"
              aria-label={`${stat.name} — open Financial Statements`}
              className="px-3 py-2 text-left transition hover:bg-gray-50"
            >
              {body}
            </button>
          ) : (
            <div key={stat.name} className="px-3 py-2">
              {body}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
