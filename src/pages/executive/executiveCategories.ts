// Display-only metadata for the Executive Dashboard — reuses budgetCategories.ts's
// fmtCategoryValue formatter instead of implementing currency/percentage
// formatting a fifth time. executive.service.ts is the sole source of every
// KPI/health-score/alert value; this file only knows how to label and color them.
export { fmtCategoryValue } from "@/pages/budget/budgetCategories";

export const PERIOD_OPTIONS = [
  { key: "currentMonth", label: "Current Month" },
  { key: "currentQuarter", label: "Current Quarter" },
  { key: "currentYear", label: "Current Year" },
  { key: "custom", label: "Custom Range" },
];

export const GRANULARITY_OPTIONS = [
  { key: "daily", label: "Daily" },
  { key: "weekly", label: "Weekly" },
  { key: "monthly", label: "Monthly" },
  { key: "quarterly", label: "Quarterly" },
  { key: "yearly", label: "Yearly" },
];

/**
 * Status as a signal, not a fill: `dot` marks the row and `text` colours the
 * figure, so a table of seventeen KPIs stays white instead of becoming
 * seventeen tinted blocks. `tone` selects the matching ScoreBar colour.
 */
export const STATUS_STYLES: Record<string, { text: string; dot: string; tone: string }> = {
  excellent: { text: "text-emerald-700", dot: "bg-emerald-600", tone: "emerald" },
  good: { text: "text-blue-700", dot: "bg-blue-600", tone: "blue" },
  warning: { text: "text-amber-700", dot: "bg-amber-500", tone: "amber" },
  critical: { text: "text-red-700", dot: "bg-red-600", tone: "red" },
  "no-data": { text: "text-gray-500", dot: "bg-gray-400", tone: "gray" },
};

export const statusOf = (status: string) => STATUS_STYLES[status] || STATUS_STYLES["no-data"];

/** The 6 headline widget cards on the Overview tab — a subset of the 17 Overview KPIs, matching how every prior phase's dashboard picked a curated "widget" set from its own richer KPI table. */
export const WIDGET_KPIS = ["revenue", "ebitda", "netProfit", "foodCostPercentage", "labourCostPercentage", "repeatCustomerRate"];

export const ALL_KPI_LABELS: Record<string, string> = {
  revenue: "Total Revenue", orders: "Total Orders", avgOrderValue: "Average Order Value",
  grossProfit: "Gross Profit", grossProfitMarginPercentage: "Gross Margin %", ebitda: "EBITDA",
  ebitdaPercentage: "EBITDA %", netProfit: "Net Profit", foodCostPercentage: "Food Cost %",
  labourCostPercentage: "Labour Cost %", primeCostPercentage: "Prime Cost %",
  customerGrowthPercentage: "Customer Growth %", repeatCustomerRate: "Repeat Customer %",
  branchCount: "Branch Count", activeEmployees: "Active Employees", inventoryValue: "Inventory Value",
  cashPosition: "Cash Position",
};
