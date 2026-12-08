import { useGetInventoryForecastQuery } from "@/store/api/forecastApi";
import { useAppSelector } from "@/store";
import { DataTable, StatusChip, type DataTableColumn } from "@/design";
import { Panel } from "@/components/common/dashboardUi";
import { ArchiveBoxIcon } from "@heroicons/react/24/outline";

interface InventoryItem {
  ingredientName?: string;
  currentQuantity?: number;
  projectedDailyConsumption?: number;
  daysUntilStockout?: number;
  reorderRecommended?: boolean;
  [key: string]: any;
}

const columns: DataTableColumn<InventoryItem>[] = [
  { key: "ingredientName", header: "Ingredient", render: (row) => <span className="font-medium text-gray-700">{row.ingredientName ?? "—"}</span> },
  {
    key: "currentQuantity",
    header: "Current Quantity",
    headerClassName: "text-right",
    className: "text-right text-gray-600",
    render: (row) => (row.currentQuantity != null ? row.currentQuantity.toLocaleString("en-IN") : "—"),
  },
  {
    key: "projectedDailyConsumption",
    header: "Projected Daily Consumption",
    headerClassName: "text-right",
    className: "text-right text-gray-600",
    render: (row) => (row.projectedDailyConsumption != null ? row.projectedDailyConsumption.toLocaleString("en-IN") : "—"),
  },
  {
    key: "daysUntilStockout",
    header: "Days Until Stockout",
    headerClassName: "text-right",
    className: "text-right font-semibold text-gray-900",
    render: (row) => (row.daysUntilStockout != null ? row.daysUntilStockout : "—"),
  },
  {
    key: "reorderRecommended",
    header: "Reorder",
    headerClassName: "text-center",
    className: "text-center",
    render: (row) =>
      row.reorderRecommended ? (
        <StatusChip status={(row.daysUntilStockout ?? 99) <= 2 ? "danger" : "warning"}>Reorder Recommended</StatusChip>
      ) : (
        <StatusChip status="success">OK</StatusChip>
      ),
  },
];

export default function InventoryForecastTab({
  scope,
  model,
}: {
  scope: "branch" | "restaurant";
  model: string;
}) {
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);

  const {
    data,
    isFetching: loading,
    isError,
  } = useGetInventoryForecastQuery(
    {
      restaurantId: user?.restaurantId as number,
      branchId: scope === "branch" ? selectedBranch?.id : undefined,
      model,
    },
    { skip: !user?.restaurantId },
  );
  // The request failing and the server declining stay separate, as before.
  const error = isError || data === null;
  const items: InventoryItem[] = data ?? [];

  return (
    <Panel title="Inventory Forecast — Stockout Risk" icon={ArchiveBoxIcon}>
      <DataTable
        columns={columns}
        rows={items} pageSize={10} rowNoun="ingredients"
        rowKey={(row) => row.ingredientName ?? JSON.stringify(row)}
        loading={loading}
        error={error}
        emptyTitle="No inventory forecast available"
        emptyDescription="There isn't enough historical consumption data yet to project ingredient stockouts."
      />
    </Panel>
  );
}
