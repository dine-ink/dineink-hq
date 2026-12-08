import { useEffect, useState } from "react";
import { useTabParam } from "@/hooks/useTabParam";
import { Pagination, usePagination } from "@/design";
import dayjs from "dayjs";
import { useAppSelector } from "@/store";
import {
  useGetAttendanceForDateQuery,
  useGetAttendanceForRangeQuery,
  useGetStaffProductivityQuery,
  useSaveManualAttendanceMutation,
} from "@/store/api/attendanceApi";
import { useGetStaffQuery } from "@/store/api/dashboardApi";
import {
  BarChart,
  Bar,
  ResponsiveContainer,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LineChart,
  Line,
  ReferenceLine,
} from "recharts";
import {
  ArrowTrendingUpIcon,
  BanknotesIcon,
  CalendarDaysIcon,
  ChartBarIcon,
  ClipboardDocumentListIcon,
  ClockIcon,
  PencilSquareIcon,
  UserGroupIcon,
  UsersIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import LeaveManagementTab from "./LeaveManagementTab";
import PayrollProcessingTab from "./PayrollProcessingTab";
import MobileTableCards from "@/components/common/MobileTableCards";
import TabStrip from "@/components/common/TabStrip";
import { Panel, Skeleton, SkeletonRows } from "@/components/common/dashboardUi";
import { notify } from "@/utils/notify";
import { clampToToday, todayISO } from "@/utils/dates";
import { nonNegative } from "@/utils/numberInput";

// Effective hours for payroll/display purposes: an owner-entered override
// takes precedence over whatever the POS clock-in/out computed.
const effectiveHours = (att: any) =>
  att?.manualTotalHours != null
    ? Number(att.manualTotalHours)
    : Number(att?.totalHours || 0);

/**
 * Department colours, in the dot-plus-coloured-label convention the rest of the
 * app uses (see SEGMENT_STYLES in utils/customerSegments.ts). A filled chip on
 * every row turns a thirty-row register into thirty tinted blocks; a small
 * square beside a coloured word leaves it reading as one table.
 *
 * Changed in shape rather than grown a second field, unlike SEGMENT_STYLES:
 * nothing outside this module imports this map, so there is no other screen
 * whose appearance a reshape could quietly alter.
 */
const DEPT_COLOR: Record<string, { dot: string; text: string }> = {
  KITCHEN: { dot: "bg-orange-500", text: "text-orange-700" },
  SERVICE: { dot: "bg-blue-500", text: "text-blue-700" },
  DELIVERY: { dot: "bg-green-500", text: "text-green-700" },
  CLEANING: { dot: "bg-purple-500", text: "text-purple-700" },
  ADMIN: { dot: "bg-red-500", text: "text-red-700" },
  SECURITY: { dot: "bg-yellow-500", text: "text-yellow-700" },
  PURCHASE: { dot: "bg-pink-500", text: "text-pink-700" },
  MAINTENANCE: { dot: "bg-teal-500", text: "text-teal-700" },
};

const DEPT_FALLBACK = { dot: "bg-gray-400", text: "text-gray-600" };

/** Department as a dot plus its label — the register's Dept cell and the
 *  payroll breakdown draw the same thing, so they share one component. */
function DeptTag({ dept }: { dept?: string | null }) {
  const style = DEPT_COLOR[dept || ""] || DEPT_FALLBACK;
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-2 w-2 shrink-0 ${style.dot}`} aria-hidden="true" />
      <span className={`text-[11px] font-semibold ${style.text}`}>
        {dept || "—"}
      </span>
    </span>
  );
}

const fmt = (t: string) => (t ? dayjs(t).format("h:mm A") : "—");
const fmtHrs = (h: number) =>
  h > 0 ? `${Math.floor(h)}h ${Math.round((h % 1) * 60)}m` : "—";

// Late-arrival cutoff is the branch's own opening time + a 15-minute grace
// period — falls back to 9:00 AM if the branch hasn't set an opening time,
// so shops that open in the afternoon/evening/overnight aren't marked late
// against a morning assumption that doesn't apply to them.
const DEFAULT_OPENING_TIME = "09:00";
const LATE_GRACE_MINUTES = 15;

const lateCutoffMinutes = (openingTime?: string | null) => {
  const [h, m] = (openingTime || DEFAULT_OPENING_TIME).split(":").map(Number);
  return (h || 0) * 60 + (m || 0) + LATE_GRACE_MINUTES;
};

const isLateArrival = (loginTime: string, openingTime?: string | null) => {
  const d = dayjs(loginTime);
  return d.hour() * 60 + d.minute() > lateCutoffMinutes(openingTime);
};

const lateCutoffLabel = (openingTime?: string | null) => {
  const mins = lateCutoffMinutes(openingTime);
  return dayjs()
    .hour(Math.floor(mins / 60))
    .minute(mins % 60)
    .format("h:mm A");
};

// Standard hours-per-day assumption used to convert a monthly salary into an
// hourly rate, split by shift type since a morning/evening shift and a full
// day shift don't cover the same number of hours. Owner-configurable per
// branch in Settings → Branches → Payroll Policy; falls back to defaults.
const getStandardShiftHours = (shift: string | undefined, branch: any) => {
  const s = (shift || "").toUpperCase();
  if (s === "MORNING") return Number(branch?.morningShiftHours) || 6;
  if (s === "EVENING") return Number(branch?.eveningShiftHours) || 6;
  return Number(branch?.fullDayShiftHours) || 10;
};

const hourlyRate = (staff: any, branch: any) => {
  const standardHours = getStandardShiftHours(staff?.shift, branch);
  return standardHours > 0
    ? Number(staff?.salary || 0) / (30 * standardHours)
    : 0;
};

// Overtime hours (owner-entered on top of the regular shift) are paid at the
// branch's configurable overtime multiplier over the derived hourly rate.
const overtimePay = (staff: any, att: any, branch: any) =>
  Number(att?.overtimeHours || 0) *
  hourlyRate(staff, branch) *
  (Number(branch?.overtimeRateMultiplier) || 1.5);

const dailyPay = (staff: any, att: any, branch: any) =>
  Math.round(Number(staff?.salary || 0) / 30 + overtimePay(staff, att, branch));

const ATTENDANCE_TABS = ["register", "leave", "payroll"] as const;

const PAGE_TABS = [
  { id: "register", label: "Attendance Register", icon: CalendarDaysIcon },
  { id: "leave", label: "Leave Management", icon: ClipboardDocumentListIcon },
  { id: "payroll", label: "Payroll Processing", icon: UserGroupIcon },
] as const;

/** Column labels for the register; `right` marks the quantities. */
const REGISTER_COLUMNS = [
  { label: "Staff", right: false },
  { label: "Dept", right: false },
  { label: "Role", right: false },
  { label: "Clock In", right: false },
  { label: "Clock Out", right: false },
  { label: "Hours", right: true },
  { label: "Salary/Day", right: true },
  { label: "Status", right: false },
  { label: "", right: false },
];

const PRODUCTIVITY_COLUMNS = [
  { label: "Staff", right: false },
  { label: "Dept", right: false },
  { label: "Shift", right: false },
  { label: "Days Present", right: true },
  { label: "Hours Worked", right: true },
  { label: "Attendance %", right: true },
  { label: "Monthly Salary", right: true },
  { label: "Cost/Hour", right: true },
];

export default function Attendance() {
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);
  const [pageTab, setPageTab] = useTabParam<"register" | "leave" | "payroll">(
    ATTENDANCE_TABS,
    "register",
  );
  const [date, setDate] = useState(dayjs().format("YYYY-MM-DD"));
  const [viewMode, setViewMode] = useState<"daily" | "monthly">("daily");
  const [activeSection, setActiveSection] = useState<
    "attendance" | "productivity"
  >("attendance");
  const [hoursModal, setHoursModal] = useState<{
    open: boolean;
    staff: any;
    att: any;
  }>({ open: false, staff: null, att: null });
  const [hoursInput, setHoursInput] = useState("");
  const [overtimeInput, setOvertimeInput] = useState("");
  const [savingHours, setSavingHours] = useState(false);

  const openHoursModal = (staff: any, att: any) => {
    setHoursModal({ open: true, staff, att });
    setHoursInput(att ? String(effectiveHours(att)) : "");
    setOvertimeInput(att?.overtimeHours ? String(att.overtimeHours) : "");
  };

  const saveHours = async () => {
    if (!hoursModal.staff || !selectedBranch?.id) return;
    setSavingHours(true);
    try {
      // Invalidating Attendance refreshes the day and the month grid; the
      // Payroll tag takes the run with it, since hours worked feed what is
      // owed. Both were separate refetches, and the payroll one was missing.
      await saveManualAttendance({
        userId: hoursModal.staff.id,
        restaurantId: user?.restaurantId,
        branchId: selectedBranch.id,
        date,
        manualTotalHours: hoursInput === "" ? null : Number(hoursInput),
        overtimeHours: overtimeInput === "" ? 0 : Number(overtimeInput),
      }).unwrap();
      setHoursModal({ open: false, staff: null, att: null });
    } catch {
      notify("Failed to save hours");
    } finally {
      setSavingHours(false);
    }
  };

  // Fetch productivity data when tab switches
  /**
   * The month range the productivity and month-grid queries share. Both were
   * recomputing it inside their own effects.
   */
  const monthRange = {
    from: dayjs(date).startOf("month").format("YYYY-MM-DD"),
    to: dayjs(date).endOf("month").format("YYYY-MM-DD"),
  };

  const {
    data: attendance = [],
    isFetching: fetchingDay,
    isLoading: loadingDay,
    isSuccess: daySettled,
  } = useGetAttendanceForDateQuery(
    { branchId: selectedBranch?.id as number, date },
    { skip: !selectedBranch?.id },
  );

  const {
    data: monthlyAttendance = [],
    isFetching: fetchingMonth,
    isLoading: loadingMonth,
    isSuccess: monthSettled,
  } = useGetAttendanceForRangeQuery(
    { branchId: selectedBranch?.id as number, ...monthRange },
    { skip: !selectedBranch?.id },
  );

  const { data: allStaff = [] } = useGetStaffQuery(
    {
      restaurantId: user?.restaurantId as number,
      branchId: selectedBranch?.id as number,
    },
    { skip: !user?.restaurantId || !selectedBranch?.id },
  );

  /**
   * Only the *first* load is allowed to replace the page with a spinner.
   *
   * This was `loadingDay || loadingMonth` off `isFetching`, with an early
   * `return` on it. `isFetching` is true for every refetch — picking a new
   * date, the Attendance tag invalidating after hours are saved, a window
   * refocus — so each of those threw away the register, the figures and the
   * date picker itself and rebuilt them a moment later, which on a slow link
   * reads as the page having crashed. `isLoading` is narrower (fetching with
   * nothing cached to show), and `settledOnce` holds even that down once a day
   * has arrived, because from then on there is always a previous day's panel
   * worth leaving on screen while the next one loads.
   */
  const [settledOnce, setSettledOnce] = useState(false);
  useEffect(() => {
    if (daySettled && monthSettled) setSettledOnce(true);
  }, [daySettled, monthSettled]);
  const firstLoad = !settledOnce && (loadingDay || loadingMonth);
  const refreshing = fetchingDay || fetchingMonth;

  // Only fetched while its section is open, as before — the guard that was an
  // early return in the effect is the skip here.
  const { data: productivity = null, isFetching: prodLoading } =
    useGetStaffProductivityQuery(
      {
        restaurantId: user?.restaurantId as number,
        branchId: selectedBranch?.id as number,
        ...monthRange,
      },
      { skip: activeSection !== "productivity" || !selectedBranch?.id },
    );

  const [saveManualAttendance] = useSaveManualAttendanceMutation();

  /**
   * One definition of "present", shared by the tiles, the register chips, the
   * payroll estimate and the department breakdown: the branch holds an
   * attendance record for this person on this date.
   *
   * There were three. The tiles counted only records with a `loginTime`, the
   * absent count excluded anyone with a record at all, and the payroll sum
   * followed the second — so somebody with owner-entered hours and no clock-in
   * was counted as neither present nor absent and paid a full day regardless.
   * That is not a corner case: the Edit Hours modal writes exactly that record
   * (`manualTotalHours` with no `loginTime`) every time an owner keys in hours
   * for someone who never touched the POS. A person with hours on file is
   * plainly not absent, so having a record is what counts, and the Present
   * tile no longer claims to be counting clock-ins.
   *
   * Both counts are taken over `allStaff` rather than over `attendance`, so
   * Present + Absent is exactly the headcount by construction — a stray record
   * belonging to somebody who has since left the branch cannot pull them apart.
   */
  const presentIds = new Set(attendance.map((a: any) => a.userId));
  const presentCount = allStaff.filter((s: any) => presentIds.has(s.id)).length;
  const absentCount = allStaff.length - presentCount;

  // What the "Present" tile used to show. Kept as the tile's sub-line rather
  // than deleted: the split between who clocked in and whose hours were keyed
  // in afterwards is worth seeing — it just isn't a rival definition of who
  // turned up.
  const clockedInCount = allStaff.filter((s: any) =>
    attendance.some((a: any) => a.userId === s.id && a.loginTime),
  ).length;

  const lateCount = attendance.filter((a: any) => {
    if (!a.loginTime) return false;
    return isLateArrival(a.loginTime, selectedBranch?.openingTime);
  }).length;
  const totalHours = attendance.reduce(
    (s: number, a: any) => s + effectiveHours(a) + Number(a.overtimeHours || 0),
    0,
  );
  const totalMonthlySalary = allStaff.reduce(
    (s: number, st: any) => s + Number(st.salary || 0),
    0,
  );
  const dailyPayroll = allStaff
    .filter((s: any) => presentIds.has(s.id))
    .reduce((sum: number, s: any) => {
      const att = attendance.find((a: any) => a.userId === s.id);
      return sum + dailyPay(s, att, selectedBranch);
    }, 0);
  const totalOvertimeCost = allStaff.reduce((sum: number, s: any) => {
    const att = attendance.find((a: any) => a.userId === s.id);
    return sum + overtimePay(s, att, selectedBranch);
  }, 0);

  const deptMap = allStaff.reduce((acc: any, s: any) => {
    const d = s.department || "OTHER";
    if (!acc[d]) acc[d] = { dept: d, total: 0, present: 0 };
    acc[d].total++;
    if (presentIds.has(s.id)) acc[d].present++;
    return acc;
  }, {});
  const deptData = Object.values(deptMap);

  const monthlyTrend = (() => {
    // Counts distinct people per day, on the same "has a record" definition
    // the rest of the screen uses — this counted `loginTime`s, so a day the
    // owner keyed in by hand plotted as an empty branch. A Set rather than a
    // counter because two records for one person on one day would otherwise
    // put the line above the full-team reference.
    const byDate: Record<string, { day: string; ids: Set<number> }> = {};
    monthlyAttendance.forEach((a: any) => {
      const d = dayjs(a.date || a.createdAt).format("DD");
      if (!byDate[d]) byDate[d] = { day: d, ids: new Set() };
      byDate[d].ids.add(a.userId);
    });
    return Object.values(byDate)
      .map((e) => ({ day: e.day, present: e.ids.size }))
      .sort((a, b) => Number(a.day) - Number(b.day));
  })();

  const staffPager = usePagination(allStaff, 10);

  // Colour on a figure only where it is a signal: nobody absent and nobody
  // late are the normal readings, so those stay neutral until they aren't.
  const headerFigures = [
    {
      label: "Total Staff",
      value: allStaff.length,
      sub: "on this branch",
      val: "text-gray-900",
    },
    {
      label: "Present",
      value: presentCount,
      sub: `${clockedInCount} clocked in`,
      val: "text-gray-900",
    },
    {
      label: "Absent",
      value: absentCount,
      sub: "no record today",
      val: absentCount > 0 ? "text-red-700" : "text-gray-900",
    },
    {
      label: "Late Arrivals",
      value: lateCount,
      sub: `after ${lateCutoffLabel(selectedBranch?.openingTime)}`,
      val: lateCount > 0 ? "text-orange-700" : "text-gray-900",
    },
    {
      label: "Hours Worked",
      value: fmtHrs(totalHours),
      sub: "today, incl. overtime",
      val: "text-gray-900",
    },
  ];

  const productivityFigures = [
    {
      label: "Total Staff",
      value: productivity?.totals?.totalStaff || 0,
      sub: "in this branch",
    },
    {
      label: "Total Hours Worked",
      value: `${productivity?.totals?.totalHoursWorked || 0}h`,
      sub: "this month",
    },
    {
      label: "Monthly Labour Cost",
      value: `₹${(productivity?.totals?.totalLabourCost || 0).toLocaleString("en-IN")}`,
      sub: "total salaries",
    },
    {
      label: "Avg Hours/Staff",
      value: productivity?.totals?.totalStaff
        ? `${Math.round((productivity?.totals?.totalHoursWorked || 0) / productivity.totals.totalStaff)}h`
        : "—",
      sub: "per person",
    },
  ];

  return (
    <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
      <div className="mx-auto flex h-full w-full flex-col gap-2 overflow-hidden">
        {/* HEADER — the page tabs live in it rather than in a row of their own;
            Attendance Register wraps all the pre-existing content below. */}
        <div className="border border-gray-200 bg-white">
          <div className="flex flex-col gap-2 px-3 py-2.5 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-[#b10000]">
                <UsersIcon className="h-4 w-4 text-white" />
              </div>
              <div className="min-w-0">
                <h1 className="text-[17px] font-bold leading-tight tracking-tight text-gray-900">
                  Staff Attendance
                </h1>
                <p className="text-[11px] leading-tight text-gray-500">
                  Daily attendance, hours worked and staff productivity
                </p>
              </div>
            </div>

            <TabStrip tabs={PAGE_TABS} value={pageTab} onChange={setPageTab} />
          </div>

          {pageTab === "register" && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                {/* Section toggle */}
                <div className="flex divide-x divide-gray-200 border border-gray-200 bg-white">
                  {(
                    [
                      ["attendance", "Attendance"],
                      ["productivity", "Productivity"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => setActiveSection(key)}
                      aria-pressed={activeSection === key}
                      className={`px-3 py-1 text-[11px] font-semibold transition ${activeSection === key ? "bg-[#b10000] text-white" : "text-gray-600 hover:bg-gray-50"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {activeSection === "attendance" && (
                  <>
                    <div className="flex divide-x divide-gray-200 border border-gray-200 bg-white">
                      {(["daily", "monthly"] as const).map((m) => (
                        <button
                          key={m}
                          onClick={() => setViewMode(m)}
                          aria-pressed={viewMode === m}
                          className={`px-3 py-1 text-[11px] font-semibold transition ${viewMode === m ? "bg-[#b10000] text-white" : "text-gray-600 hover:bg-gray-50"}`}
                        >
                          {m.charAt(0).toUpperCase() + m.slice(1)}
                        </button>
                      ))}
                    </div>
                    <input
                      type="date"
                      aria-label="Attendance date"
                      value={date}
                      max={todayISO()}
                      onChange={(e) => setDate(clampToToday(e.target.value))}
                      className="h-7 border border-gray-200 bg-white px-2 text-[11px] tabular-nums text-gray-700 outline-none focus:border-[#b10000]"
                    />
                  </>
                )}
              </div>
              {/* A word rather than a spinner over the whole page: the panels
                  below stay readable while the next day loads. */}
              {refreshing && !firstLoad && (
                <p className="text-[10px] font-semibold text-gray-400" role="status">
                  Updating…
                </p>
              )}
            </div>
          )}

          {pageTab === "register" && activeSection === "attendance" && (
            <div className="grid grid-cols-2 divide-x divide-y divide-gray-200 border-t border-gray-200 sm:grid-cols-3 xl:grid-cols-5 xl:divide-y-0">
              {headerFigures.map((k) => (
                <div key={k.label} className="px-3 py-2">
                  <p className="truncate text-[10px] font-bold uppercase tracking-wide text-gray-500">
                    {k.label}
                  </p>
                  <p
                    className={`mt-0.5 text-[17px] font-bold leading-tight tabular-nums ${k.val}`}
                  >
                    {k.value}
                  </p>
                  <p className="truncate text-[10px] tabular-nums text-gray-500">
                    {k.sub}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
          {pageTab === "leave" && <LeaveManagementTab allStaff={allStaff} />}
          {pageTab === "payroll" && <PayrollProcessingTab allStaff={allStaff} />}

          {pageTab === "register" &&
            (firstLoad ? (
              <div className="space-y-2">
                <div className="grid grid-cols-1 gap-2 xl:grid-cols-3">
                  {[0, 1, 2].map((i) => (
                    <Skeleton key={i} className="h-56" />
                  ))}
                </div>
                <Panel title="Attendance Register" icon={CalendarDaysIcon}>
                  <SkeletonRows count={6} />
                </Panel>
                <span className="sr-only">Loading attendance...</span>
              </div>
            ) : (
              <>
                {activeSection === "attendance" && (
                  <>
                    <div className="grid grid-cols-1 gap-2 xl:grid-cols-3">
                      {/* DEPT CHART */}
                      <Panel
                        title="Attendance by Department"
                        icon={ChartBarIcon}
                        trailing={
                          <span className="shrink-0 text-[10px] text-gray-500">
                            Present (green) vs total (grey)
                          </span>
                        }
                        bodyClass="p-2"
                      >
                        {deptData.length > 0 ? (
                          <ResponsiveContainer width="100%" height={200}>
                            <BarChart data={deptData} barGap={2}>
                              <CartesianGrid
                                strokeDasharray="3 3"
                                vertical={false}
                                stroke="#f1f5f9"
                              />
                              <XAxis
                                dataKey="dept"
                                tick={{ fontSize: 10, fill: "#6b7280" }}
                                axisLine={false}
                                tickLine={false}
                              />
                              <YAxis
                                tick={{ fontSize: 10, fill: "#6b7280" }}
                                axisLine={false}
                                tickLine={false}
                              />
                              <Tooltip />
                              <Bar dataKey="total" name="Total Staff" fill="#e5e7eb" />
                              <Bar dataKey="present" name="Present" fill="#10b981" />
                            </BarChart>
                          </ResponsiveContainer>
                        ) : (
                          <div className="flex h-[200px] items-center justify-center text-[11px] text-gray-400">
                            No staff data available
                          </div>
                        )}
                      </Panel>

                      {/* MONTHLY TREND */}
                      <Panel
                        title="Monthly Presence Trend"
                        icon={ArrowTrendingUpIcon}
                        trailing={
                          <span className="shrink-0 text-[10px] tabular-nums text-gray-500">
                            {dayjs(date).format("MMMM YYYY")} · daily headcount
                          </span>
                        }
                        bodyClass="p-2"
                      >
                        {monthlyTrend.length > 0 ? (
                          <ResponsiveContainer width="100%" height={200}>
                            <LineChart data={monthlyTrend}>
                              <CartesianGrid
                                strokeDasharray="3 3"
                                vertical={false}
                                stroke="#f1f5f9"
                              />
                              <XAxis
                                dataKey="day"
                                tick={{ fontSize: 10, fill: "#6b7280" }}
                                axisLine={false}
                                tickLine={false}
                              />
                              <YAxis
                                tick={{ fontSize: 10, fill: "#6b7280" }}
                                axisLine={false}
                                tickLine={false}
                              />
                              <Tooltip />
                              <ReferenceLine
                                y={allStaff.length}
                                stroke="#ef4444"
                                strokeDasharray="4 2"
                                strokeWidth={1}
                                label={{
                                  value: "Full Team",
                                  position: "right",
                                  fontSize: 10,
                                }}
                              />
                              <Line
                                type="monotone"
                                dataKey="present"
                                name="Present"
                                stroke="#ef4444"
                                strokeWidth={2}
                                dot={{ fill: "#ef4444", r: 2 }}
                              />
                            </LineChart>
                          </ResponsiveContainer>
                        ) : (
                          <div className="flex h-[200px] items-center justify-center text-[11px] text-gray-400">
                            No monthly data yet
                          </div>
                        )}
                      </Panel>

                      {/* PAYROLL */}
                      <Panel
                        title="Payroll Overview"
                        icon={BanknotesIcon}
                        trailing={
                          <span className="shrink-0 text-[10px] text-gray-500">
                            Estimated cost, today's present staff
                          </span>
                        }
                      >
                        <div className="grid grid-cols-2 divide-x divide-gray-200 border-b border-gray-200">
                          <div className="px-3 py-2">
                            <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
                              Monthly Total
                            </p>
                            <p className="mt-0.5 text-[17px] font-bold leading-tight tabular-nums text-gray-900">
                              ₹{totalMonthlySalary.toLocaleString("en-IN")}
                            </p>
                          </div>
                          <div className="px-3 py-2">
                            <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
                              Today (Present)
                            </p>
                            <p className="mt-0.5 text-[17px] font-bold leading-tight tabular-nums text-emerald-700">
                              ₹{dailyPayroll.toLocaleString("en-IN")}
                            </p>
                          </div>
                        </div>
                        {totalOvertimeCost > 0 && (
                          <p className="border-b border-gray-200 px-3 py-1.5 text-[10px] font-semibold tabular-nums text-amber-700">
                            Includes ₹
                            {Math.round(totalOvertimeCost).toLocaleString("en-IN")}{" "}
                            in overtime pay today
                          </p>
                        )}
                        <div className="max-h-[132px] divide-y divide-gray-100 overflow-y-auto">
                          {Object.values(deptMap).map((d: any) => {
                            const deptPresent = allStaff.filter(
                              (s: any) =>
                                s.department === d.dept && presentIds.has(s.id),
                            );
                            const deptCost = deptPresent.reduce(
                              (sum: number, s: any) => {
                                const att = attendance.find(
                                  (a: any) => a.userId === s.id,
                                );
                                return sum + dailyPay(s, att, selectedBranch);
                              },
                              0,
                            );
                            return (
                              <div
                                key={d.dept}
                                className="flex items-center justify-between gap-2 px-3 py-1.5"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <DeptTag dept={d.dept} />
                                  <span className="text-[11px] tabular-nums text-gray-500">
                                    {d.present}/{d.total}
                                  </span>
                                </div>
                                <span className="shrink-0 text-[11px] font-semibold tabular-nums text-gray-900">
                                  ₹{deptCost.toLocaleString("en-IN")}/day
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </Panel>
                    </div>

                    {/* ATTENDANCE REGISTER */}
                    <Panel
                      title="Attendance Register"
                      icon={CalendarDaysIcon}
                      trailing={
                        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                          <span className="text-[10px] tabular-nums text-gray-500">
                            {dayjs(date).format("ddd, DD MMM YYYY")} ·{" "}
                            {selectedBranch?.name}
                          </span>
                          <span className="text-[10px] font-bold tabular-nums text-emerald-700">
                            {presentCount} Present
                          </span>
                          <span className="text-[10px] font-bold tabular-nums text-red-700">
                            {absentCount} Absent
                          </span>
                          {lateCount > 0 && (
                            <span className="text-[10px] font-bold tabular-nums text-orange-700">
                              {lateCount} Late
                            </span>
                          )}
                        </div>
                      }
                    >
                      <div className="overflow-x-auto">
                        <MobileTableCards>
                          <table className="min-w-full text-[12px]">
                            <thead className="bg-gray-50">
                              <tr className="border-b border-gray-200">
                                {REGISTER_COLUMNS.map((h) => (
                                  <th
                                    key={h.label}
                                    className={`px-3 py-2 text-[10px] font-bold uppercase tracking-wide text-gray-500 ${h.right ? "text-right" : "text-left"}`}
                                  >
                                    {h.label}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {staffPager.pageRows.map((s: any) => {
                                const att = attendance.find(
                                  (a: any) => a.userId === s.id,
                                );
                                // Same definition as the tiles above: a record
                                // is presence. A row used to read "Absent" for
                                // somebody the payroll panel was paying.
                                const hasRecord = !!att;
                                const clockedIn = !!att?.loginTime;
                                const isLate =
                                  clockedIn &&
                                  isLateArrival(
                                    att.loginTime,
                                    selectedBranch?.openingTime,
                                  );
                                return (
                                  <tr key={s.id} className="hover:bg-gray-50/60">
                                    <td className="px-3 py-1.5">
                                      <p className="font-semibold text-gray-900">
                                        {s.name}
                                      </p>
                                      <p className="text-[10px] tabular-nums text-gray-400">
                                        {s.phone || ""}
                                      </p>
                                    </td>
                                    <td className="px-3 py-1.5">
                                      <DeptTag dept={s.department} />
                                    </td>
                                    <td className="px-3 py-1.5 text-gray-600">
                                      {s.role}
                                    </td>
                                    <td className="px-3 py-1.5">
                                      <span
                                        className={`font-medium tabular-nums ${isLate ? "text-orange-600" : "text-gray-900"}`}
                                      >
                                        {fmt(att?.loginTime)}
                                      </span>
                                      {isLate && (
                                        <span className="ml-1 text-[9px] text-orange-600">
                                          (Late)
                                        </span>
                                      )}
                                    </td>
                                    <td className="px-3 py-1.5 tabular-nums text-gray-600">
                                      {fmt(att?.logoutTime)}
                                    </td>
                                    <td className="px-3 py-1.5 text-right">
                                      <p className="font-semibold tabular-nums text-gray-900">
                                        {fmtHrs(effectiveHours(att))}
                                        {att?.manualTotalHours != null && (
                                          <span className="ml-1 text-[9px] font-semibold text-blue-600">
                                            (edited)
                                          </span>
                                        )}
                                      </p>
                                      {Number(att?.overtimeHours || 0) > 0 && (
                                        <p className="text-[9px] font-semibold tabular-nums text-amber-600">
                                          +{fmtHrs(Number(att.overtimeHours))} OT
                                        </p>
                                      )}
                                    </td>
                                    <td className="px-3 py-1.5 text-right text-gray-700">
                                      <p className="font-semibold tabular-nums">
                                        ₹
                                        {dailyPay(
                                          s,
                                          att,
                                          selectedBranch,
                                        ).toLocaleString("en-IN")}
                                      </p>
                                      {Number(att?.overtimeHours || 0) > 0 && (
                                        <p className="text-[9px] font-semibold tabular-nums text-amber-600">
                                          +₹
                                          {Math.round(
                                            overtimePay(s, att, selectedBranch),
                                          ).toLocaleString("en-IN")}{" "}
                                          OT
                                        </p>
                                      )}
                                    </td>
                                    <td className="px-3 py-1.5">
                                      <span
                                        className={`text-[11px] font-semibold ${
                                          hasRecord
                                            ? isLate
                                              ? "text-orange-600"
                                              : "text-emerald-700"
                                            : "text-red-700"
                                        }`}
                                      >
                                        {hasRecord
                                          ? isLate
                                            ? "Late"
                                            : "Present"
                                          : "Absent"}
                                      </span>
                                    </td>
                                    <td className="px-3 py-1.5">
                                      <button
                                        onClick={() => openHoursModal(s, att)}
                                        title="Edit hours worked"
                                        className="flex h-6 w-6 items-center justify-center border border-gray-200 text-gray-400 transition hover:border-red-200 hover:bg-red-50 hover:text-[#b10000]"
                                      >
                                        <PencilSquareIcon className="h-3.5 w-3.5" />
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                              {allStaff.length === 0 && (
                                <tr>
                                  <td
                                    colSpan={9}
                                    className="px-3 py-8 text-center text-[11px] text-gray-400"
                                  >
                                    No staff found for this branch. Add staff in
                                    Shops → Staff section.
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </MobileTableCards>
                      </div>
                      <Pagination
                        page={staffPager.page}
                        totalPages={staffPager.totalPages}
                        onPageChange={staffPager.setPage}
                        pageSize={staffPager.pageSize}
                        onPageSizeChange={staffPager.setPageSize}
                        range={{
                          from: staffPager.from,
                          to: staffPager.to,
                          total: staffPager.total,
                          noun: "staff",
                        }}
                      />
                    </Panel>
                  </>
                )}

                {/* ── PRODUCTIVITY SECTION ─────────────────────── */}
                {activeSection === "productivity" &&
                  (prodLoading ? (
                    <div className="space-y-2">
                      <Skeleton className="h-16" />
                      <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
                        <Skeleton className="h-48" />
                        <Skeleton className="h-48" />
                      </div>
                      <span className="sr-only">Calculating productivity...</span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {/* KPIs */}
                      <div className="grid grid-cols-2 divide-x divide-y divide-gray-200 border border-gray-200 bg-white xl:grid-cols-4 xl:divide-y-0">
                        {productivityFigures.map((k) => (
                          <div key={k.label} className="px-3 py-2">
                            <p className="truncate text-[10px] font-bold uppercase tracking-wide text-gray-500">
                              {k.label}
                            </p>
                            <p className="mt-0.5 text-[17px] font-bold leading-tight tabular-nums text-gray-900">
                              {k.value}
                            </p>
                            <p className="truncate text-[10px] text-gray-500">
                              {k.sub}
                            </p>
                          </div>
                        ))}
                      </div>

                      {/* Shift Revenue + Dept Breakdown */}
                      <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
                        <Panel
                          title="Revenue by Shift"
                          icon={ClockIcon}
                          trailing={
                            <span className="shrink-0 text-[10px] text-gray-500">
                              Revenue during each kitchen shift window
                            </span>
                          }
                          bodyClass="divide-y divide-gray-100"
                        >
                          {[
                            {
                              label: "Morning (6–12 AM)",
                              key: "morning",
                              color: "bg-yellow-500",
                            },
                            {
                              label: "Afternoon (12–5 PM)",
                              key: "afternoon",
                              color: "bg-orange-500",
                            },
                            {
                              label: "Evening (5–10 PM)",
                              key: "evening",
                              color: "bg-[#b10000]",
                            },
                            {
                              label: "Night (10 PM–6 AM)",
                              key: "night",
                              color: "bg-indigo-500",
                            },
                          ].map((s) => {
                            const rev = productivity?.shiftRevenue?.[s.key] || 0;
                            const totalRev =
                              (Object.values(
                                productivity?.shiftRevenue || {},
                              ).reduce(
                                (a: number, v: any) => a + v,
                                0,
                              ) as number) || 1;
                            const pct = Math.round((rev / totalRev) * 100);
                            return (
                              <div key={s.key} className="px-3 py-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-[11px] font-semibold text-gray-900">
                                    {s.label}
                                  </p>
                                  <p className="text-[11px] font-bold tabular-nums text-gray-700">
                                    ₹{rev.toLocaleString("en-IN")}{" "}
                                    <span className="text-[10px] tabular-nums text-gray-400">
                                      ({pct}%)
                                    </span>
                                  </p>
                                </div>
                                <div className="mt-1 h-1.5 overflow-hidden bg-gray-100">
                                  <div
                                    className={`h-full ${s.color} transition-all`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </Panel>

                        <Panel
                          title="Department Cost Breakdown"
                          icon={BanknotesIcon}
                          trailing={
                            <span className="shrink-0 text-[10px] text-gray-500">
                              Monthly salary total per department
                            </span>
                          }
                          bodyClass="divide-y divide-gray-100"
                        >
                          {(productivity?.deptData || []).map((d: any) => (
                            <div
                              key={d.dept}
                              className="flex items-center justify-between gap-2 px-3 py-1.5"
                            >
                              <div className="min-w-0">
                                <DeptTag dept={d.dept} />
                                <p className="text-[10px] tabular-nums text-gray-400">
                                  {d.count} staff · {d.totalHours}h worked
                                </p>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="text-[13px] font-bold tabular-nums text-gray-900">
                                  ₹{d.totalSalary.toLocaleString("en-IN")}
                                </p>
                                <p className="text-[10px] tabular-nums text-gray-400">
                                  ₹{d.avgSalary.toLocaleString("en-IN")} avg
                                </p>
                              </div>
                            </div>
                          ))}
                          {!productivity?.deptData?.length && (
                            <p className="px-3 py-3 text-[11px] text-gray-400">
                              No department data available
                            </p>
                          )}
                        </Panel>
                      </div>

                      {/* Per-staff productivity table */}
                      <Panel
                        title="Staff Efficiency — This Month"
                        icon={UserGroupIcon}
                        trailing={
                          <span className="shrink-0 text-[10px] text-gray-500">
                            Hours, attendance rate and cost per hour
                          </span>
                        }
                      >
                        <div className="overflow-x-auto">
                          <MobileTableCards>
                            <table className="min-w-full text-[12px]">
                              <thead className="bg-gray-50">
                                <tr className="border-b border-gray-200">
                                  {PRODUCTIVITY_COLUMNS.map((h) => (
                                    <th
                                      key={h.label}
                                      className={`px-3 py-2 text-[10px] font-bold uppercase tracking-wide text-gray-500 ${h.right ? "text-right" : "text-left"}`}
                                    >
                                      {h.label}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100">
                                {(productivity?.staff || []).map((s: any) => (
                                  <tr key={s.id} className="hover:bg-gray-50/60">
                                    <td className="px-3 py-1.5">
                                      <p className="font-semibold text-gray-900">
                                        {s.name}
                                      </p>
                                      <p className="text-[10px] text-gray-400">
                                        {s.role}
                                      </p>
                                    </td>
                                    <td className="px-3 py-1.5">
                                      <DeptTag dept={s.department} />
                                    </td>
                                    <td className="px-3 py-1.5 text-gray-500">
                                      {s.shift}
                                    </td>
                                    <td className="px-3 py-1.5 text-right tabular-nums text-gray-700">
                                      {s.daysPresent}
                                    </td>
                                    <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-gray-900">
                                      {s.totalHours}h
                                    </td>
                                    <td className="px-3 py-1.5 text-right">
                                      <span
                                        className={`text-[11px] font-semibold tabular-nums ${s.attendanceRate >= 80 ? "text-emerald-700" : s.attendanceRate >= 50 ? "text-orange-600" : "text-red-700"}`}
                                      >
                                        {s.attendanceRate}%
                                      </span>
                                    </td>
                                    <td className="px-3 py-1.5 text-right font-bold tabular-nums text-gray-900">
                                      ₹{s.monthlySalary.toLocaleString("en-IN")}
                                      {Number(s.overtimeCost || 0) > 0 && (
                                        <p className="text-[9px] font-semibold tabular-nums text-amber-600">
                                          +₹
                                          {s.overtimeCost.toLocaleString("en-IN")}{" "}
                                          OT ({s.overtimeHours}h)
                                        </p>
                                      )}
                                    </td>
                                    <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                                      {s.costPerHour > 0
                                        ? `₹${s.costPerHour}/hr`
                                        : "—"}
                                    </td>
                                  </tr>
                                ))}
                                {!productivity?.staff?.length && (
                                  <tr>
                                    <td
                                      colSpan={8}
                                      className="px-3 py-8 text-center text-[11px] text-gray-400"
                                    >
                                      No staff productivity data available
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          </MobileTableCards>
                        </div>
                      </Panel>
                    </div>
                  ))}
              </>
            ))}
        </div>

        {/* EDIT HOURS MODAL */}
        {hoursModal.open && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            onClick={() => setHoursModal({ open: false, staff: null, att: null })}
          >
            <div
              className="max-h-[90vh] w-full max-w-sm overflow-y-auto border border-gray-200 bg-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2">
                <div className="min-w-0">
                  <h3 className="text-[11px] font-bold uppercase tracking-wide text-gray-600">
                    Edit Hours Worked
                  </h3>
                  <p className="text-[10px] tabular-nums text-gray-500">
                    {hoursModal.staff?.name} ·{" "}
                    {dayjs(date).format("DD MMM YYYY")}
                  </p>
                </div>
                <button
                  onClick={() =>
                    setHoursModal({ open: false, staff: null, att: null })
                  }
                  aria-label="Close edit hours"
                  className="flex h-6 w-6 shrink-0 items-center justify-center border border-gray-200 bg-white text-gray-500 hover:bg-gray-50"
                >
                  <XMarkIcon className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Saving here writes a record with no `loginTime`, and a record
                  is what "present" means on this screen — so the person moves
                  from Absent to Present and into the day's payroll estimate.
                  Noted here because this modal is where that record is born. */}
              <div className="divide-y divide-gray-100">
                <div className="px-3 py-2">
                  <label
                    htmlFor="attendance-total-hours"
                    className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-gray-500"
                  >
                    Total Hours Worked
                  </label>
                  <input
                    id="attendance-total-hours"
                    type="number"
                    {...nonNegative}
                    step="0.25"
                    min="0"
                    placeholder="e.g. 8.5"
                    value={hoursInput}
                    onChange={(e) => setHoursInput(e.target.value)}
                    className="h-8 w-full border border-gray-200 bg-white px-2 text-[12px] tabular-nums outline-none transition focus:border-[#b10000]"
                  />
                  <p className="mt-1 text-[10px] text-gray-400">
                    Overrides whatever the clock-in/out computed for this day.
                    Left blank, the clock's figure stands.
                  </p>
                </div>

                <div className="px-3 py-2">
                  <label
                    htmlFor="attendance-overtime-hours"
                    className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-gray-500"
                  >
                    Overtime Hours
                  </label>
                  <input
                    id="attendance-overtime-hours"
                    type="number"
                    {...nonNegative}
                    step="0.25"
                    min="0"
                    placeholder="e.g. 1.5"
                    value={overtimeInput}
                    onChange={(e) => setOvertimeInput(e.target.value)}
                    className="h-8 w-full border border-gray-200 bg-white px-2 text-[12px] tabular-nums outline-none transition focus:border-[#b10000]"
                  />
                  <p className="mt-1 text-[10px] text-gray-400">
                    Extra hours beyond the normal shift, tracked separately for
                    payroll.
                  </p>
                </div>

                <div className="flex justify-end gap-2 px-3 py-2">
                  <button
                    onClick={() =>
                      setHoursModal({ open: false, staff: null, att: null })
                    }
                    className="border border-gray-200 px-3 py-1 text-[12px] font-semibold text-gray-600 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={saveHours}
                    disabled={savingHours}
                    className="bg-[#b10000] px-3 py-1 text-[12px] font-semibold text-white hover:bg-[#950000] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {savingHours ? "Saving…" : "Save"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
