import { useAppSelector } from "@/store";
import {
  useGetKitchenAnalyticsQuery,
  useGetPeakHourAnalysisQuery,
  useGetEtaPredictionQuery,
} from "@/store/api/analyticsApi";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  Cell,
  ResponsiveContainer,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from "recharts";
import { FireIcon } from "@heroicons/react/24/outline";
import { PageContainer, PageHeader, MetricCard, LoadingOverlay, Alert, type MetricStatus } from "@/design";
import MobileTableCards from "@/components/common/MobileTableCards";
import { Panel } from "@/components/common/dashboardUi";

const TICK = { fontSize: 10, fill: "#6b7280" };

/**
 * The completion-time SLA, in minutes.
 *
 * It was the bare number 30, eight times over: two SLA reference lines on the
 * charts, a third on the order-type bars, the three duration thresholds in the
 * slowest-orders table, the "30m SLA" annotation, and the "orders under 30 min"
 * caption. Changing the target meant finding all eight.
 *
 * It mirrors `SLA_MINUTES` in the backend's analyticsAdvanced.service.ts, which
 * is what actually computes `summary.slaPercent`. The two are not linked — if
 * the server's target moves, this has to move with it, or the page will draw a
 * line the percentage beside it does not agree with.
 */
const SLA_MINUTES = 30;

/** Table occupancy bands, in minutes. Only ever used by the table-turn list. */
const TURN_FAST_MAX = 30;
const TURN_NORMAL_MAX = 45;

/** A duration's tone against the SLA — the same three bands everywhere. */
const durationTone = (minutes: number): string =>
  minutes > SLA_MINUTES * 1.5
    ? "text-red-600"
    : minutes > SLA_MINUTES
      ? "text-orange-500"
      : "text-emerald-600";

/** "07:45 pm", or an em dash for a timestamp that will not parse. */
const clockTime = (value: unknown): string => {
  const d = new Date(value as string);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
};

// KpiCard's old "red/emerald/blue/orange/violet" color prop mapped onto the
// design system's semantic status names, so every call site below keeps
// its exact previous appearance without needing to be re-authored.
const legacyColorToStatus: Record<string, MetricStatus> = {
  red: "danger",
  emerald: "success",
  blue: "info",
  orange: "warning",
  violet: "secondary",
};

export default function Kitchen() {
  const { from, to } = useAppSelector((s) => s.dateRange);
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);

  /**
   * Three queries where there was one effect with two nested try/catch blocks
   * inside it. The nesting was there so a failing peak-hour or ETA request
   * would not take the kitchen figures down with it; separate queries give
   * that outright.
   *
   * The two branch-scoped ones are skipped without a branch, which is what
   * the `if (selectedBranch?.id)` wrapper did.
   */
  const kitchenQ = useGetKitchenAnalyticsQuery(
    {
      restaurantId: user?.restaurantId as number,
      branchId: selectedBranch?.id,
      from,
      to,
    },
    { skip: !user?.restaurantId },
  );
  const peakQ = useGetPeakHourAnalysisQuery(
    {
      restaurantId: user?.restaurantId as number,
      branchId: selectedBranch?.id as number,
      from,
      to,
    },
    { skip: !user?.restaurantId || !selectedBranch?.id },
  );
  const etaQ = useGetEtaPredictionQuery(
    {
      restaurantId: user?.restaurantId as number,
      branchId: selectedBranch?.id as number,
    },
    { skip: !user?.restaurantId || !selectedBranch?.id },
  );

  const data = kitchenQ.data ?? null;
  const peakHourData = peakQ.data ?? null;
  const etaData = etaQ.data ?? null;
  const loading = kitchenQ.isFetching;

  if (loading) {
    return <LoadingOverlay label="Loading kitchen analytics..." />;
  }

  const summary = data?.summary || {};
  const hourlyData = data?.hourlyData || [];
  const dailyTrend = data?.dailyTrend || [];
  const tableTurnData = data?.tableTurnData || [];
  const topItems = data?.topItems || [];
  const slowestOrders = data?.slowestOrders || [];
  const orderTypeSpeeds = data?.orderTypeSpeeds || [];

  // Only show active kitchen hours (6am–midnight)
  const activeHours = hourlyData.filter(
    (h: any) => h.hour >= 6 && h.hour <= 23,
  );
  // Hours that actually recorded a completion time — the only ones the timing
  // line can honestly plot.
  const timedHours = activeHours.filter((h: any) => h.avgTime > 0);

  // The busiest item's count, for the bar scale. It was recomputed inside the
  // map on every row, and `|| 1` there also caught a genuine zero.
  const topCount = Math.max(...topItems.map((i: any) => Number(i.count) || 0), 1);

  const overSlaCount = slowestOrders.filter(
    (o: any) => o.durationMinutes > SLA_MINUTES,
  ).length;

  const peakHourly = peakHourData?.hourly || [];
  const peakCurrent = peakHourData?.current || null;
  const ETA_TYPES: { label: string; eta: any; tone: string }[] = [
    { label: "Dine-In ETA", eta: etaData?.dineIn || null, tone: "blue" },
    { label: "Takeaway ETA", eta: etaData?.takeaway || null, tone: "violet" },
    { label: "Delivery ETA", eta: etaData?.delivery || null, tone: "emerald" },
  ];

  return (
    <PageContainer>
      <PageHeader
        icon={<FireIcon className="h-5 w-5 text-white" />}
        title="Kitchen Analytics"
        subtitle="Order speed, SLA compliance, kitchen throughput and table turn rate"
        actions={<p className="text-[11px] text-gray-400">{from} → {to}</p>}
      />

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-5">
        <MetricCard label="Total Orders" value={summary.totalOrders || 0} sub="completed orders" status={legacyColorToStatus.blue} />
        <MetricCard label="Avg Completion Time" value={`${summary.avgTime || 0}m`} sub="from order to serve" status={legacyColorToStatus.orange} />
        {/* A period with no completed orders has no SLA figure. It used to be
            read as `summary.slaPercent >= 80`, which is false for undefined, so
            a branch with nothing to measure showed a red 0% — indistinguishable
            from one that missed the target on every order. */}
        <MetricCard
          label="SLA Compliance"
          value={summary.slaPercent == null ? "—" : `${summary.slaPercent}%`}
          sub={`orders under ${SLA_MINUTES} min`}
          status={
            summary.slaPercent == null
              ? "neutral"
              : legacyColorToStatus[summary.slaPercent >= 80 ? "emerald" : "red"]
          }
        />
        <MetricCard label="Fastest Order" value={`${summary.fastestOrder || 0}m`} sub="best completion time" status={legacyColorToStatus.emerald} />
        <MetricCard label="Peak Hour" value={summary.peakHourLabel || "—"} sub="highest kitchen load" status={legacyColorToStatus.violet} />
      </div>

      {/* CHARTS ROW 1 */}
        <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
          {/* Hourly Throughput */}
          <Panel
            title="Throughput by Hour"
            trailing={<span className="text-[10px] text-gray-500">Orders received per hour</span>}
          >
            <div className="p-2">
              {activeHours.length > 0 ? (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={activeHours}>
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
                    <YAxis tick={TICK} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Bar
                      dataKey="orders"
                      name="Orders"
                      fill="#f97316"
                                          />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-[200px] items-center justify-center text-[12px] text-gray-400">
                  No completed order data for this period
                </div>
              )}
            </div>
          </Panel>

          {/* Avg Completion Time by Hour */}
          <Panel
            title="Avg Completion Time by Hour"
            trailing={<span className="text-[10px] text-gray-500">When the kitchen is slowest</span>}
          >
            <div className="p-2">
              {/* Guard and data now use the same filter. The guard asked for
                  hours with a timing, then plotted hours with orders — so an
                  hour that took orders but recorded no timing was drawn as a
                  0-minute point, reading as instant service. */}
              {timedHours.length > 0 ? (
                <ResponsiveContainer width="100%" height={200}>
                  <LineChart data={timedHours}>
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
                      unit="m"
                    />
                    <Tooltip formatter={(v: any) => `${v} min`} />
                    <ReferenceLine
                      y={SLA_MINUTES}
                      stroke="#ef4444"
                      strokeDasharray="4 2"
                      strokeWidth={1.5}
                      label={{
                        value: `${SLA_MINUTES}m SLA`,
                        position: "right",
                        fontSize: 9,
                        fill: "#ef4444",
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="avgTime"
                      name="Avg Time (min)"
                      stroke="#f97316"
                      strokeWidth={2}
                      dot={{ fill: "#f97316", r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-[200px] items-center justify-center text-[12px] text-gray-400">
                  No timing data available
                </div>
              )}
            </div>
          </Panel>
        </div>

        {/* CHARTS ROW 2 */}
        <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
          {/* Daily Trend */}
          <Panel
            title="Daily Completion Trend"
            trailing={<span className="text-[10px] text-gray-500">Avg completion time per day</span>}
          >
            <div className="p-2">
              {dailyTrend.length > 1 ? (
                <ResponsiveContainer width="100%" height={180}>
                  <LineChart data={dailyTrend}>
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
                    />
                    <YAxis
                      tick={TICK}
                      axisLine={false}
                      tickLine={false}
                      unit="m"
                    />
                    <Tooltip formatter={(v: any) => `${v} min`} />
                    <ReferenceLine
                      y={SLA_MINUTES}
                      stroke="#ef4444"
                      strokeDasharray="4 2"
                      strokeWidth={1}
                    />
                    <Line
                      type="monotone"
                      dataKey="avgTime"
                      name="Avg Time"
                      stroke="#f97316"
                      strokeWidth={2}
                      dot={{ fill: "#f97316", r: 2 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-[180px] items-center justify-center text-[12px] text-gray-400">
                  Not enough days of data
                </div>
              )}
            </div>
          </Panel>

          {/* Order Type Speed */}
          <Panel
            title="Speed by Order Type"
            trailing={<span className="text-[10px] text-gray-500">Which type takes longest</span>}
          >
            <div className="p-2">
              {orderTypeSpeeds.length > 0 ? (
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={orderTypeSpeeds} layout="vertical">
                    <CartesianGrid
                      strokeDasharray="3 3"
                      horizontal={false}
                      stroke="#f1f5f9"
                    />
                    <XAxis
                      type="number"
                      tick={TICK}
                      axisLine={false}
                      tickLine={false}
                      unit="m"
                    />
                    <YAxis
                      dataKey="type"
                      type="category"
                      tick={TICK}
                      axisLine={false}
                      tickLine={false}
                      width={80}
                    />
                    <Tooltip formatter={(v: any) => `${v} min`} />
                    <ReferenceLine
                      x={SLA_MINUTES}
                      stroke="#ef4444"
                      strokeDasharray="4 2"
                      strokeWidth={1}
                    />
                    <Bar
                      dataKey="avgTime"
                      name="Avg Time (min)"
                      fill="#f97316"
                                          />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-[180px] items-center justify-center text-[12px] text-gray-400">
                  No order type data
                </div>
              )}
            </div>
          </Panel>
        </div>

        {/* TABLE TURN + TOP ITEMS */}
        <div className="grid grid-cols-1 items-start gap-2 xl:grid-cols-2">
          {/* Table Turn Rate */}
          <Panel
            title="Table Turn Rate"
            trailing={<span className="text-[10px] text-gray-500">Avg occupancy per order</span>}
          >
            {tableTurnData.length > 0 ? (
              <div className="divide-y divide-gray-100">
                {tableTurnData.slice(0, 8).map((t: any) => (
                  <div
                    key={t.name}
                    className="flex items-center justify-between gap-3 px-3 py-1.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[12px] font-semibold text-gray-900">
                        {t.name}
                      </p>
                      <p className="text-[10px] tabular-nums text-gray-400">
                        {t.count} orders
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p
                        className={`text-[13px] font-bold tabular-nums ${
                          t.avgTime <= TURN_FAST_MAX
                            ? "text-emerald-600"
                            : t.avgTime <= TURN_NORMAL_MAX
                              ? "text-orange-500"
                              : "text-red-600"
                        }`}
                      >
                        {t.avgTime}m
                      </p>
                      <p className="text-[10px] text-gray-400">
                        {t.avgTime <= TURN_FAST_MAX
                          ? "Fast"
                          : t.avgTime <= TURN_NORMAL_MAX
                            ? "Normal"
                            : "Slow"}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="px-3 py-3 text-[11px] text-gray-400">
                No table data — only dine-in orders are tracked.
              </p>
            )}
          </Panel>

          {/* Top Kitchen Items */}
          <Panel
            title="Top Items from Kitchen"
            trailing={<span className="text-[10px] text-gray-500">Most prepared — plan prep batches</span>}
          >
            {topItems.length > 0 ? (
              <div className="divide-y divide-gray-100">
                {topItems.map((item: any, i: number) => (
                  /* Bar on the same row as the name rather than stacked under
                     it: two lines per item made this list twice as tall as the
                     table-turn one beside it for the same number of rows. */
                  <div key={item.name} className="flex items-center gap-2 px-3 py-1.5">
                    <span className="w-5 shrink-0 text-center text-[10px] font-bold tabular-nums text-gray-300">
                      {i + 1}
                    </span>
                    <p className="w-32 shrink-0 truncate text-[12px] font-semibold text-gray-900">
                      {item.name}
                    </p>
                    <div className="h-1.5 min-w-0 flex-1 bg-gray-100">
                      <div
                        className="h-full bg-gray-400"
                        style={{ width: `${Math.round((item.count / topCount) * 100)}%` }}
                      />
                    </div>
                    <p className="w-10 shrink-0 text-right text-[12px] font-bold tabular-nums text-gray-900">
                      {item.count}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="px-3 py-3 text-[11px] text-gray-400">No kitchen item data.</p>
            )}
          </Panel>
        </div>

        {/* PEAK HOUR DEPLETION — three things, so three blocks. It used to be
            one panel wrapping six MetricCards and a chart, i.e. cards inside a
            card inside a card, with its own sub-headings acting as a second
            tier of panel titles. */}
        {peakCurrent ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
              <MetricCard
                label="Current Queue Depth"
                value={peakCurrent.queueDepth ?? 0}
                sub="orders currently in kitchen"
                status={legacyColorToStatus[peakCurrent.isBottleneckNow ? "red" : "blue"]}
              />
              <MetricCard
                label="Current Utilization"
                value={
                  peakCurrent.utilizationPercentNow != null
                    ? `${peakCurrent.utilizationPercentNow}%`
                    : "—"
                }
                sub="of kitchen capacity"
                status={legacyColorToStatus[peakCurrent.isBottleneckNow ? "red" : "orange"]}
              />
              <MetricCard
                label="Bottleneck Right Now"
                value={peakCurrent.isBottleneckNow ? "Yes" : "No"}
                sub="based on current queue vs. staffing"
                status={legacyColorToStatus[peakCurrent.isBottleneckNow ? "red" : "emerald"]}
              />
            </div>
            {peakCurrent.throttleSuggested && (
              <Alert variant="warning" title="Kitchen at capacity">
                Consider holding new dine-in orders until load decreases. This
                is informational only — order throttling is managed from the POS
                app.
              </Alert>
            )}
          </div>
        ) : (
          <p className="border border-gray-200 bg-white px-3 py-2 text-[11px] text-gray-400">
            No live queue data available.
          </p>
        )}

        <Panel
          title="Orders vs. Staff Requirement by Hour"
          trailing={
            peakHourly.some((h: any) => h.isBottleneck) ? (
              <span className="flex items-center gap-1.5 text-[10px] text-gray-500">
                <span className="h-2 w-2 shrink-0 bg-red-500" />
                Bottleneck hours — staffing likely short for the volume
              </span>
            ) : undefined
          }
        >
            <div className="p-2">
              {peakHourly.length > 0 ? (
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={peakHourly}>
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
                    <YAxis tick={TICK} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar
                      dataKey="orders"
                      name="Orders"
                                          >
                      {peakHourly.map((entry: any, idx: number) => (
                        <Cell
                          key={`peak-cell-${idx}`}
                          fill={entry.isBottleneck ? "#ef4444" : "#f97316"}
                        />
                      ))}
                    </Bar>
                    <Bar
                      dataKey="staffRequirement"
                      name="Staff Required"
                      fill="#3b82f6"
                                          />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-[200px] items-center justify-center text-[12px] text-gray-400">
                  No peak hour data for this period
                </div>
              )}
            </div>
        </Panel>

        {/* ETA predictions */}
        <Panel
          title="Predicted Order Completion Time"
          trailing={<span className="text-[10px] text-gray-500">ETA by order type</span>}
        >
            <div className="grid grid-cols-1 gap-2 p-2 sm:grid-cols-3">
              {/* All three read the same way now. Only Delivery used to check
                  `sampleSize`, so a Dine-In or Takeaway prediction built on no
                  completed orders at all still printed a confident number with
                  "Historical avg: 0m" beneath it. */}
              {ETA_TYPES.map(({ label, eta, tone }) => {
                const hasSample = !!eta && (eta.sampleSize ?? 1) > 0;
                return (
                  <MetricCard
                    key={label}
                    label={label}
                    value={hasSample ? `${eta.predictedMinutes}m` : "—"}
                    sub={
                      hasSample
                        ? `Historical avg: ${eta.historicalAvgMinutes}m`
                        : eta?.note || "No completed orders to predict from"
                    }
                    status={hasSample ? legacyColorToStatus[tone] : "neutral"}
                  />
                );
              })}
            </div>
        </Panel>

        {/* SLOWEST ORDERS */}
        {/* The subtitle claimed these were "orders that exceeded 30 min SLA",
            but the table renders every row the endpoint returns, SLA column and
            all — including the ones marked Met. It is the slowest orders, which
            is not the same list, and the panel now says so. The count of those
            actually over the target moves into the header where it is the one
            number worth carrying. */}
        <Panel
          title="Slowest Orders"
          trailing={
            <span className="flex items-center gap-2 text-[10px] text-gray-500">
              <span>Longest completions first — investigate root cause</span>
              {overSlaCount > 0 && (
                <span className="font-bold tabular-nums text-red-600">
                  {overSlaCount} over SLA
                </span>
              )}
            </span>
          }
        >
          <div className="overflow-x-auto">
            <MobileTableCards>
            <table className="min-w-full text-[12px]">
              <thead className="border-b border-gray-200 bg-gray-50">
                <tr>
                  {[
                    { label: "Order ID" },
                    { label: "Type" },
                    { label: "Table" },
                    { label: "Duration", numeric: true },
                    { label: "Started At", numeric: true },
                    { label: "SLA" },
                  ].map((h) => (
                    <th
                      key={h.label}
                      className={`px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-gray-400 ${
                        h.numeric ? "text-right" : "text-left"
                      }`}
                    >
                      {h.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {slowestOrders.length > 0 ? (
                  slowestOrders.map((o: any) => (
                    /* No tinted row for an over-SLA order: with most of this
                       table over the target the tint became the background
                       rather than a signal. The duration and the SLA verdict
                       carry the colour instead. */
                    <tr key={o.id}>
                      <td className="px-3 py-1.5 font-semibold tabular-nums text-gray-900">
                        #{o.id}
                      </td>
                      <td className="px-3 py-1.5 text-gray-600">
                        {(o.orderType || "DINE_IN").replace("_", " ")}
                      </td>
                      <td className="px-3 py-1.5 text-gray-500">
                        {o.tableName || "—"}
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        <span className={`font-bold tabular-nums ${durationTone(o.durationMinutes)}`}>
                          {o.durationMinutes}m
                        </span>
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-500">
                        {clockTime(o.startedAt)}
                      </td>
                      <td className="px-3 py-1.5">
                        <span
                          className={`flex items-center gap-1.5 text-[11px] font-semibold ${
                            o.durationMinutes <= SLA_MINUTES
                              ? "text-emerald-700"
                              : "text-red-600"
                          }`}
                        >
                          <span
                            className={`h-2 w-2 shrink-0 ${
                              o.durationMinutes <= SLA_MINUTES ? "bg-emerald-600" : "bg-red-600"
                            }`}
                          />
                          {o.durationMinutes <= SLA_MINUTES ? "Met" : "Missed"}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3 py-3 text-center text-[11px] text-gray-400"
                    >
                      No completed orders with timing data in this period
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            </MobileTableCards>
          </div>
        </Panel>
    </PageContainer>
  );
}

