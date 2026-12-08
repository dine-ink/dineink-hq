import dayjs from "dayjs";
import { Pagination, usePagination } from "@/design";
import { useAppSelector } from "@/store";
import { useGetCashSessionsQuery } from "@/store/api/operationsApi";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  ResponsiveContainer,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from "recharts";
import MobileTableCards from "@/components/common/MobileTableCards";
import { Skeleton } from "@/components/common/dashboardUi";
import {
  BanknotesIcon,
  ExclamationTriangleIcon,
} from "@heroicons/react/24/outline";
import { compactNumber } from "@/utils/chartFormatters";


export default function CashSessions() {
  const { from, to } = useAppSelector((s) => s.dateRange);
  const { selectedBranch } = useAppSelector((s) => s.branch);

  const { data: sessions = [], isFetching: loading } = useGetCashSessionsQuery(
    { branchId: selectedBranch?.id as number, from, to },
    { skip: !selectedBranch?.id },
  );

  const shortfallSessions = sessions.filter(
    (s: any) => Number(s.cashDifference || 0) < 0,
  );
  const surplusSessions = sessions.filter(
    (s: any) => Number(s.cashDifference || 0) > 0,
  );
  const totalShortfall = shortfallSessions.reduce(
    (sum: number, s: any) => sum + Math.abs(Number(s.cashDifference || 0)),
    0,
  );
  const totalSurplus = surplusSessions.reduce(
    (sum: number, s: any) => sum + Number(s.cashDifference || 0),
    0,
  );
  const netDiff = totalSurplus - totalShortfall;
  const bigDiscrepancy = sessions.filter(
    (s: any) => Math.abs(Number(s.cashDifference || 0)) > 500,
  );

  const sorted = [...sessions].sort(
    (a, b) => dayjs(a.businessDate).valueOf() - dayjs(b.businessDate).valueOf(),
  );
  const chartData = sorted.map((s: any) => ({
    date: dayjs(s.businessDate).format("DD/MM"),
    difference: Number(s.cashDifference || 0),
    opening: Number(s.openingCash || 0),
    closing: Number(s.closingCash || s.actualCash || 0),
  }));

  const sessionPager = usePagination(sorted, 10);
  if (loading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-12 w-full" />
        <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
        <Skeleton className="h-80 w-full" />
        <span className="sr-only">Loading cash sessions...</span>
      </div>
    );
  }

  return (
    <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
      <div className="mx-auto flex h-full w-full flex-col gap-2 overflow-hidden">
        <div className="border border-gray-200 bg-white px-3 py-2.5">
          <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-[#b10000]">
                <BanknotesIcon className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-[17px] font-bold leading-tight tracking-tight text-gray-900">
                  Cash Reconciliation
                </h1>
                <p className="text-[11px] leading-tight text-gray-500">
                  Daily cash session open/close, differences and shortfall alerts
                </p>
              </div>
            </div>
            <p className="text-[11px] tabular-nums text-gray-500">
              {from} → {to}
            </p>
          </div>
        </div>

        {/* ALERT */}
        {bigDiscrepancy.length > 0 && (
          <div className="flex items-start gap-2 border border-red-200 bg-red-50 px-4 py-3">
            <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <div>
              <p className="text-[13px] font-bold text-red-700">
                {bigDiscrepancy.length} session
                {bigDiscrepancy.length > 1 ? "s" : ""} with discrepancy &gt;
                ₹500 detected
              </p>
              <p className="mt-0.5 text-[11px] text-red-600">
                Review dates:{" "}
                {bigDiscrepancy
                  .map((s: any) => dayjs(s.businessDate).format("DD MMM"))
                  .join(", ")}{" "}
                — investigate immediately
              </p>
            </div>
          </div>
        )}

        {/* KPIs */}
        <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
          {[
            {
              label: "Total Sessions",
              value: sessions.length,
              sub: "days recorded",
              cls: "border-blue-100 bg-blue-50/60",
              val: "text-blue-700",
            },
            {
              label: "Total Shortfall",
              value: `₹${totalShortfall.toLocaleString("en-IN")}`,
              sub: `${shortfallSessions.length} sessions`,
              cls: "border-red-100 bg-red-50/60",
              val: "text-red-700",
            },
            {
              label: "Total Surplus",
              value: `₹${totalSurplus.toLocaleString("en-IN")}`,
              sub: `${surplusSessions.length} sessions`,
              cls: "border-emerald-100 bg-emerald-50/60",
              val: "text-emerald-700",
            },
            {
              label: "Net Difference",
              value: `${netDiff >= 0 ? "+" : ""}₹${netDiff.toLocaleString("en-IN")}`,
              sub: netDiff >= 0 ? "net surplus" : "net shortfall",
              cls:
                netDiff >= 0
                  ? "border-emerald-100 bg-emerald-50/60"
                  : "border-red-100 bg-red-50/60",
              val: netDiff >= 0 ? "text-emerald-700" : "text-red-700",
            },
          ].map((k) => (
            <div key={k.label} className="border border-gray-200 bg-white px-2.5 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
                {k.label}
              </p>
              <p className={`mt-1 text-[17px] font-bold leading-tight tabular-nums ${k.val}`}>
                {k.value}
              </p>
              <p className="text-[10px] text-gray-500">{k.sub}</p>
            </div>
          ))}
        </div>

        {/* CHARTS */}
        <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
          <div className="overflow-hidden border border-gray-200 bg-white">
            <div className="border-b border-gray-200 bg-gray-50 px-3 py-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wide text-gray-600">
                Cash Difference Trend
              </h3>
              <p className="text-[10px] normal-case text-gray-500">
                Positive = surplus · Negative = shortfall · Watch for patterns
              </p>
            </div>
            <div className="p-3">
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={200}>
                  <LineChart data={chartData}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#f1f5f9"
                    />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10, fill: "#6b7280" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: "#6b7280" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={compactNumber}
                    />
                    <Tooltip
                      formatter={(v: any) =>
                        `₹${Number(v).toLocaleString("en-IN")}`
                      }
                    />
                    <ReferenceLine
                      y={0}
                      stroke="#ef4444"
                      strokeDasharray="4 2"
                      strokeWidth={1.5}
                    />
                    <Line
                      type="monotone"
                      dataKey="difference"
                      name="Cash Difference"
                      stroke="#10b981"
                      strokeWidth={2}
                      dot={{ fill: "#10b981", r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-[200px] items-center justify-center text-[12px] text-gray-400">
                  No data for this period
                </div>
              )}
            </div>
          </div>

          <div className="overflow-hidden border border-gray-200 bg-white">
            <div className="border-b border-gray-200 bg-gray-50 px-3 py-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wide text-gray-600">
                Opening vs Closing Cash
              </h3>
              <p className="text-[10px] normal-case text-gray-500">
                Daily cash flow comparison
              </p>
            </div>
            <div className="p-3">
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={chartData} barGap={2}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#f1f5f9"
                    />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10, fill: "#6b7280" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: "#6b7280" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={compactNumber}
                    />
                    <Tooltip
                      formatter={(v: any) =>
                        `₹${Number(v).toLocaleString("en-IN")}`
                      }
                    />
                    <Bar
                      dataKey="opening"
                      name="Opening"
                      fill="#3b82f6"
                                          />
                    <Bar
                      dataKey="closing"
                      name="Closing"
                      fill="#10b981"
                                          />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-[200px] items-center justify-center text-[12px] text-gray-400">
                  No data for this period
                </div>
              )}
            </div>
          </div>
        </div>

        {/* SESSIONS TABLE */}
        <div className="overflow-hidden border border-gray-200 bg-white">
          <div className="border-b border-gray-200 bg-gray-50 px-3 py-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wide text-gray-600">
              Session History
            </h3>
            <p className="text-[10px] normal-case text-gray-500">
              All daily cash sessions with opening, expected and actual amounts
            </p>
          </div>
          <div className="overflow-x-auto">
            <MobileTableCards>
            <table className="min-w-full text-[12px]">
              <thead className="bg-gray-50">
                <tr className="border-b border-gray-100">
                  {/* Money is right-aligned so expected and actual line up
                      digit for digit — on a reconciliation table that
                      comparison is the entire point. */}
                  {[
                    { label: "Date" },
                    { label: "Opened By" },
                    { label: "Open Time" },
                    { label: "Close Time" },
                    { label: "Opening", money: true },
                    { label: "Expected", money: true },
                    { label: "Actual", money: true },
                    { label: "Difference", money: true },
                    { label: "Notes" },
                    { label: "Status" },
                  ].map((h) => (
                    <th
                      key={h.label}
                      className={`px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-gray-500 ${h.money ? "text-right" : "text-left"}`}
                    >
                      {h.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorted.length > 0 ? (
                  sessionPager.pageRows.map((s: any) => {
                    const diff = Number(s.cashDifference || 0);
                    const isBig = Math.abs(diff) > 500;
                    return (
                      <tr
                        key={s.id}
                        className={`border-b border-gray-50 transition hover:bg-gray-50/40 ${isBig ? "bg-red-50/60" : ""}`}
                      >
                        <td className="px-3 py-1.5 font-semibold text-gray-900">
                          {dayjs(s.businessDate).format("DD MMM YYYY")}
                          {isBig && (
                            <span className="ml-1.5 bg-red-100 px-1.5 py-0.5 text-[8px] font-bold text-red-600">
                              ALERT
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-1.5 text-gray-600">
                          {s.openedBy?.name || "—"}
                        </td>
                        <td className="px-3 py-1.5 text-gray-500">
                          {s.openedAt
                            ? dayjs(s.openedAt).format("h:mm A")
                            : "—"}
                        </td>
                        <td className="px-3 py-1.5 text-gray-500">
                          {s.closedAt
                            ? dayjs(s.closedAt).format("h:mm A")
                            : "—"}
                        </td>
                        <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                          ₹{Number(s.openingCash || 0).toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                          ₹{Number(s.expectedCash || 0).toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-1.5 text-right font-bold tabular-nums text-gray-900">
                          ₹
                          {Number(
                            s.actualCash || s.closingCash || 0,
                          ).toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-1.5 text-right">
                          {/* The one column where colour is real signal:
                              surplus against shortfall. */}
                          <span
                            className={`font-bold tabular-nums ${diff > 0 ? "text-emerald-700" : diff < 0 ? "text-red-700" : "text-gray-500"}`}
                          >
                            {diff === 0
                              ? "Balanced"
                              : `${diff > 0 ? "+" : ""}₹${diff.toLocaleString("en-IN")}`}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 max-w-[150px] truncate text-gray-500">
                          {s.notes || "—"}
                        </td>
                        <td className="px-3 py-1.5">
                          <span
                            className={`px-2.5 py-0.5 text-[10px] font-semibold ${s.status === "CLOSED" ? "bg-emerald-50 text-emerald-600" : "bg-orange-50 text-orange-600"}`}
                          >
                            {s.status || "OPEN"}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td
                      colSpan={10}
                      className="py-14 text-center text-[12px] text-gray-400"
                    >
                      No cash sessions found. Sessions are created when staff
                      open/close the register each day.
                    </td>
                  </tr>
                )}
              </tbody>
              {sessions.length > 0 && (
                <tfoot className="border-t border-gray-200 bg-gray-50">
                  <tr>
                    <td
                      colSpan={4}
                      className="px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-gray-600"
                    >
                      Totals · all {sessions.length} sessions
                    </td>
                    <td className="px-3 py-2 text-right text-[11px] font-bold tabular-nums text-gray-700">
                      ₹
                      {sessions
                        .reduce((s, r) => s + Number(r.openingCash || 0), 0)
                        .toLocaleString("en-IN")}
                    </td>
                    <td className="px-3 py-2 text-right text-[11px] font-bold tabular-nums text-gray-700">
                      ₹
                      {sessions
                        .reduce((s, r) => s + Number(r.expectedCash || 0), 0)
                        .toLocaleString("en-IN")}
                    </td>
                    <td className="px-3 py-2 text-right text-[11px] font-bold tabular-nums text-gray-900">
                      ₹
                      {sessions
                        .reduce(
                          (s, r) =>
                            s + Number(r.actualCash || r.closingCash || 0),
                          0,
                        )
                        .toLocaleString("en-IN")}
                    </td>
                    <td
                      className={`px-3 py-2 text-right text-[11px] font-bold tabular-nums ${netDiff >= 0 ? "text-emerald-700" : "text-red-700"}`}
                    >
                      {netDiff >= 0 ? "+" : ""}₹
                      {netDiff.toLocaleString("en-IN")}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              )}
            </table>
            </MobileTableCards>
          </div>
          <Pagination
            page={sessionPager.page}
            totalPages={sessionPager.totalPages}
            onPageChange={sessionPager.setPage}
            pageSize={sessionPager.pageSize}
            onPageSizeChange={sessionPager.setPageSize}
            range={{ from: sessionPager.from, to: sessionPager.to, total: sessionPager.total, noun: "sessions" }}
          />
        </div>
      </div>
    </main>
  );
}
