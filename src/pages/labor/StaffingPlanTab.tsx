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
import {
  ChartBarIcon,
  ClockIcon,
  CurrencyRupeeIcon,
  LightBulbIcon,
  QueueListIcon,
  Squares2X2Icon,
  UserGroupIcon,
  UsersIcon,
} from "@heroicons/react/24/outline";
import { Alert, MetricCard } from "@/design";
import {
  BASIS_OPTIONS,
  confidenceStyle,
  constraintStyle,
  DENSE_CONTROL,
  HOUR_OPTIONS,
  PLAN_WINDOW_OPTIONS,
  TICK,
  verdictStyle,
  WINDOW_PRESETS,
  fmtFte,
  fmtInr,
  fmtMinutes,
  type CapacityVerdict,
  type StationConstraint,
} from "./laborCategories";
import { useLaborQuery, useLaborScope } from "./useLaborApi";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, Segmented, SegmentButton, SkeletonRows } from "@/components/common/dashboardUi";
import { CategoryTick } from "@/components/common/chartAxis";
import { nonNegative } from "@/utils/numberInput";

// The manager-facing output: required vs. rostered staff, who stands where,
// when the peak actually lands, what the binding constraint is, and what to do
// about it. Every figure is rendered as the API returned it — the plan's
// arithmetic lives in the backend's labor.formulas.ts.

interface StationRow {
  stationId: number;
  code: string;
  name: string;
  workloadMinutes: number;
  itemUnits: number;
  utilizationFactorUsed: number;
  productiveMinutesPerStaff: number;
  rawRequiredFte: number;
  requiredFte: number;
  recommendedHeadcount: number;
  coveredFte: number;
  shortfallFte: number;
  headcount: number;
  constraint: StationConstraint;
  capacityPerHour: number | null;
  equipmentUtilizationPercent: number | null;
  unservableItemsPerHour: number;
  isEquipmentBound: boolean;
  anyoneSkilled: boolean;
  topContributors: { menuItemId: number; itemName: string; quantity: number; minutes: number }[];
}

interface StaffingPlan {
  window: { fromHour: number; toHour: number; label: string; windowMinutes: number };
  source: {
    basis: string;
    trailingDays: number;
    daysWithData: number;
    ordersObserved: number;
    confidence: string;
    confidenceReasons: string[];
  };
  demand: {
    expectedOrders: number;
    expectedItems: number;
    itemsMissingStandards: { menuItemId: number; itemName: string; quantity: number }[];
    coveragePercent: number;
  };
  peak: {
    windows: { windowMinutes: number; label: string; startOffsetMinutes: number; workloadMinutes: number; workloadMinutesPerHour: number }[];
    drivingWindowMinutes: number;
    drivingWindowLabel: string;
  };
  stations: StationRow[];
  crew: {
    basis: "SCHEDULED" | "ASSUMED";
    scheduledCount: number;
    assignments: {
      userId: number;
      name: string;
      stations: { stationId: number; code: string; name: string; fractionOfWindow: number; percentOfWindow: number }[];
      idleFraction: number;
    }[];
    totalShortfallFte: number;
    totalSurplusFte: number;
    unskilledShortfallFte: number;
    recommendedHeadcount: number;
    shortByHeadcount: number;
    estimatedWindowLaborCost: number | null;
  };
  verdict: { verdict: CapacityVerdict; headline: string; bindingStationCode: string | null; actions: string[] };
  buckets: { offsetMinutes: number; label: string; orders: number; workloadMinutes: number; perStation: Record<number, number> }[];
  setupWarnings: string[];
  hasModelledWorkload: boolean;
}

/** Numeric table columns: the header has to be right-aligned with its cells or
 *  the column reads as ragged even though the digits line up. */
const NUMERIC_COLUMNS = new Set([
  "Workload",
  "Items",
  "Productive min/staff",
  "Required",
  "Covered",
  "Short",
  "Equipment",
]);

export default function StaffingPlanTab() {
  const { restaurantId, branchId } = useLaborScope();

  const [fromHour, setFromHour] = useState(18);
  const [toHour, setToHour] = useState(21);
  const [basis, setBasis] = useState("FORECAST");
  const [planWindowMinutes, setPlanWindowMinutes] = useState(60);
  const [days, setDays] = useState(30);
  const [assumedHeadcount, setAssumedHeadcount] = useState<string>("");

  const path = useMemo(() => {
    if (!restaurantId || !branchId) return null;
    const params = new URLSearchParams({
      fromHour: String(fromHour),
      toHour: String(toHour),
      basis,
      planWindowMinutes: String(planWindowMinutes),
      days: String(days),
    });
    if (assumedHeadcount) params.set("assumedHeadcount", assumedHeadcount);
    return `/${restaurantId}/${branchId}/staffing-plan?${params.toString()}`;
  }, [restaurantId, branchId, fromHour, toHour, basis, planWindowMinutes, days, assumedHeadcount]);

  const { data: plan, loading, error } = useLaborQuery<StaffingPlan>(path);

  const confidence = confidenceStyle(plan?.source.confidence);
  const verdict = plan ? verdictStyle(plan.verdict.verdict) : null;

  // Required vs. covered FTE per station, the chart that makes a shortfall
  // legible at a glance.
  const stationChartData = (plan?.stations || [])
    .filter((s) => s.requiredFte > 0 || s.coveredFte > 0)
    .map((s) => ({
      name: s.name,
      required: s.requiredFte,
      covered: s.coveredFte,
      constraint: s.constraint,
    }));

  const bucketChartData = (plan?.buckets || []).map((b) => ({
    label: b.label,
    workload: b.workloadMinutes,
    orders: b.orders,
  }));

  return (
    <div className="space-y-2">
      {/* CONTROLS */}
      <div className="flex flex-col gap-2 border border-gray-200 bg-white px-3 py-2 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented>
            {WINDOW_PRESETS.map((p) => (
              <SegmentButton
                key={p.key}
                active={p.fromHour === fromHour && p.toHour === toHour}
                onClick={() => {
                  setFromHour(p.fromHour);
                  setToHour(p.toHour);
                }}
              >
                {p.label}
              </SegmentButton>
            ))}
          </Segmented>

          <select
            value={fromHour}
            onChange={(e) => {
              const next = Number(e.target.value);
              setFromHour(next);
              if (next > toHour) setToHour(next);
            }}
            className={DENSE_CONTROL}
            aria-label="Window start hour"
          >
            {HOUR_OPTIONS.map((h) => (
              <option key={h.key} value={h.key}>
                From {h.label}
              </option>
            ))}
          </select>
          <select
            value={toHour}
            onChange={(e) => setToHour(Math.max(fromHour, Number(e.target.value)))}
            className={DENSE_CONTROL}
            aria-label="Window end hour"
          >
            {HOUR_OPTIONS.filter((h) => h.key >= fromHour).map((h) => (
              <option key={h.key} value={h.key}>
                To {h.label}
              </option>
            ))}
          </select>
          <select
            value={basis}
            onChange={(e) => setBasis(e.target.value)}
            className={DENSE_CONTROL}
            aria-label="Demand basis"
          >
            {BASIS_OPTIONS.map((b) => (
              <option key={b.key} value={b.key}>
                {b.label}
              </option>
            ))}
          </select>
          <select
            value={planWindowMinutes}
            onChange={(e) => setPlanWindowMinutes(Number(e.target.value))}
            className={DENSE_CONTROL}
            aria-label="Planning window"
          >
            {PLAN_WINDOW_OPTIONS.map((o) => (
              <option key={o.key} value={o.key}>
                Plan for {o.label}
              </option>
            ))}
          </select>
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className={DENSE_CONTROL}
            aria-label="History window"
          >
            {[14, 30, 60, 90].map((d) => (
              <option key={d} value={d}>
                Last {d} days
              </option>
            ))}
          </select>
          <input
            type="number" {...nonNegative}
            min={1}
            value={assumedHeadcount}
            onChange={(e) => setAssumedHeadcount(e.target.value)}
            placeholder="What if N staff?"
            className={`w-32 tabular-nums placeholder:font-normal placeholder:text-gray-400 ${DENSE_CONTROL}`}
            aria-label="Hypothetical headcount"
          />
        </div>

        {plan && (
          <div className="flex shrink-0 items-center gap-1.5">
            <span className={`h-2 w-2 shrink-0 ${confidence.dot}`} aria-hidden="true" />
            <span className={`text-[11px] font-bold capitalize ${confidence.text}`}>
              {plan.source.confidence} confidence
            </span>
            <span className="text-[10px] tabular-nums text-gray-400">
              · {plan.source.daysWithData} day(s), {plan.source.ordersObserved} orders
            </span>
          </div>
        )}
      </div>

      {loading && (
        <Panel title="Building staffing plan…">
          <SkeletonRows count={4} />
        </Panel>
      )}

      {error && (
        <Alert variant="danger" title="Could not build the staffing plan">
          {error}
        </Alert>
      )}

      {!loading && !error && plan && (
        <>
          {plan.setupWarnings.length > 0 && (
            <Alert variant="warning" title="This plan is incomplete">
              <ul className="mt-1 list-inside list-disc space-y-0.5">
                {plan.setupWarnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </Alert>
          )}

          {/* THE ANSWER — verdict first, before any table. The verdict used to
              sit in a tinted card of its own; the tint is now a single dot, so
              the recommendation reads as the top row of the page rather than as
              a coloured banner competing with the alerts above it. */}
          {verdict && (
            <Panel
              title={`Recommendation · ${plan.window.label}`}
              icon={LightBulbIcon}
              trailing={
                <span className="shrink-0 text-right text-[10px] text-gray-500">
                  Peak lands{" "}
                  <span className="font-bold tabular-nums text-gray-900">
                    {plan.peak.drivingWindowLabel}
                  </span>{" "}
                  · busiest <span className="tabular-nums">{plan.peak.drivingWindowMinutes}</span> min
                </span>
              }
            >
              <div className="flex items-start gap-2 px-3 py-2">
                <span className={`mt-[5px] h-2 w-2 shrink-0 ${verdict.dot}`} aria-hidden="true" />
                <div className="min-w-0">
                  <p className={`text-[13px] font-bold leading-tight ${verdict.text}`}>
                    {verdict.label}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-gray-600">{plan.verdict.headline}</p>
                </div>
              </div>

              {plan.verdict.actions.length > 0 && (
                <ul className="divide-y divide-gray-100 border-t border-gray-100">
                  {plan.verdict.actions.map((a, i) => (
                    <li key={i} className="flex gap-2 px-3 py-1.5 text-[11px] text-gray-700">
                      <span className="mt-[5px] h-1 w-1 shrink-0 bg-gray-400" aria-hidden="true" />
                      <span>{a}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}

          {/* KPIs — every staffing figure renders as "—" rather than 0 when
              there is no station workload to derive it from. A green "short by
              0" on an unconfigured branch reads as an all-clear, which is the
              opposite of the truth. Expected Orders is the exception: it comes
              straight from order history and is real either way. */}
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-5">
            <MetricCard
              label="Expected Orders"
              value={plan.demand.expectedOrders}
              sub={`${plan.demand.expectedItems} items in ${plan.window.label}`}
              icon={ClockIcon}
              status="info"
            />
            <MetricCard
              label="Staff Required"
              value={plan.hasModelledWorkload ? plan.crew.recommendedHeadcount : "—"}
              sub={
                plan.hasModelledWorkload
                  ? `${fmtFte(plan.stations.reduce((s, r) => s + r.requiredFte, 0))} FTE at peak`
                  : "needs stations + labor standards"
              }
              icon={UsersIcon}
              status={plan.hasModelledWorkload ? "secondary" : "neutral"}
            />
            <MetricCard
              label={plan.crew.basis === "SCHEDULED" ? "Currently Scheduled" : "Assumed Roster"}
              value={plan.crew.scheduledCount}
              sub={
                plan.crew.basis === "SCHEDULED"
                  ? "clocked in today with a station skill"
                  : "staff able to work a station"
              }
              icon={UserGroupIcon}
              status="neutral"
            />
            <MetricCard
              label="Short By"
              value={
                !plan.hasModelledWorkload
                  ? "—"
                  : plan.crew.shortByHeadcount > 0
                    ? plan.crew.shortByHeadcount
                    : "0"
              }
              sub={
                !plan.hasModelledWorkload
                  ? "not computable yet"
                  : plan.crew.shortByHeadcount > 0
                    ? `${fmtFte(plan.crew.totalShortfallFte)} FTE uncovered`
                    : `${fmtFte(plan.crew.totalSurplusFte)} FTE spare`
              }
              status={
                !plan.hasModelledWorkload ? "neutral" : plan.crew.shortByHeadcount > 0 ? "danger" : "success"
              }
            />
            <MetricCard
              label="Labor Cost (peak window)"
              value={plan.hasModelledWorkload ? fmtInr(plan.crew.estimatedWindowLaborCost) : "—"}
              sub={
                !plan.hasModelledWorkload
                  ? "needs a staffing plan first"
                  : plan.crew.estimatedWindowLaborCost == null
                    ? "no salaries on record for the roster"
                    : `${plan.peak.drivingWindowMinutes} min as allocated`
              }
              icon={CurrencyRupeeIcon}
              status={plan.hasModelledWorkload ? "warning" : "neutral"}
            />
          </div>

          {/* The station chart and the "why this confidence" list share a row —
              on their own each left two thirds of a band of page empty. */}
          <div className="grid grid-cols-1 gap-2 xl:grid-cols-3">
            <Panel
              title="Required vs. Covered Staff by Station"
              icon={ChartBarIcon}
              className="xl:col-span-2"
              trailing={
                <span className="shrink-0 text-[10px] text-gray-500">
                  FTE over the busiest{" "}
                  <span className="tabular-nums">{plan.peak.drivingWindowMinutes}</span> min · required is
                  already capped at what the equipment can produce
                </span>
              }
            >
              {stationChartData.length > 0 ? (
                <div className="p-2">
                  {/* Horizontal bars: station names are owner-typed ("Tandoor /
                      Grill — Line 2") and were clipped as angled X-axis labels.
                      The height has to follow the station count, so a
                      four-station kitchen doesn't get a chart of whitespace. */}
                  <ResponsiveContainer width="100%" height={Math.max(180, stationChartData.length * 30)}>
                    <BarChart data={stationChartData} layout="vertical" margin={{ left: 8, right: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                      <XAxis type="number" tick={TICK} axisLine={false} tickLine={false} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={110}
                        tick={<CategoryTick />}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip formatter={(v: any) => `${v} FTE`} />
                      <Legend wrapperStyle={{ fontSize: 10 }} />
                      <Bar dataKey="required" name="Required">
                        {stationChartData.map((entry, i) => (
                          <Cell key={`req-${i}`} fill={constraintStyle(entry.constraint).bar} />
                        ))}
                      </Bar>
                      <Bar dataKey="covered" name="Covered by roster" fill="#94a3b8" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState title="No station workload in this window — add labor standards to your menu items." />
              )}
            </Panel>

            <Panel title="How this plan was derived" icon={QueueListIcon}>
              {plan.source.confidenceReasons.length > 0 ? (
                <ul className="divide-y divide-gray-100">
                  {plan.source.confidenceReasons.map((r, i) => (
                    <li key={i} className="px-3 py-1.5 text-[11px] leading-snug text-gray-600">
                      {r}
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title="No derivation notes for this window." />
              )}
            </Panel>
          </div>

          {/* Station detail table */}
          <Panel
            title="Station Breakdown"
            icon={Squares2X2Icon}
            trailing={
              <span className="shrink-0 text-[10px] text-gray-500">
                Peak <span className="tabular-nums">{plan.peak.drivingWindowMinutes}</span>-minute workload ·
                productive minutes already exclude non-producing time
              </span>
            }
          >
            <div className="overflow-x-auto">
              <MobileTableCards badgeIndex={8}>
              <table className="min-w-full text-[11px]">
                <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  <tr className="border-b border-gray-200">
                    {[
                      "Station",
                      "Workload",
                      "Items",
                      "Productive min/staff",
                      "Required",
                      "Covered",
                      "Short",
                      "Equipment",
                      "Status",
                    ].map((h) => (
                      <th
                        key={h}
                        className={`whitespace-nowrap px-3 py-1.5 ${
                          NUMERIC_COLUMNS.has(h) ? "text-right" : "text-left"
                        }`}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {plan.stations.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-3 py-3 text-[11px] text-gray-400">
                        No stations defined for this branch yet.
                      </td>
                    </tr>
                  ) : (
                    plan.stations.map((s) => {
                      const style = constraintStyle(s.constraint);
                      return (
                        <tr key={s.stationId} className="border-b border-gray-100 last:border-0 hover:bg-gray-50/70">
                          <td className="px-3 py-1.5">
                            <p className="font-semibold text-gray-900">{s.name}</p>
                            {s.topContributors.length > 0 && (
                              <p className="max-w-[220px] truncate text-[10px] text-gray-400">
                                {s.topContributors
                                  .slice(0, 3)
                                  .map((c) => `${c.itemName} ${Math.round(c.minutes)}m`)
                                  .join(" · ")}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-gray-700">
                            {fmtMinutes(s.workloadMinutes)}
                          </td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-gray-500">
                            {Math.round(s.itemUnits)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums text-gray-500">
                            {fmtMinutes(s.productiveMinutesPerStaff)}
                            <span className="ml-1 text-[10px] text-gray-400">
                              ({Math.round(s.utilizationFactorUsed * 100)}%)
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-1.5 text-right">
                            <span className="font-bold tabular-nums text-gray-900">{fmtFte(s.requiredFte)}</span>
                            {s.requiredFte < s.rawRequiredFte - 0.01 && (
                              <span
                                className="ml-1 text-[10px] text-red-600"
                                title={`Uncapped requirement is ${fmtFte(s.rawRequiredFte)} FTE — capped because the station cannot produce that much`}
                              >
                                (capped)
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-gray-700">
                            {fmtFte(s.coveredFte)}
                          </td>
                          <td className="px-3 py-1.5 text-right">
                            <span
                              className={`tabular-nums ${
                                s.shortfallFte > 0.25 ? "font-bold text-red-600" : "text-gray-400"
                              }`}
                            >
                              {s.shortfallFte > 0 ? fmtFte(s.shortfallFte) : "—"}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-1.5 text-right text-gray-500">
                            {s.capacityPerHour == null ? (
                              <span className="text-[10px] text-gray-400">not set</span>
                            ) : (
                              <>
                                <span
                                  className={`tabular-nums ${
                                    s.isEquipmentBound ? "font-bold text-red-600" : "text-gray-700"
                                  }`}
                                >
                                  {/* Guarded separately from capacityPerHour:
                                      the two are independently nullable, so a
                                      station with a capacity but no utilization
                                      rendered a bare "%" with no number. */}
                                  {s.equipmentUtilizationPercent == null
                                    ? "—"
                                    : `${s.equipmentUtilizationPercent}%`}
                                </span>
                                <span className="ml-1 text-[10px] tabular-nums text-gray-400">
                                  of {s.capacityPerHour}/hr
                                </span>
                                {s.unservableItemsPerHour > 0 && (
                                  <p className="text-[10px] tabular-nums text-red-600">
                                    -{s.unservableItemsPerHour}/hr unservable
                                  </p>
                                )}
                              </>
                            )}
                          </td>
                          {/* Dot + coloured label, not a filled pill: nine of
                              these stacked read as a tinted column otherwise. */}
                          <td className="px-3 py-1.5">
                            <span
                              className="flex items-center gap-1.5 whitespace-nowrap"
                              title={style.help}
                            >
                              <span className={`h-2 w-2 shrink-0 ${style.dot}`} aria-hidden="true" />
                              <span className={`text-[10px] font-semibold ${style.text}`}>{style.label}</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
              </MobileTableCards>
            </div>
          </Panel>

          {/* Allocation */}
          <Panel
            title="Who Stands Where"
            icon={UserGroupIcon}
            trailing={
              <span className="shrink-0 text-right text-[10px] text-gray-500">
                {plan.crew.basis === "SCHEDULED"
                  ? "Clocked in today, assigned by skill — a split means one person covers two stations"
                  : "Nobody clocked in: a hypothetical roster of everyone able to work a station"}
              </span>
            }
          >
            {plan.crew.assignments.length === 0 ? (
              <EmptyState title="No staff have station skills recorded — fill in the Skill Matrix tab so the plan can allocate people." />
            ) : (
              <div className="divide-y divide-gray-100">
                {plan.crew.assignments.map((a) => (
                  <div key={a.userId} className="flex flex-col gap-1.5 px-3 py-1.5 sm:flex-row sm:items-center sm:gap-2">
                    <p className="w-36 shrink-0 truncate text-[11px] font-semibold text-gray-900">{a.name}</p>
                    <div className="flex min-w-0 flex-1 items-center">
                      {a.stations.length === 0 ? (
                        <span className="text-[11px] text-gray-400">Unassigned — no station needs their skills</span>
                      ) : (
                        <div className="flex h-4 min-w-0 flex-1 overflow-hidden bg-gray-100">
                          {a.stations.map((s) => (
                            <div
                              key={s.stationId}
                              // A hairline between segments: two consecutive
                              // stations are the same red, so without it one
                              // person on two stations looks like one block.
                              className="flex items-center justify-center border-r border-white bg-[#b10000] text-[9px] font-bold text-white last:border-r-0"
                              style={{ width: `${s.percentOfWindow}%` }}
                              title={`${s.name} — ${s.percentOfWindow}% of the window`}
                            >
                              {s.percentOfWindow >= 18 ? s.name : ""}
                            </div>
                          ))}
                          {a.idleFraction > 0.01 && (
                            <div
                              className="flex items-center justify-center text-[9px] font-semibold text-gray-500"
                              style={{ width: `${Math.round(a.idleFraction * 100)}%` }}
                              title={`${Math.round(a.idleFraction * 100)}% of the window free`}
                            >
                              {a.idleFraction >= 0.18 ? "free" : ""}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    <p className="w-20 shrink-0 text-right text-[10px] tabular-nums text-gray-500">
                      {a.idleFraction > 0.01 ? `${Math.round(a.idleFraction * 100)}% free` : "fully used"}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          {/* Arrival shape + rolling windows */}
          <div className="grid grid-cols-1 gap-2 xl:grid-cols-3">
            <Panel
              title="Workload Through the Window"
              icon={ChartBarIcon}
              className="xl:col-span-2"
              trailing={
                <span className="shrink-0 text-right text-[10px] text-gray-500">
                  15-minute slices — an hourly average hides a rush like this
                </span>
              }
            >
              {bucketChartData.length > 0 ? (
                <div className="p-2">
                  <ResponsiveContainer width="100%" height={200}>
                    <ComposedChart data={bucketChartData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="label" tick={TICK} axisLine={false} tickLine={false} interval={3} />
                      <YAxis yAxisId="left" tick={TICK} axisLine={false} tickLine={false} unit="m" />
                      <YAxis yAxisId="right" orientation="right" tick={TICK} axisLine={false} tickLine={false} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 10 }} />
                      <Bar yAxisId="left" dataKey="workload" name="Labor minutes" fill="#b10000" />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="orders"
                        name="Orders"
                        stroke="#3b82f6"
                        strokeWidth={2}
                        dot={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState title="No order history in this window." />
              )}
            </Panel>

            <Panel
              title="Peak by Window Length"
              icon={ClockIcon}
              trailing={
                <span className="shrink-0 text-right text-[10px] text-gray-500">
                  a much higher short-window rate means bursty arrivals
                </span>
              }
            >
              {plan.peak.windows.length === 0 ? (
                <EmptyState title="Not enough data for a rolling-window peak." />
              ) : (
                <div className="divide-y divide-gray-100">
                  {plan.peak.windows.map((w) => {
                    const isDriving = w.windowMinutes === plan.peak.drivingWindowMinutes;
                    return (
                      // The planned row was a red-tinted row fill; a dot and a
                      // red "PLANNED" carry the same signal without turning the
                      // list into two colours of block.
                      <div key={w.windowMinutes} className="flex items-center justify-between gap-2 px-3 py-1.5">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span
                            className={`h-2 w-2 shrink-0 ${isDriving ? "bg-[#b10000]" : "bg-gray-200"}`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-gray-900">
                              <span className="tabular-nums">{w.windowMinutes}</span> min
                              {isDriving && (
                                <span className="ml-1.5 text-[9px] font-bold text-[#b10000]">PLANNED</span>
                              )}
                            </p>
                            <p className="truncate text-[10px] text-gray-400">{w.label}</p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-[12px] font-bold tabular-nums text-gray-900">
                            {Math.round(w.workloadMinutesPerHour)}
                          </p>
                          <p className="text-[9px] text-gray-400">labor min/hr</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Panel>
          </div>

          {/* Coverage gap.

              Ceiling, not round: at 99.6% coverage the title read "0% of demand
              has no labor standard" while listing the items it had just found.
              A gap small enough to round away is still a gap, and this alert
              only renders because one exists. */}
          {plan.demand.itemsMissingStandards.length > 0 && (
            <Alert
              variant="warning"
              title={`${Math.max(1, Math.ceil(100 - plan.demand.coveragePercent))}% of demand has no labor standard`}
            >
              These items sold in this window but have no per-station minutes, so their workload is missing
              from every number above:{" "}
              {plan.demand.itemsMissingStandards
                .map((i) => `${i.itemName} (${Math.round(i.quantity)}/day)`)
                .join(", ")}
              . Add them on the Labor Standards tab.
            </Alert>
          )}
        </>
      )}
    </div>
  );
}
