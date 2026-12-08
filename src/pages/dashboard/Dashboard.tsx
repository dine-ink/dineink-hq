import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import RestaurantSetupModal from "@/components/dashboard/RestaurantSetupModal";
import StatsStrip from "@/components/StatsStrip";
import ResponsiveTable, {
  type ResponsiveColumn,
} from "@/components/common/ResponsiveTable";
import {
  EmptyState,
  Panel,
  ScoreBar,
  Skeleton,
} from "@/components/common/dashboardUi";
import { rupeeTick, tooltipFormatter } from "@/utils/chartFormatters";
import { logoMarkClasses } from "@/components/common/logoTokens";
import {
  ChartPieIcon,
  CreditCardIcon,
  CurrencyRupeeIcon,
  GlobeAltIcon,
  ReceiptPercentIcon,
  ShoppingBagIcon,
  Squares2X2Icon,
  FireIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { skipToken } from "@reduxjs/toolkit/query";
import {
  useGetMyRestaurantQuery,
  useGetDashboardOverviewQuery,
  useGetReorderAlertsQuery,
  useGetFinanceSummaryQuery,
  useGetRatioReportQuery,
} from "@/store/api/dashboardApi";
import { useAppSelector } from "@/store";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

const TICK = { fontSize: 10, fill: "#6b7280" };

const rupees = (v: unknown) => `₹${Number(v || 0).toLocaleString("en-IN")}`;

/**
 * The explanatory sentence that used to sit under each card's `<h3>`.
 *
 * The heading itself is now the Panel's, so the sentence moves into the header
 * strip beside it rather than costing a second line of its own.
 */
function Meta({ children }: { children: ReactNode }) {
  return (
    <span className="shrink-0 text-[10px] text-gray-400">{children}</span>
  );
}

/** A ranked name + bar + figure row, shared by Top Items and Top Categories. */
function RankRow({
  name,
  value,
  share,
  tone,
}: {
  name: string;
  value: number;
  share: number;
  tone: string;
}) {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5">
      <p className="min-w-0 flex-1 truncate text-[12px] font-semibold text-gray-900">
        {name}
      </p>
      {/* The bar already encodes "share of the top seller", which is all the
          percentage beside it ever said — so it is drawn once, not printed
          twice. */}
      <ScoreBar
        score={share}
        tone={tone}
        showValue={false}
        className="w-16 shrink-0 sm:w-20"
      />
      <span className="w-10 shrink-0 text-right text-[12px] font-bold tabular-nums text-gray-900">
        {value}
      </span>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();

  // Global state from Redux. The API base URL and the bearer token are now
  // supplied centrally by the RTK Query base query, not per request.
  const { from, to, preset } = useAppSelector((s) => s.dateRange);
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);

  const [showSetupModal, setShowSetupModal] = useState(false);

  // ── Data ────────────────────────────────────────────────────────────────
  // Cached via RTK Query: revisiting this page with the same branch and date
  // range serves from cache instead of refiring every request.
  //
  // Four requests were removed here rather than cached — /analytics/insights,
  // /restaurant/staff, /inventory/get-restock-history and
  // /inventory/menu-management all wrote into state nothing on this page ever
  // read (`_insightsData`, `_staffData`, `_restockHistory`,
  // `_inventoryStockValue`), so they were pure cost on every load.
  const scope =
    user?.restaurantId && selectedBranch?.id
      ? { restaurantId: user.restaurantId, branchId: selectedBranch.id }
      : null;

  const { data: myRestaurant, isError: restaurantFailed } =
    useGetMyRestaurantQuery();

  const { data: analytics } = useGetDashboardOverviewQuery(
    scope ? { ...scope, preset, from, to } : skipToken,
  );

  const { data: reorderAlerts } = useGetReorderAlertsQuery(
    user?.restaurantId ? { restaurantId: user.restaurantId } : skipToken,
  );

  /**
   * Dismissing the low-stock banner.
   *
   * Keyed by which ingredients are actually low, not by a plain "hidden" flag.
   * A permanent dismissal on a live stock warning is a way to stop being told
   * about a problem that is still happening — and a dismissal that resets on
   * every reload is not a dismissal at all. Keying on the alert set means
   * "I have seen these three" sticks, while a fourth ingredient dropping below
   * its reorder level brings the banner back, because that is news.
   */
  const stockAlertKey = reorderAlerts?.alerts
    ? (reorderAlerts.alerts as any[])
        .map((a) => a.name)
        .sort()
        .join("|")
    : "";
  const [dismissedStockKey, setDismissedStockKey] = useState<string>(() => {
    try {
      return localStorage.getItem("dashboard.stockAlertDismissed") ?? "";
    } catch {
      // Private windows and blocked site data throw on access.
      return "";
    }
  });
  const stockAlertDismissed = !!stockAlertKey && dismissedStockKey === stockAlertKey;
  const dismissStockAlert = () => {
    setDismissedStockKey(stockAlertKey);
    try {
      localStorage.setItem("dashboard.stockAlertDismissed", stockAlertKey);
    } catch {
      // Dismissal still holds for this session if storage is unavailable.
    }
  };

  const { data: financeSummary } = useGetFinanceSummaryQuery(
    scope && from && to ? { ...scope, from, to } : skipToken,
  );

  const { data: ratioReport } = useGetRatioReportQuery(scope ?? skipToken);

  // `my-restaurant` decides whether to show the first-run setup modal.
  // Endpoints unwrap their `{ success, data }` envelope in dashboardApi, so
  // this reads the payload directly; `undefined` still means "in flight".
  const hasRestaurant: boolean | null = restaurantFailed
    ? false
    : myRestaurant === undefined
      ? null
      : !!myRestaurant?.restaurant?.branches?.length;

  useEffect(() => {
    if (hasRestaurant === false) setShowSetupModal(true);
    if (hasRestaurant === true) setShowSetupModal(false);
  }, [hasRestaurant]);

  const isSingleDay = from === to;

  const hourlyChartData = (() => {
    const hourly = analytics?.hourlyAnalytics;
    if (!hourly) return [];
    return Array.from({ length: 24 }, (_, h) => ({
      label:
        h === 0
          ? "12 AM"
          : h < 12
            ? `${h} AM`
            : h === 12
              ? "12 PM"
              : `${h - 12} PM`,
      revenue: hourly[String(h)]?.revenue || 0,
      orders: hourly[String(h)]?.orders || 0,
    }));
  })();

  const chartData = (() => {
    if (!from || !to) return [];
    const data = [];
    let d = dayjs(from);
    const end = dayjs(to);
    while (d.isBefore(end) || d.isSame(end, "day")) {
      const fmt = d.format("YYYY-MM-DD");
      data.push({
        date: fmt,
        revenue: analytics?.revenueByDate?.[fmt] || 0,
        orders: analytics?.ordersByDate?.[fmt] || 0,
      });
      d = d.add(1, "day");
    }
    return data;
  })();

  /**
   * The two series above are the same chart over different X axes: a single day
   * is plotted by hour under `label`, a range by day under `date`, which is why
   * the XAxis `dataKey` switches alongside the data. Their inferred types
   * therefore differ, and Recharts' `data` prop is homogeneous — it takes
   * `ChartData<T>`, not a union of two array types.
   *
   * Declaring the row shape once, with both X keys optional, collapses the
   * union at the point of choice rather than casting at the point of use.
   */
  type DashboardChartRow = {
    label?: string;
    date?: string;
    revenue: number;
    orders: number;
  };
  const activeChartData: DashboardChartRow[] = isSingleDay
    ? hourlyChartData
    : chartData;

  const hasRevenueData = isSingleDay
    ? hourlyChartData.some((h) => h.revenue > 0)
    : chartData.some((d) => d.revenue > 0);
  const hasOrderData = isSingleDay
    ? hourlyChartData.some((h) => h.orders > 0)
    : chartData.some((d) => d.orders > 0);

  // Sourced from the backend's already-computed, full-period revenueByOrderType
  // map (not analytics.recentOrders, which the backend caps to the 10 most
  // recent bills — a chart derived from that truncated list would silently
  // stop matching the Revenue KPI card above it once a period has more than
  // 10 orders).
  const onlineRevenue = analytics?.revenueByOrderType?.ONLINE || 0;
  const dineInRevenue = analytics?.revenueByOrderType?.DINE_IN || 0;
  const totalRevenue = onlineRevenue + dineInRevenue;
  const onlinePercent = totalRevenue
    ? Math.round((onlineRevenue / totalRevenue) * 100)
    : 0;
  const dineInPercent = totalRevenue
    ? Math.round((dineInRevenue / totalRevenue) * 100)
    : 0;

  const dashboardEbitda: number | null =
    financeSummary?.current?.ebitda ?? null;
  // Same Finance Engine call as dashboardEbitda above — StatsStrip's Revenue
  // tile used to read analytics.totalRevenue (a separate, independent
  // Prisma aggregate in analytics.service.ts) even though the adjacent
  // EBITDA tile was already Finance-Engine-sourced. Routed through here so
  // both tiles trace to the same computation.
  const dashboardRevenue: number | null =
    financeSummary?.current?.revenue ?? null;

  /**
   * Hoisted out of the render, and read through `.length`.
   *
   * These lists used to be built inline and fall back with `|| <empty state>`.
   * `[].map(…)` is an empty *array*, which is truthy, so the fallback only ever
   * fired while `recentOrders` itself was undefined — a period with bills but
   * no online ones rendered a panel with nothing at all in it, rather than
   * "No live orders".
   */
  const onlineOrders = (analytics?.recentOrders || [])
    .filter((o: any) => o.orderType === "ONLINE")
    .slice(0, 4);
  const topItems = (analytics?.topItems || []).slice(0, 5);
  const topItemsMax = Math.max(
    ...topItems.map((i: any) => i.quantity),
    1,
  );
  const topCategories = (analytics?.topCategories || []).slice(0, 5);
  const topCategoriesMax = Math.max(
    ...topCategories.map((c: any) => c.quantity),
    1,
  );
  // `max` used to be recomputed inside the row loop, once per payment method.
  const paymentSplit = Object.entries(analytics?.paymentSplit || {});
  const paymentMax = Math.max(...paymentSplit.map(([, v]) => Number(v)), 1);
  const recentOrders = (analytics?.recentOrders || []).slice(0, 8);

  const recentOrderColumns: ResponsiveColumn<any>[] = [
    {
      header: "Bill No",
      primary: true,
      render: (r) => (
        <p className="text-[12px] font-bold tabular-nums text-gray-900">
          {r.billNo}
        </p>
      ),
    },
    {
      header: "Customer",
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate text-[12px] font-semibold text-gray-900">
            {r.customer?.name || "—"}
          </p>
          <p className="truncate text-[10px] tabular-nums text-gray-400">
            {r.customer?.phone || "—"}
          </p>
        </div>
      ),
    },
    {
      // Plain text, not a tinted pill. Order type and payment method are
      // categories, not states worth flagging — three filled colours per row
      // made every row read as though something were wrong with it.
      header: "Type",
      render: (r) => (
        <span className="text-[11px] text-gray-600">
          {String(r.orderType || "—").replace("_", " ")}
        </span>
      ),
    },
    {
      header: "Payment",
      render: (r) => (
        <span className="text-[11px] text-gray-600">{r.paymentMethod}</span>
      ),
    },
    {
      header: "Amount",
      align: "right",
      render: (r) => (
        <span className="text-[12px] font-semibold tabular-nums text-gray-900">
          {rupees(r.total)}
        </span>
      ),
    },
    {
      // The one column where colour earns its place: unpaid is a thing to act
      // on, so it gets the square and the coloured label.
      header: "Status",
      badge: true,
      render: (r) => (
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={`h-2 w-2 shrink-0 ${r.status === "PAID" ? "bg-emerald-500" : "bg-red-500"}`}
          />
          <span
            className={`text-[11px] font-semibold ${r.status === "PAID" ? "text-emerald-700" : "text-red-700"}`}
          >
            {r.status}
          </span>
        </span>
      ),
    },
    {
      header: "Date",
      align: "right",
      render: (r) => (
        <span className="text-[11px] tabular-nums text-gray-500">
          {new Date(r.createdAt).toLocaleDateString()}
        </span>
      ),
    },
  ];

  if (hasRestaurant === null) {
    return (
      <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
        {/* The full-height centred spinner this replaced left most of the
            viewport empty. Skeletons hold the shape the page is about to fill
            instead, so nothing jumps when the first response lands. */}
        <div className="flex w-full flex-col gap-2">
          <div className="flex items-center gap-2 border border-gray-200 bg-white px-3 py-2.5">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-gray-200 border-t-[#b10000]" />
            <p className="text-[12px] text-gray-500">Loading dashboard...</p>
          </div>
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      </main>
    );
  }

  if (!hasRestaurant) {
    return (
      <>
        {showSetupModal && (
          <RestaurantSetupModal
            open={showSetupModal}
            setOpen={setShowSetupModal}
          />
        )}
        {/* First-run state. It was three stacked gradients, two blurred blobs,
            a 3xl headline and three hover-lifting emoji cards — roughly a
            screenful to say "press this button". Same words, same button, in
            the panel idiom the rest of the app uses. */}
        <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
          <div className="border border-gray-200 bg-white">
            <div className="flex flex-wrap items-center gap-2.5 px-3 py-2.5">
              <div className={logoMarkClasses("onLight", "sm")}>D</div>
              <div className="min-w-0">
                <h1 className="text-[17px] font-bold leading-tight tracking-tight text-gray-900">
                  Welcome to DineInk
                </h1>
                <p className="text-[11px] leading-tight text-gray-500">
                  Set up your restaurant to unlock billing, menu management,
                  staff operations and AI-powered analytics.
                </p>
              </div>
              <div className="ml-auto flex items-center gap-2">
                <span className="text-[10px] text-gray-400">
                  Takes less than 5 minutes
                </span>
                <button
                  onClick={() => setShowSetupModal(true)}
                  className="bg-[#b10000] px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[#950000]"
                >
                  Set Up Your Restaurant →
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 divide-x divide-y divide-gray-200 border-t border-gray-200 sm:grid-cols-3 sm:divide-y-0">
              {[
                {
                  title: "Multi Branch",
                  desc: "Manage multiple restaurant locations and seating from one dashboard.",
                },
                {
                  title: "Smart Billing",
                  desc: "Fast billing with QR ordering, KOT, GST and payment integrations.",
                },
                {
                  title: "AI Insights",
                  desc: "Revenue forecasting, profitability analysis and business intelligence.",
                },
              ].map((f) => (
                <div key={f.title} className="px-3 py-2">
                  <p className="text-[12px] font-bold text-gray-900">
                    {f.title}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-tight text-gray-500">
                    {f.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </main>
      </>
    );
  }

  return (
    <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
      <div className="mx-auto flex h-full w-full flex-col gap-2 overflow-hidden">
        {/* Header — filter lives in topbar now.
            The blurred red blob behind it and the green "Live" chip beside the
            title are both gone: the chip was a constant, wired to no socket,
            poll or timestamp, so it read "Live" over a cache just as firmly as
            over a fresh fetch. The date range underneath is the honest version
            of what it claimed. */}
        <div className="border border-gray-200 bg-white px-3 py-2.5">
          <div className="flex items-center gap-2.5">
            <div className={logoMarkClasses("onLight", "sm")}>D</div>
            <div className="min-w-0">
              <h1 className="text-[17px] font-bold leading-tight tracking-tight text-gray-900">
                Restaurant Dashboard
              </h1>
              <p className="text-[11px] leading-tight tabular-nums text-gray-500">
                {from} → {to}
              </p>
            </div>
          </div>
        </div>

        {reorderAlerts?.alertCount > 0 && !stockAlertDismissed && (
          <div className="flex flex-col gap-2 border border-amber-200 bg-amber-50 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 shrink-0 bg-amber-500" aria-hidden="true" />
              <div>
                <p className="text-[12px] font-bold tabular-nums text-amber-900">
                  {/* "reorder chapter" — the onboarding guide's word for a step,
                      pulled in here by a find/replace. The field is reorderLevel. */}
                  {reorderAlerts.alertCount} ingredient
                  {reorderAlerts.alertCount > 1 ? "s" : ""} at or below reorder level
                </p>
                <p className="text-[11px] text-amber-700">
                  {reorderAlerts.alerts
                    .slice(0, 3)
                    .map((a: any) => a.name)
                    .join(", ")}
                  {reorderAlerts.alertCount > 3
                    ? ` +${reorderAlerts.alertCount - 3} more`
                    : ""}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                onClick={() => navigate("/dashboard/menu-management")}
                className="bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-amber-600"
              >
                Review Stock →
              </button>
              <button
                type="button"
                onClick={dismissStockAlert}
                aria-label="Dismiss low stock alert"
                title="Dismiss — returns if another ingredient drops low"
                className="flex h-6 w-6 items-center justify-center text-amber-700 transition hover:bg-amber-100"
              >
                <XMarkIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
          <StatsStrip
            analytics={analytics}
            revenue={dashboardRevenue}
            ebitda={dashboardEbitda}
            ebitdaPct={financeSummary?.current?.ebitdaPercentage ?? null}
            ratios={ratioReport?.kpis}
            onDrillDown={() => navigate("/dashboard/financial-statements")}
          />

          <div className="grid grid-cols-1 gap-2 xl:grid-cols-12">
            <Panel
              className="xl:col-span-7"
              title="Revenue Trend"
              icon={CurrencyRupeeIcon}
              trailing={
                <Meta>
                  {isSingleDay
                    ? "Hourly revenue breakdown"
                    : "Daily revenue overview"}
                </Meta>
              }
              bodyClass="p-2"
            >
              {!hasRevenueData ? (
                <EmptyState title="No revenue data yet" />
              ) : isSingleDay ? (
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart
                    data={hourlyChartData}
                    margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#f1f5f9"
                    />
                    <XAxis
                      dataKey="label"
                      tick={TICK}
                      axisLine={false}
                      tickLine={false}
                      interval={2}
                    />
                    <YAxis
                      tick={TICK}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={rupeeTick}
                    />
                    <Tooltip
                      formatter={tooltipFormatter((v) => rupees(v))}
                    />
                    <Bar dataKey="revenue" name="Revenue" fill="#ef4444" />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart
                    data={chartData}
                    margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="rg" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="5%"
                          stopColor="#ef4444"
                          stopOpacity={0.15}
                        />
                        <stop
                          offset="95%"
                          stopColor="#ef4444"
                          stopOpacity={0}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#f1f5f9"
                    />
                    <XAxis
                      dataKey="date"
                      tick={TICK}
                      axisLine={false}
                      tickLine={false}
                      interval={Math.max(1, Math.ceil(chartData.length / 7))}
                      tickFormatter={(v: string) => {
                        const [, mm, dd] = v.split("-");
                        return `${dd}/${mm}`;
                      }}
                    />
                    <YAxis
                      tick={TICK}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={rupeeTick}
                    />
                    {/* Same figure as the hourly chart above, so it is grouped
                        the same way — the bare <Tooltip /> here printed a raw
                        `5000` where the other printed `₹5,000`. */}
                    <Tooltip
                      formatter={tooltipFormatter((v) => rupees(v))}
                    />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      name="Revenue"
                      stroke="#b10000"
                      strokeWidth={2}
                      fill="url(#rg)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </Panel>

            <Panel
              className="xl:col-span-3"
              title="Orders"
              icon={ShoppingBagIcon}
              trailing={
                <Meta>{isSingleDay ? "Orders by hour" : "Daily order count"}</Meta>
              }
              bodyClass="p-2"
            >
              {!hasOrderData ? (
                <EmptyState title="No orders yet" />
              ) : (
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart
                    data={activeChartData}
                    margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#f1f5f9"
                    />
                    <XAxis
                      dataKey={isSingleDay ? "label" : "date"}
                      tick={TICK}
                      axisLine={false}
                      tickLine={false}
                      interval={
                        isSingleDay
                          ? 2
                          : Math.max(1, Math.ceil(chartData.length / 6))
                      }
                      tickFormatter={
                        isSingleDay
                          ? undefined
                          : (v: string) => {
                              const [, mm, dd] = v.split("-");
                              return `${dd}/${mm}`;
                            }
                      }
                    />
                    <YAxis tick={TICK} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Bar dataKey="orders" name="Orders" fill="#b10000" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Panel>

            <Panel
              className="xl:col-span-2"
              title="Order Split"
              icon={ChartPieIcon}
              trailing={<Meta>Revenue share</Meta>}
              bodyClass="p-2"
            >
              {onlinePercent === 0 && dineInPercent === 0 ? (
                <EmptyState title="No data" />
              ) : (
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    {/* The slices are already percentages, so the tooltip says
                        so rather than printing a bare `62`. */}
                    <Tooltip formatter={tooltipFormatter((v) => `${v}%`)} />
                    <Pie
                      data={[
                        { name: "Online", value: onlinePercent },
                        { name: "Dine In", value: dineInPercent },
                      ]}
                      cx="50%"
                      cy="45%"
                      innerRadius={30}
                      outerRadius={52}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      <Cell fill="#f43f5e" />
                      <Cell fill="#10b981" />
                    </Pie>
                    <Legend
                      verticalAlign="bottom"
                      height={20}
                      iconType="circle"
                      wrapperStyle={{ fontSize: "10px" }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </Panel>
          </div>

          <div className="grid grid-cols-1 gap-2 xl:grid-cols-12">
            <Panel
              className="xl:col-span-4"
              title="Online Orders"
              icon={GlobeAltIcon}
              trailing={<Meta>Incoming delivery orders</Meta>}
            >
              {onlineOrders.length === 0 ? (
                <EmptyState title="No live orders" />
              ) : (
                <div className="divide-y divide-gray-100">
                  {onlineOrders.map((order: any) => (
                    <div
                      key={order.id}
                      className="flex items-center gap-2 px-3 py-1.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-semibold tabular-nums text-gray-900">
                          {order.billNo}
                        </p>
                        <p className="truncate text-[10px] text-gray-400">
                          {order.customer?.name || "Guest"}
                        </p>
                      </div>
                      {/* Grouped like every other money figure on the page —
                          this one printed a raw `₹9000` beside a Recent Orders
                          table showing `₹9,000` for the same field. */}
                      <p className="shrink-0 text-[12px] font-semibold tabular-nums text-gray-900">
                        {rupees(order.total)}
                      </p>
                      <button
                        type="button"
                        className="shrink-0 bg-[#b10000] px-2 py-0.5 text-[10px] font-bold text-white transition hover:bg-[#950000]"
                      >
                        Accept
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Panel>

            <Panel
              className="xl:col-span-3"
              title="Top Selling Items"
              icon={FireIcon}
              trailing={<Meta>By quantity sold</Meta>}
            >
              {topItems.length === 0 ? (
                <EmptyState title="No item data yet" />
              ) : (
                <div className="divide-y divide-gray-100">
                  {topItems.map((item: any) => (
                    <RankRow
                      key={item.name}
                      name={item.name}
                      value={item.quantity}
                      share={Math.round((item.quantity / topItemsMax) * 100)}
                      tone="red"
                    />
                  ))}
                </div>
              )}
            </Panel>

            <Panel
              className="xl:col-span-3"
              title="Top Selling Categories"
              icon={Squares2X2Icon}
              trailing={<Meta>By quantity sold</Meta>}
            >
              {topCategories.length === 0 ? (
                <EmptyState title="No category data yet" />
              ) : (
                <div className="divide-y divide-gray-100">
                  {/* One tone, not the five-colour ramp this list used to draw.
                      The colour was indexed by rank, which the row order
                      already says — so five colours encoded nothing and read
                      as five different kinds of thing. */}
                  {topCategories.map((cat: any) => (
                    <RankRow
                      key={cat.name}
                      name={cat.name}
                      value={cat.quantity}
                      share={Math.round(
                        (cat.quantity / topCategoriesMax) * 100,
                      )}
                      tone="amber"
                    />
                  ))}
                </div>
              )}
            </Panel>

            <Panel
              className="xl:col-span-2"
              title="Payment Split"
              icon={CreditCardIcon}
              trailing={<Meta>By method</Meta>}
            >
              {paymentSplit.length === 0 ? (
                <EmptyState title="No payment data" />
              ) : (
                <div className="divide-y divide-gray-100">
                  {paymentSplit.map(([key, value]) => (
                    <div key={key} className="px-3 py-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="min-w-0 truncate text-[11px] font-semibold text-gray-700">
                          {key}
                        </p>
                        <p className="shrink-0 text-[12px] font-semibold tabular-nums text-gray-900">
                          {rupees(value)}
                        </p>
                      </div>
                      <ScoreBar
                        score={Math.min(
                          (Number(value) / paymentMax) * 100,
                          100,
                        )}
                        tone="blue"
                        showValue={false}
                        className="mt-1"
                      />
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </div>

          <Panel
            title="Recent Orders"
            icon={ReceiptPercentIcon}
            trailing={
              <div className="flex items-center gap-2">
                <Meta>Latest customer billing activity</Meta>
                <button
                  type="button"
                  className="shrink-0 border border-gray-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-gray-700 transition hover:bg-gray-50"
                >
                  View All
                </button>
              </div>
            }
          >
            {/* Branched here rather than left to ResponsiveTable's own
                `emptyMessage`, which draws a py-12 centred block — a third of a
                screen of nothing to say there are no bills yet. */}
            {recentOrders.length === 0 ? (
              <EmptyState title="No orders yet" />
            ) : (
              <ResponsiveTable
                columns={recentOrderColumns}
                data={recentOrders}
                rowKey={(r: any, i: number) => r.id ?? i}
                minWidth="48rem"
              />
            )}
          </Panel>
        </div>
      </div>
    </main>
  );
}
