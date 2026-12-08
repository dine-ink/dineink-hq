import { useGetPeakHourForecastQuery } from "@/store/api/forecastApi";
import { BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { useAppSelector } from "@/store";
import { ForecastProvenance, VarianceDelta } from "./forecastUi";
import { EmptyState, Panel, Skeleton } from "@/components/common/dashboardUi";
import { ClockIcon } from "@heroicons/react/24/outline";

const TICK = { fontSize: 10, fill: "#6b7280" };

export default function PeakHourForecastTab({
  scope,
  period,
  model,
}: {
  scope: "branch" | "restaurant";
  period: string;
  model: string;
}) {
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);

  // On failure this used to set data to null; RTK Query leaves it undefined,
  // which the `data && ...` guards below treat identically.
  const { data, isFetching: loading } = useGetPeakHourForecastQuery(
    {
      restaurantId: user?.restaurantId as number,
      branchId: scope === "branch" ? selectedBranch?.id : undefined,
      period,
      model,
    },
    { skip: !user?.restaurantId },
  );

  // perPeriod is the busiest hour's projected TOTAL order count, one entry
  // per future week/month in the horizon — not an hour-of-day breakdown
  // (the backend has no hour-of-day data to forecast with; see
  // getPeakHourForecastService's own header comment). Labeled generically
  // since the API doesn't return a date per entry, only the granularity.
  const perPeriod: number[] = Array.isArray(data?.perPeriod) ? data.perPeriod : [];
  const periodNoun = data?.granularity === "week" ? "Week" : "Month";
  const chartData = perPeriod.map((value, i) => ({
    name: `${periodNoun} ${i + 1}`,
    projectedOrders: Math.round(value),
  }));

  if (loading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-10 w-full " />
        <Skeleton className="h-16 w-full " />
        <Skeleton className="h-56 w-full " />
      </div>
    );
  }

  if (!data) {
    return (
      <Panel title="Peak Hour Forecast" icon={ClockIcon}>
        <EmptyState title="No peak hour forecast available yet." />
      </Panel>
    );
  }

  return (
    <div className="space-y-2">
      <ForecastProvenance
        confidence={data.confidence}
        historicalPeriodsUsed={data.historicalPeriodsUsed}
        reasons={data.confidenceReasons ?? []}
      />

      <div className="grid grid-cols-1 divide-y divide-gray-200 overflow-hidden border border-gray-200 bg-white sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        <div className="px-3 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
            Projected Peak-Hour Orders
          </p>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span className="text-[17px] font-bold leading-tight tabular-nums text-gray-900">
              {data.predictedPeakHourOrders ?? "—"}
            </span>
            {data.baselinePeakHourOrders != null && (
              <span className="text-[10px] tabular-nums text-gray-400">
                was {data.baselinePeakHourOrders}
              </span>
            )}
          </div>
          <div className="mt-1 flex items-center gap-1.5">
            <VarianceDelta
              direction={data.trendDirection}
              higherIsBetter
              variancePercentage={data.variancePercentage}
            />
            {data.variancePercentage != null && (
              <span className="text-[10px] text-gray-400">vs last period</span>
            )}
          </div>
        </div>

        <div className="px-3 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
            Projected Staff Requirement
          </p>
          <p className="mt-0.5 text-[17px] font-bold leading-tight tabular-nums text-gray-900">
            {data.projectedStaffRequirement ?? "—"}
          </p>
          <p className="text-[10px] text-gray-400">staff recommended during peak</p>
        </div>
      </div>

      {chartData.length > 1 && (
        <Panel title={`Projected Peak-Hour Orders by ${periodNoun}`} bodyClass="p-2">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="name" tick={TICK} axisLine={false} tickLine={false} />
              <YAxis tick={TICK} axisLine={false} tickLine={false} />
              <Tooltip />
              <Bar dataKey="projectedOrders" name="Projected Orders" fill="#b10000" />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
      )}
    </div>
  );
}
