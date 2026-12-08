import { useGetDemandForecastQuery } from "@/store/api/forecastApi";
import { useAppSelector } from "@/store";
import { DataTable, type DataTableColumn } from "@/design";
import { Panel } from "@/components/common/dashboardUi";
import { ChartBarSquareIcon } from "@heroicons/react/24/outline";

interface DemandItem {
  name?: string;
  unit?: string | null;
  historicalDailyAverage?: number;
  projectedDailyConsumption?: number;
  projectedTotalConsumption?: number;
  [key: string]: any;
}

const fmtQty = (value: number | undefined, unit: string | null | undefined) =>
  value != null ? `${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}${unit ? ` ${unit}` : ""}` : "—";

const columns: DataTableColumn<DemandItem>[] = [
  { key: "name", header: "Item", render: (row) => <span className="font-medium text-gray-700">{row.name ?? "—"}</span> },
  {
    key: "historicalDailyAverage",
    header: "Historical Daily Avg",
    headerClassName: "text-right",
    className: "text-right text-gray-500",
    render: (row) => fmtQty(row.historicalDailyAverage, row.unit),
  },
  {
    key: "projectedDailyConsumption",
    header: "Projected Daily Demand",
    headerClassName: "text-right",
    className: "text-right text-gray-600",
    render: (row) => fmtQty(row.projectedDailyConsumption, row.unit),
  },
  {
    key: "projectedTotalConsumption",
    header: "Projected Total (Period)",
    headerClassName: "text-right",
    className: "text-right font-semibold text-gray-900",
    render: (row) => fmtQty(row.projectedTotalConsumption, row.unit),
  },
];

export default function DemandForecastTab({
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

  const {
    data,
    isFetching: loading,
    isError,
  } = useGetDemandForecastQuery(
    {
      restaurantId: user?.restaurantId as number,
      branchId: scope === "branch" ? selectedBranch?.id : undefined,
      period,
      model,
    },
    { skip: !user?.restaurantId },
  );
  // Two ways to fail, kept apart as they were before: the request itself, and
  // the server answering 200 with success:false (which arrives as null).
  const error = isError || data === null;
  const items: DemandItem[] = data ?? [];

  return (
    <Panel title="Demand Forecast — Top Items" icon={ChartBarSquareIcon}>
      <DataTable
        columns={columns}
        rows={items} pageSize={10} rowNoun="items"
        rowKey={(row) => row.name ?? JSON.stringify(row)}
        loading={loading}
        error={error}
        emptyTitle="No demand forecast available"
        emptyDescription="There isn't enough historical order data yet to project item-level demand for this period."
      />
    </Panel>
  );
}
