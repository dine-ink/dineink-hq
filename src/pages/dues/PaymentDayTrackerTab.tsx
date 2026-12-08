import { useMemo, useState } from "react";
import { useAppSelector } from "@/store";
import { useGetDuesPaymentCalendarQuery } from "@/store/api/duesApi";
import { Alert, EmptyState, LoadingOverlay } from "@/design";
import {
  SOURCE_LABEL,
  formatCurrency,
  monthRangeISO,
  monthYearLabel,
  type PaymentCalendarEntry,
  type PaymentSource,
} from "./duesShared";

interface PaymentDayTrackerTabProps {
  month: number;
  year: number;
}

// Matches SOURCE_CHIP's info / primary / secondary, as solid dots for the
// calendar cells — a chip per entry would not fit in a day cell.
const SOURCE_DOT: Record<PaymentSource, string> = {
  MONTHLY_DUE: "bg-info-500",
  VENDOR_INVOICE: "bg-primary-500",
  EMI: "bg-secondary-500",
};

const SOURCE_ORDER: PaymentSource[] = ["MONTHLY_DUE", "VENDOR_INVOICE", "EMI"];

// Monday-first: it keeps Sat/Sun adjacent at the end of the row, so a payment
// landing on a weekend (nothing clears until Monday) is visible at a glance.
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * The grouping key the entries carry is the date half of the ISO dueDate, so
 * the calendar builds its keys the same way — string identity, never a
 * re-parsed Date, which would drift by a day across the timezone boundary.
 */
const dayKey = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`;

export default function PaymentDayTrackerTab({ month, year }: PaymentDayTrackerTabProps) {
  const { user } = useAppSelector((s) => s.auth);
  const { selectedBranch } = useAppSelector((s) => s.branch);

  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  // The from/to pair is derived from the month, so it stays part of the
  // cache key rather than being rebuilt inside a fetch.
  const range = monthRangeISO(month, year);
  const {
    data: entries = [],
    isFetching: loading,
    isError: error,
  } = useGetDuesPaymentCalendarQuery(
    {
      restaurantId: user?.restaurantId as number,
      branchId: selectedBranch?.id as number,
      month,
      year,
      ...range,
    },
    { skip: !user?.restaurantId || !selectedBranch?.id },
  );

  const { groups, orderedDates, bySource, total, heaviestDayTotal } = useMemo(() => {
    const groups = new Map<string, PaymentCalendarEntry[]>();
    const bySource = new Map<PaymentSource, { count: number; amount: number }>();
    let total = 0;

    for (const entry of entries) {
      const key = (entry.dueDate || "").split("T")[0];
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(entry);

      const agg = bySource.get(entry.source) || { count: 0, amount: 0 };
      bySource.set(entry.source, { count: agg.count + 1, amount: agg.amount + (entry.amount || 0) });
      total += entry.amount || 0;
    }

    const dayTotal = (key: string) =>
      (groups.get(key) || []).reduce((sum, e) => sum + (e.amount || 0), 0);
    const orderedDates = Array.from(groups.keys()).sort();
    const heaviestDayTotal = orderedDates.reduce((max, key) => Math.max(max, dayTotal(key)), 0);

    return { groups, orderedDates, bySource, total, heaviestDayTotal };
  }, [entries]);

  // Only mark "today" when the month on screen is the one we're actually in —
  // otherwise every August would show a ring on the 18th.
  const now = new Date();
  const todayKey =
    now.getMonth() + 1 === month && now.getFullYear() === year
      ? dayKey(year, month, now.getDate())
      : null;

  const daysInMonth = new Date(year, month, 0).getDate();
  const leadingBlanks = (new Date(year, month - 1, 1).getDay() + 6) % 7; // Mon = 0
  const cells: (number | null)[] = [
    ...Array<null>(leadingBlanks).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  if (loading) {
    return <LoadingOverlay label="Loading payment calendar..." />;
  }

  const dayEntriesFor = (key: string) => groups.get(key) || [];
  const dayTotalFor = (key: string) =>
    dayEntriesFor(key).reduce((sum, e) => sum + (e.amount || 0), 0);

  const formatGroupDate = (dateKey: string) => {
    const d = new Date(dateKey);
    if (Number.isNaN(d.getTime())) return dateKey;
    return d.toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short" });
  };

  const listedDates = selectedDay
    ? orderedDates.filter((d) => d === selectedDay)
    : orderedDates;

  return (
    <div className="space-y-2">
      {error && (
        <Alert variant="danger" title="Couldn't load the payment calendar">
          Something went wrong fetching upcoming payments for {monthYearLabel(month, year)}.
        </Alert>
      )}

      {!error && entries.length === 0 ? (
        <EmptyState
          title="No scheduled payments this month"
          description={`No monthly dues, vendor invoices, or EMIs are due in ${monthYearLabel(month, year)}.`}
        />
      ) : (
        <>
          {/* Totals by source double as the calendar's dot legend, so the key
              costs no extra rows. */}
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <div className="border border-gray-200 bg-white px-2.5 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Scheduled</p>
              <p className="mt-1 text-[17px] font-bold leading-tight tabular-nums text-gray-900">
                {formatCurrency(total)}
              </p>
              <p className="text-[10px] text-gray-500">
                {entries.length} payment{entries.length === 1 ? "" : "s"} over {orderedDates.length} day
                {orderedDates.length === 1 ? "" : "s"}
              </p>
            </div>
            {SOURCE_ORDER.map((source) => {
              const agg = bySource.get(source) || { count: 0, amount: 0 };
              return (
                <div key={source} className="border border-gray-200 bg-white px-2.5 py-2">
                  <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                    <span className={`h-2 w-2 shrink-0 ${SOURCE_DOT[source]}`} />
                    {SOURCE_LABEL[source]}
                  </p>
                  <p className="mt-1 text-[17px] font-bold leading-tight tabular-nums text-gray-900">
                    {formatCurrency(agg.amount)}
                  </p>
                  <p className="text-[10px] text-gray-500">
                    {agg.count} payment{agg.count === 1 ? "" : "s"}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-2 xl:grid-cols-[minmax(0,1fr)_360px]">
            {/* CALENDAR — the point of a "payment day" view is the shape of the
                month: which days carry the load and how long the gaps are. A
                flat list of dates could not show that, and spent most of its
                width on the gap between a label and its amount. */}
            <section className="overflow-hidden border border-gray-200 bg-white">
              <header className="flex items-center justify-between gap-3 border-b border-gray-200 bg-gray-50 px-3 py-2">
                <h4 className="text-[11px] font-bold uppercase tracking-wide text-gray-600">
                  {monthYearLabel(month, year)}
                </h4>
                <p className="text-[10px] text-gray-500">Bar width is the day's share of the heaviest day</p>
              </header>

              <div className="grid grid-cols-7 border-b border-gray-200 bg-gray-50/60">
                {WEEKDAYS.map((d) => (
                  <div
                    key={d}
                    className="px-2 py-1 text-center text-[10px] font-bold uppercase tracking-wide text-gray-400"
                  >
                    {d}
                  </div>
                ))}
              </div>

              {/* -mb-px swallows the last row's bottom rule so it doesn't
                  double up against the panel border. */}
              <div className="-mb-px grid grid-cols-7">
                {cells.map((day, i) => {
                  if (day === null) {
                    return (
                      <div
                        key={`blank-${i}`}
                        className="min-h-[68px] border-b border-r border-gray-100 bg-gray-50/40 [&:nth-child(7n)]:border-r-0"
                      />
                    );
                  }
                  const key = dayKey(year, month, day);
                  const dayEntries = dayEntriesFor(key);
                  const amount = dayTotalFor(key);
                  const isToday = key === todayKey;
                  const isSelected = key === selectedDay;
                  const share = heaviestDayTotal > 0 ? (amount / heaviestDayTotal) * 100 : 0;
                  // Distinct sources present, in a stable order, so the dot row
                  // does not reshuffle between renders.
                  const sources = SOURCE_ORDER.filter((s) => dayEntries.some((e) => e.source === s));

                  const cell = (
                    <>
                      <div className="flex items-start justify-between gap-1">
                        <span
                          className={`text-[11px] font-semibold tabular-nums ${
                            isToday
                              ? "bg-[#b10000] px-1 text-white"
                              : dayEntries.length
                                ? "text-gray-700"
                                : "text-gray-300"
                          }`}
                        >
                          {pad(day)}
                        </span>
                        <span className="flex items-center gap-0.5">
                          {sources.map((s) => (
                            <span key={s} className={`h-1.5 w-1.5 ${SOURCE_DOT[s]}`} />
                          ))}
                        </span>
                      </div>
                      {dayEntries.length > 0 && (
                        <div className="mt-auto">
                          <p className="truncate text-[12px] font-bold leading-tight tabular-nums text-gray-900">
                            {formatCurrency(amount)}
                          </p>
                          <p className="text-[10px] leading-tight text-gray-400">
                            {dayEntries.length} payment{dayEntries.length === 1 ? "" : "s"}
                          </p>
                          {/* A proportional rule rather than a tinted cell:
                              load reads instantly without turning the grid
                              into a block of coloured squares. */}
                          <div className="mt-1 h-0.5 bg-gray-100">
                            <div className="h-full bg-gray-400" style={{ width: `${share}%` }} />
                          </div>
                        </div>
                      )}
                    </>
                  );

                  const base =
                    "flex min-h-[68px] flex-col border-b border-r border-gray-100 px-2 py-1.5 text-left [&:nth-child(7n)]:border-r-0";

                  return dayEntries.length > 0 ? (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedDay(isSelected ? null : key)}
                      aria-pressed={isSelected}
                      aria-label={`${formatGroupDate(key)} — ${formatCurrency(amount)} across ${dayEntries.length} payments`}
                      className={`${base} transition ${
                        isSelected ? "bg-gray-100 ring-1 ring-inset ring-gray-400" : "hover:bg-gray-50"
                      }`}
                    >
                      {cell}
                    </button>
                  ) : (
                    <div key={key} className={base}>
                      {cell}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* LIST — narrow on purpose. In a 360px column the label and its
                amount sit next to each other instead of at opposite ends of a
                1,900px row. */}
            <section className="flex min-h-0 flex-col overflow-hidden border border-gray-200 bg-white">
              <header className="flex items-center justify-between gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2">
                <h4 className="text-[11px] font-bold uppercase tracking-wide text-gray-600">
                  {selectedDay ? formatGroupDate(selectedDay) : "All scheduled payments"}
                </h4>
                {selectedDay ? (
                  <button
                    type="button"
                    onClick={() => setSelectedDay(null)}
                    className="border border-gray-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-gray-600 hover:bg-gray-100"
                  >
                    Show all
                  </button>
                ) : (
                  <span className="text-[10px] tabular-nums text-gray-500">{formatCurrency(total)}</span>
                )}
              </header>

              <div className="min-h-0 flex-1 overflow-y-auto xl:max-h-[520px]">
                {listedDates.map((dateKey) => (
                  <div key={dateKey}>
                    <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-200 bg-gray-50 px-3 py-1">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
                        {formatGroupDate(dateKey)}
                      </p>
                      <p className="text-[10px] font-semibold tabular-nums text-gray-500">
                        {formatCurrency(dayTotalFor(dateKey))}
                      </p>
                    </div>
                    <div className="divide-y divide-gray-100">
                      {dayEntriesFor(dateKey).map((entry) => (
                        <div key={`${entry.source}-${entry.id}`} className="px-3 py-1.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="truncate text-[12px] font-medium text-gray-800">{entry.label}</p>
                            <p className="shrink-0 text-[12px] font-bold tabular-nums text-gray-900">
                              {formatCurrency(entry.amount)}
                            </p>
                          </div>
                          {/* The source as a dot plus muted text rather than a
                              chip: at this width a chip per row turned the
                              list into a column of coloured blocks. */}
                          <p className="flex items-center gap-1.5 text-[10px] text-gray-500">
                            <span className={`h-1.5 w-1.5 shrink-0 ${SOURCE_DOT[entry.source]}`} />
                            {SOURCE_LABEL[entry.source]}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
