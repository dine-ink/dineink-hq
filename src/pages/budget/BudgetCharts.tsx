import { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  Cell,
  ReferenceLine,
} from "recharts";
import { tooltipFormatter } from "@/utils/chartFormatters";
import { useAppSelector } from "@/store";
import { useGetBudgetVarianceRangesQuery } from "@/store/api/budgetsApi";
import { fmtCategoryValue, fyMonths, MONTH_NAMES } from "./budgetCategories";
import { Panel, Skeleton } from "@/components/common/dashboardUi";
import { SegmentButton, Segmented } from "@/components/common/dashboardUi";
import { compactNumber } from "@/utils/chartFormatters";

const TICK = { fontSize: 10, fill: "#6b7280" };

type ChartMode = "line" | "bar" | "area";

/**
 * The four monthly cost/profit lines, drawn together.
 *
 * These were four separate single-series charts stacked down the page — ~900px
 * that could not be read against each other. One chart with four series is both
 * shorter and answers the question the four separately could not: how the
 * costs move relative to revenue over the year.
 */
const TREND_SERIES = [
  { key: "revenueActual", name: "Revenue", color: "#b10000" },
  { key: "operatingExpensesActual", name: "Operating Expenses", color: "#f97316" },
  { key: "ebitdaActual", name: "EBITDA", color: "#10b981" },
  { key: "foodCostActual", name: "Food Cost", color: "#8b5cf6" },
];

export default function BudgetCharts({ budget }: { budget: any }) {
  const { user } = useAppSelector((s) => s.auth);
  const [mode, setMode] = useState<ChartMode>("line");

  // Intentionally does NOT reuse OverviewTab's own variance fetch: this chart
  // needs one data point per fiscal-year month (12 total) to draw a trend
  // line, while OverviewTab only ever fetches variance for whichever single
  // period the user currently has selected (a month, a quarter, a custom
  // range) — there is no "current period" fetch that already contains a
  // 12-month series to reuse. Each call below hits the same authoritative
  // /variance endpoint OverviewTab's KPI cards use (getBudgetVarianceService),
  // so every month's numbers are guaranteed to agree with what that endpoint
  // would show if the user picked that exact month — this is a bounded
  // (12-call) fan-out for a distinct dataset, not a duplicate calculation.
  const months = budget?.financialYear ? fyMonths(Number(budget.financialYear)) : [];
  const ranges = months.map(({ year, month }) => ({
    from: `${year}-${String(month).padStart(2, "0")}-01`,
    to: `${year}-${String(month).padStart(2, "0")}-${new Date(year, month, 0).getDate()}`,
  }));

  const { data: perMonth = [], isFetching: loading } = useGetBudgetVarianceRangesQuery(
    { restaurantId: user?.restaurantId as number, budgetId: budget?.id as number, ranges },
    { skip: !budget?.id || !user?.restaurantId || ranges.length === 0 },
  );

  const monthly = useMemo(
    () =>
      perMonth.map((report, i) => {
        const byCategory = Object.fromEntries((report?.rows ?? []).map((r) => [r.category, r]));
        const { year, month } = months[i];
        return {
          month: `${MONTH_NAMES[month - 1]}'${String(year).slice(-2)}`,
          revenueBudget: byCategory.revenue?.budget ?? 0,
          revenueActual: byCategory.revenue?.actual ?? 0,
          revenueVariancePercentage: byCategory.revenue?.variancePercentage ?? 0,
          foodCostActual: byCategory.foodCost?.actual ?? 0,
          operatingExpensesActual: byCategory.operatingExpenses?.actual ?? 0,
          ebitdaActual: byCategory.ebitda?.actual ?? 0,
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [perMonth],
  );

  if (!budget) return null;

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
        <Skeleton className="h-56 " />
        <Skeleton className="h-56 " />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
        <Panel title={`Budget vs Actual — Revenue · FY${budget.financialYear}`} bodyClass="p-2">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={monthly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="month" tick={TICK} axisLine={false} tickLine={false} />
              <YAxis tick={TICK} axisLine={false} tickLine={false} tickFormatter={compactNumber} />
              <Tooltip formatter={tooltipFormatter((v) => fmtCategoryValue(v, "currency"))} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              <Bar dataKey="revenueBudget" name="Budget" fill="#9ca3af" />
              <Bar dataKey="revenueActual" name="Actual" fill="#b10000" />
            </BarChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="Monthly Variance % — Revenue" bodyClass="p-2">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={monthly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="month" tick={TICK} axisLine={false} tickLine={false} />
              <YAxis tick={TICK} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
              <Tooltip formatter={tooltipFormatter((v) => `${v.toFixed(1)}%`)} />
              <ReferenceLine y={0} stroke="#d1d5db" />
              <Bar dataKey="revenueVariancePercentage" name="Variance %" >
                {monthly.map((d, i) => (
                  <Cell key={i} fill={d.revenueVariancePercentage >= 0 ? "#10b981" : "#ef4444"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Panel>
      </div>

      <Panel
        title="Monthly Trends"
        bodyClass="p-2"
        trailing={
          <Segmented>
            {(["line", "bar", "area"] as ChartMode[]).map((m) => (
              <SegmentButton key={m} active={mode === m} onClick={() => setMode(m)}>
                <span className="capitalize">{m}</span>
              </SegmentButton>
            ))}
          </Segmented>
        }
      >
        <ResponsiveContainer width="100%" height={260}>
          {mode === "line" ? (
            <LineChart data={monthly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="month" tick={TICK} axisLine={false} tickLine={false} />
              <YAxis tick={TICK} axisLine={false} tickLine={false} tickFormatter={compactNumber} />
              <Tooltip formatter={tooltipFormatter((v) => fmtCategoryValue(v, "currency"))} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              {TREND_SERIES.map((s) => (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.name}
                  stroke={s.color}
                  strokeWidth={2}
                  dot={false}
                />
              ))}
            </LineChart>
          ) : mode === "area" ? (
            <AreaChart data={monthly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="month" tick={TICK} axisLine={false} tickLine={false} />
              <YAxis tick={TICK} axisLine={false} tickLine={false} tickFormatter={compactNumber} />
              <Tooltip formatter={tooltipFormatter((v) => fmtCategoryValue(v, "currency"))} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              {TREND_SERIES.map((s) => (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.name}
                  stroke={s.color}
                  fill={s.color}
                  fillOpacity={0.15}
                />
              ))}
            </AreaChart>
          ) : (
            <BarChart data={monthly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="month" tick={TICK} axisLine={false} tickLine={false} />
              <YAxis tick={TICK} axisLine={false} tickLine={false} tickFormatter={compactNumber} />
              <Tooltip formatter={tooltipFormatter((v) => fmtCategoryValue(v, "currency"))} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              {TREND_SERIES.map((s) => (
                <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </Panel>
    </div>
  );
}
