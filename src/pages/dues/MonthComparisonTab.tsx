import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { tooltipFormatter } from "@/utils/chartFormatters";
import { useAppSelector } from "@/store";
import { useGetDuesMonthComparisonQuery } from "@/store/api/duesApi";
import { Alert, EmptyState, LoadingOverlay, chartPalette } from "@/design";
import { categoryLabel, formatCurrency, monthYearLabel, type MonthComparisonData } from "./duesShared";
import MobileTableCards from "@/components/common/MobileTableCards";
import { CategoryTick } from "@/components/common/chartAxis";

interface MonthComparisonTabProps {
  month: number;
  year: number;
}

const TICK = { fontSize: 10, fill: "#6b7280" };
const CURRENT_COLOR = chartPalette[0]; // danger[500] — this month
const PREVIOUS_COLOR = chartPalette[1]; // info[500] — previous month

const previousMonthYear = (month: number, year: number) => (month === 1 ? { month: 12, year: year - 1 } : { month: month - 1, year });

export default function MonthComparisonTab({ month, year }: MonthComparisonTabProps) {
  const { user } = useAppSelector((s) => s.auth);
  const { selectedBranch } = useAppSelector((s) => s.branch);


  // The slice types this `any`; the shape is named here so the category
  // lists below keep their inference.
  const {
    data: fetched,
    isFetching: loading,
    isError: error,
  } = useGetDuesMonthComparisonQuery(
    {
      restaurantId: user?.restaurantId as number,
      branchId: selectedBranch?.id as number,
      month,
      year,
    },
    { skip: !user?.restaurantId || !selectedBranch?.id },
  );
  const data: MonthComparisonData | null = fetched ?? null;

  if (loading) {
    return <LoadingOverlay label="Loading month comparison..." />;
  }

  const current = data?.current || [];
  const previous = data?.previous || [];
  const changePercent = data?.changePercent || [];

  const categories = Array.from(new Set([...current.map((c) => c.category), ...previous.map((c) => c.category)]));

  const chartData = categories.map((cat) => ({
    category: cat,
    categoryDisplay: categoryLabel(cat),
    currentAmount: current.find((c) => c.category === cat)?.amountDue || 0,
    previousAmount: previous.find((c) => c.category === cat)?.amountDue || 0,
  }));

  const prev = previousMonthYear(month, year);

  return (
    <div className="space-y-2">
      {error && (
        <Alert variant="danger" title="Couldn't load the month comparison">
          Something went wrong fetching current vs previous month figures.
        </Alert>
      )}

      {!error && chartData.length === 0 ? (
        <EmptyState title="No comparison data yet" description="Add some monthly dues to see how this month compares to last month." />
      ) : (
        <>
          <div className="overflow-hidden border border-gray-200 bg-white">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wide text-gray-600">Amount Due by Category</h3>
              <p className="text-[10px] text-gray-500">
                {monthYearLabel(month, year)} vs {monthYearLabel(prev.month, prev.year)}
              </p>
            </div>
            {/* Horizontal bars: eight category names ("Electricity (EB)",
                "Miscellaneous") angled along an X axis were clipped to
                unreadable stubs. On the Y axis they get real width, and
                CategoryTick wraps rather than truncates. */}
            <div className="p-2">
              <ResponsiveContainer width="100%" height={Math.max(200, chartData.length * 36 + 40)}>
                <BarChart data={chartData} layout="vertical" barGap={2} margin={{ top: 4, right: 12, bottom: 0, left: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                  <XAxis type="number" tick={TICK} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                  <YAxis type="category" dataKey="categoryDisplay" tick={<CategoryTick maxChars={18} />} axisLine={false} tickLine={false} width={116} interval={0} />
                  <Tooltip formatter={tooltipFormatter((v) => formatCurrency(v))} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="currentAmount" name={monthYearLabel(month, year)} fill={CURRENT_COLOR} />
                  <Bar dataKey="previousAmount" name={monthYearLabel(prev.month, prev.year)} fill={PREVIOUS_COLOR} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="overflow-x-auto border border-gray-200 bg-white">
            <MobileTableCards>
            <table className="w-full text-[12px] min-w-[36rem]">
              <thead className="border-b border-gray-200 bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-3 py-1.5 text-left">Category</th>
                  <th className="px-3 py-1.5 text-right">Change vs Previous Month</th>
                </tr>
              </thead>
              <tbody>
                {changePercent.length > 0 ? (
                  changePercent.map((c) => (
                    <tr key={c.category} className="border-t border-gray-100">
                      <td className="px-3 py-1.5 font-medium text-gray-700">{categoryLabel(c.category)}</td>
                      <td
                        className={`px-3 py-1.5 text-right font-bold tabular-nums ${
                          c.pct > 0 ? "text-danger-600" : c.pct < 0 ? "text-success-600" : "text-gray-500"
                        }`}
                      >
                        {c.pct > 0 ? "+" : ""}
                        {c.pct.toFixed(1)}%
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={2} className="px-3 py-3 text-center text-[11px] text-gray-400">
                      No change data available
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            </MobileTableCards>
          </div>
        </>
      )}
    </div>
  );
}
