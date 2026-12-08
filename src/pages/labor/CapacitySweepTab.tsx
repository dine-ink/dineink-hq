import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartBarIcon, ClockIcon, TableCellsIcon } from "@heroicons/react/24/outline";
import { Alert, MetricCard } from "@/design";
import { DENSE_CONTROL, TICK, fmtFte, fmtMinutes } from "./laborCategories";
import { useLaborQuery, useLaborScope } from "./useLaborApi";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, SkeletonRows } from "@/components/common/dashboardUi";

// The whole trading day at a glance: required staff per hour, which station is
// busiest, and which hours are equipment-bound. Answers "WHEN does the kitchen
// break?" rather than only "how badly".

interface SweepStation {
  stationId: number;
  code: string;
  name: string;
  workloadMinutes: number;
  requiredFte: number;
  isEquipmentBound: boolean;
  equipmentUtilizationPercent: number | null;
  unservableItemsPerHour: number;
}

interface SweepHour {
  hour: number;
  label: string;
  expectedOrders: number;
  daysWithData: number;
  totalWorkloadMinutes: number;
  totalRequiredFte: number;
  recommendedHeadcount: number;
  busiestStationCode: string | null;
  equipmentBoundStationCodes: string[];
  perStation: SweepStation[];
}

interface SweepResponse {
  trailingDays: number;
  stations: { stationId: number; code: string; name: string }[];
  hours: SweepHour[];
  peakHour: { hour: number; label: string; requiredFte: number; recommendedHeadcount: number } | null;
}

const STATION_COLORS = ["#b10000", "#f97316", "#3b82f6", "#7c3aed", "#059669", "#0891b2", "#db2777", "#65a30d"];

/** Numeric columns are right-aligned on the header as well as the cell — a
 *  left-aligned header over right-aligned digits reads as a mis-set column. */
const NUMERIC_COLUMNS = new Set(["Orders", "Workload", "Required", "Staff", "Days of data"]);

export default function CapacitySweepTab() {
  const { restaurantId, branchId } = useLaborScope();
  const [days, setDays] = useState(30);

  const path = restaurantId && branchId ? `/${restaurantId}/${branchId}/capacity-sweep?days=${days}` : null;
  const { data, loading, error } = useLaborQuery<SweepResponse>(path);

  // Only hours the kitchen actually trades in — a 24-row chart of mostly zeros
  // buries the four hours that matter.
  const activeHours = useMemo(
    () => (data?.hours || []).filter((h) => h.expectedOrders > 0 || h.totalRequiredFte > 0),
    [data?.hours],
  );

  /**
   * Per-station series are namespaced rather than keyed by the raw code.
   *
   * Station codes are owner-entered, and these rows also carry `label`,
   * `orders` and `requiredFte` for the axis and the order line. A station
   * coded ORDERS or LABEL silently overwrote one of those — the order line
   * would have plotted an FTE figure, or the X axis would have lost its hour.
   * A prefix no code can collide with keeps the two namespaces apart.
   */
  const stationKey = (code: string) => `st:${code}`;

  const chartData = activeHours.map((h) => {
    const row: Record<string, number | string> = {
      label: h.label,
      requiredFte: h.totalRequiredFte,
      orders: h.expectedOrders,
    };
    h.perStation.forEach((s) => {
      row[stationKey(s.code)] = s.requiredFte;
    });
    return row;
  });

  const equipmentBoundHours = activeHours.filter((h) => h.equipmentBoundStationCodes.length > 0);
  const totalDayWorkload = activeHours.reduce((s, h) => s + h.totalWorkloadMinutes, 0);

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-1.5 border border-gray-200 bg-white px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-3xl text-[11px] leading-snug text-gray-500">
          Required staff for every trading hour, from the average day in your history. Red hours are
          equipment-bound — those are the ones a hire cannot fix.
        </p>
        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className={`shrink-0 ${DENSE_CONTROL}`}
          aria-label="History window"
        >
          {[14, 30, 60, 90].map((d) => (
            <option key={d} value={d}>
              Last {d} days
            </option>
          ))}
        </select>
      </div>

      {error && <Alert variant="danger" title="Could not load the capacity sweep">{error}</Alert>}

      {loading && (
        <Panel title="Computing hour-by-hour capacity…">
          <SkeletonRows count={4} />
        </Panel>
      )}

      {!loading && data && activeHours.length === 0 && (
        <Panel title="Capacity by Hour" icon={ClockIcon}>
          <EmptyState
            title={`No workload to show — either there are no orders in the last ${days} days, or no menu item has station labor standards yet. Both are needed before an hourly requirement can be computed.`}
          />
        </Panel>
      )}

      {!loading && data && activeHours.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
            <MetricCard
              label="Peak Hour"
              value={data.peakHour?.label || "—"}
              sub={data.peakHour ? `${data.peakHour.recommendedHeadcount} staff needed` : "no peak found"}
              status="secondary"
            />
            <MetricCard
              label="Peak Requirement"
              value={fmtFte(data.peakHour?.requiredFte)}
              sub="staff-equivalents at the busiest hour"
              status="warning"
            />
            <MetricCard
              label="Daily Kitchen Workload"
              value={fmtMinutes(totalDayWorkload)}
              sub={`${(totalDayWorkload / 60).toFixed(1)} labor hours on an average day`}
              status="info"
            />
            <MetricCard
              label="Equipment-Bound Hours"
              value={equipmentBoundHours.length}
              sub={
                equipmentBoundHours.length > 0
                  ? "hiring will not raise output in these"
                  : "no throughput ceiling reached"
              }
              status={equipmentBoundHours.length > 0 ? "danger" : "success"}
            />
          </div>

          {/* Stacked per-station requirement */}
          <Panel
            title="Required Staff by Station, by Hour"
            icon={ChartBarIcon}
            trailing={
              <span className="shrink-0 text-right text-[10px] text-gray-500">
                where the bars and the order line diverge, the item mix drives the workload
              </span>
            }
          >
            <div className="p-2">
              <ResponsiveContainer width="100%" height={220}>
                <ComposedChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="label" tick={TICK} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="left" tick={TICK} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="right" orientation="right" tick={TICK} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                  {data.stations.map((s, i) => (
                    <Bar
                      key={s.stationId}
                      yAxisId="left"
                      dataKey={stationKey(s.code)}
                      name={s.name}
                      stackId="stations"
                      fill={STATION_COLORS[i % STATION_COLORS.length]}
                    />
                  ))}
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="orders"
                    name="Orders"
                    stroke="#111827"
                    strokeWidth={2}
                    strokeDasharray="4 2"
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          {/* Headcount per hour */}
          <Panel
            title="Recommended Headcount by Hour"
            icon={ChartBarIcon}
            trailing={
              <span className="shrink-0 text-right text-[10px] text-gray-500">
                rounded up from the pooled requirement, not per station — which would overstate headcount
              </span>
            }
          >
            <div className="p-2">
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={activeHours}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="label" tick={TICK} axisLine={false} tickLine={false} />
                  <YAxis tick={TICK} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip formatter={(v: any) => `${v} staff`} />
                  <Bar dataKey="recommendedHeadcount" name="Staff needed" >
                    {activeHours.map((h, i) => (
                      <Cell
                        key={`hc-${i}`}
                        fill={h.equipmentBoundStationCodes.length > 0 ? "#dc2626" : "#b10000"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              {equipmentBoundHours.length > 0 && (
                <p className="mt-1 flex items-center gap-1.5 px-1 text-[10px] text-gray-400">
                  <span className="h-2 w-2 shrink-0 bg-red-600" aria-hidden="true" />
                  Bright red hours have at least one station at its throughput ceiling
                </p>
              )}
            </div>
          </Panel>

          {/* Hour table */}
          <Panel title="Hour Detail" icon={TableCellsIcon}>
            <div className="overflow-x-auto">
              <MobileTableCards>
              <table className="min-w-full text-[11px]">
                <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  <tr className="border-b border-gray-200">
                    {["Hour", "Orders", "Workload", "Required", "Staff", "Busiest station", "At ceiling", "Days of data"].map(
                      (h) => (
                        <th
                          key={h}
                          className={`whitespace-nowrap px-3 py-1.5 ${
                            NUMERIC_COLUMNS.has(h) ? "text-right" : "text-left"
                          }`}
                        >
                          {h}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {activeHours.map((h) => (
                    // The at-ceiling hours used to tint the whole row red. The
                    // dot in the "At ceiling" cell says the same thing without
                    // a table that is half pink.
                    <tr key={h.hour} className="border-b border-gray-100 last:border-0 hover:bg-gray-50/70">
                      <td className="px-3 py-1.5 font-semibold tabular-nums text-gray-900">{h.label}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-500">{h.expectedOrders}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-700">
                        {fmtMinutes(h.totalWorkloadMinutes)}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-700">
                        {fmtFte(h.totalRequiredFte)}
                      </td>
                      <td className="px-3 py-1.5 text-right font-bold tabular-nums text-gray-900">
                        {h.recommendedHeadcount}
                      </td>
                      <td className="px-3 py-1.5 text-gray-500">{h.busiestStationCode || "—"}</td>
                      <td className="px-3 py-1.5">
                        {h.equipmentBoundStationCodes.length > 0 ? (
                          <span className="flex items-center gap-1.5">
                            <span className="h-2 w-2 shrink-0 bg-red-600" aria-hidden="true" />
                            <span className="font-semibold text-red-700">
                              {h.equipmentBoundStationCodes.join(", ")}
                            </span>
                          </span>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-400">{h.daysWithData}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </MobileTableCards>
            </div>
          </Panel>

          <Alert variant="info" title="These are hourly averages">
            Each row averages that hour of the day across the last {data.trailingDays} days, so a rush inside
            the hour is smoothed away. Use the Staffing Plan tab for the 15-minute view and the burst warning
            that comes with it.
          </Alert>
        </>
      )}
    </div>
  );
}
