// Mirrors dineink-backend's scenario.service.ts KPI_DEFINITIONS (key/label/unit
// order) and scenario.types.ts/scenario.validation.ts's override field list —
// a display list only, not a calculation. The backend's What-If Engine is the
// sole source of every projected number; this just knows what to render and
// how to format it, reusing budgetCategories.ts's fmtCategoryValue formatter
// instead of re-implementing currency/percentage/count formatting a second time.
export { fmtCategoryValue } from "@/pages/budget/budgetCategories";

export interface ScenarioKpiDef {
  key: string;
  label: string;
  unit: "currency" | "percentage" | "count";
  group: string;
}

export const SCENARIO_KPIS: ScenarioKpiDef[] = [
  { key: "revenue", label: "Revenue", unit: "currency", group: "Revenue & Volume" },
  { key: "orders", label: "Orders", unit: "count", group: "Revenue & Volume" },
  { key: "avgOrderValue", label: "Average Order Value", unit: "currency", group: "Revenue & Volume" },

  { key: "foodCost", label: "Food Cost", unit: "currency", group: "Cost of Goods" },
  { key: "foodCostPercentage", label: "Food Cost %", unit: "percentage", group: "Cost of Goods" },
  { key: "primeCost", label: "Prime Cost", unit: "currency", group: "Cost of Goods" },
  { key: "primeCostPercentage", label: "Prime Cost %", unit: "percentage", group: "Cost of Goods" },

  { key: "labour", label: "Labour", unit: "currency", group: "Labour" },
  { key: "labourPercentage", label: "Labour %", unit: "percentage", group: "Labour" },

  { key: "rent", label: "Rent", unit: "currency", group: "Fixed & Operating Costs" },
  { key: "utilities", label: "Utilities", unit: "currency", group: "Fixed & Operating Costs" },
  { key: "operatingExpenses", label: "Operating Expenses", unit: "currency", group: "Fixed & Operating Costs" },

  { key: "grossProfit", label: "Gross Profit", unit: "currency", group: "Profitability" },
  { key: "grossProfitMarginPercentage", label: "Gross Margin %", unit: "percentage", group: "Profitability" },
  { key: "ebitda", label: "EBITDA", unit: "currency", group: "Profitability" },
  { key: "ebitdaPercentage", label: "EBITDA %", unit: "percentage", group: "Profitability" },
  { key: "netProfit", label: "Net Profit", unit: "currency", group: "Profitability" },
  { key: "contributionMargin", label: "Contribution Margin", unit: "currency", group: "Profitability" },
  { key: "marginOfSafety", label: "Margin of Safety", unit: "currency", group: "Profitability" },

  { key: "breakEvenRevenue", label: "Break-even Sales", unit: "currency", group: "Break-even" },
  { key: "breakEvenOrders", label: "Break-even Orders", unit: "count", group: "Break-even" },

  { key: "cashFlow", label: "Cash Flow", unit: "currency", group: "Cash Flow" },
];

export const SCENARIO_KPI_GROUPS = [...new Set(SCENARIO_KPIS.map((k) => k.group))];

/** The 6 headline cards shown on the Overview dashboard (spec section 7). */
export const WIDGET_KPIS = ["revenue", "foodCost", "primeCost", "labour", "ebitda", "netProfit"];

export type ScenarioOverrideField =
  | "revenueGrowthPercentage" | "orderGrowthPercentage" | "avgOrderValue"
  | "rent" | "utilities" | "marketing" | "maintenance" | "packaging"
  | "foodCostTargetPercentage" | "labourTargetPercentage"
  | "deliveryPercentage" | "swiggyCommissionPercentage" | "zomatoCommissionPercentage"
  | "royaltyPercentage" | "franchiseFeePercentage"
  | "salaryIncrementPercentage" | "inflationPercentage" | "rentEscalationPercentage"
  | "workingDays" | "businessHours";

export interface OverrideFieldDef {
  key: ScenarioOverrideField;
  label: string;
  unit: "currency" | "percentage" | "count";
  min: number;
  max: number;
  step: number;
  /** Rendered as a slider on the What-If panel (spec section 8's examples) — the rest are plain number inputs. */
  slider: boolean;
  group: string;
}

// [min, max] mirrors dineink-backend's scenario.validation.ts BOUNDS exactly.
export const OVERRIDE_FIELDS: OverrideFieldDef[] = [
  { key: "revenueGrowthPercentage", label: "Revenue Growth", unit: "percentage", min: -100, max: 500, step: 1, slider: true, group: "Growth" },
  { key: "orderGrowthPercentage", label: "Order Growth", unit: "percentage", min: -100, max: 500, step: 1, slider: true, group: "Growth" },
  { key: "avgOrderValue", label: "Average Order Value", unit: "currency", min: 0, max: 100_000, step: 10, slider: false, group: "Growth" },

  { key: "foodCostTargetPercentage", label: "Food Cost Target", unit: "percentage", min: 0, max: 100, step: 1, slider: true, group: "Costs" },
  { key: "labourTargetPercentage", label: "Labour Target", unit: "percentage", min: 0, max: 100, step: 1, slider: true, group: "Costs" },
  { key: "salaryIncrementPercentage", label: "Salary Increment", unit: "percentage", min: -50, max: 100, step: 1, slider: false, group: "Costs" },

  { key: "rent", label: "Rent (₹/month)", unit: "currency", min: 0, max: 10_000_000, step: 1000, slider: true, group: "Fixed Costs" },
  { key: "rentEscalationPercentage", label: "Rent Escalation", unit: "percentage", min: -50, max: 100, step: 1, slider: false, group: "Fixed Costs" },
  { key: "utilities", label: "Utilities (₹/month)", unit: "currency", min: 0, max: 10_000_000, step: 500, slider: false, group: "Fixed Costs" },
  { key: "marketing", label: "Marketing (₹/month)", unit: "currency", min: 0, max: 10_000_000, step: 500, slider: false, group: "Fixed Costs" },
  { key: "maintenance", label: "Maintenance (₹/month)", unit: "currency", min: 0, max: 10_000_000, step: 500, slider: false, group: "Fixed Costs" },
  { key: "packaging", label: "Packaging (₹/month)", unit: "currency", min: 0, max: 10_000_000, step: 500, slider: false, group: "Fixed Costs" },
  { key: "inflationPercentage", label: "General Inflation", unit: "percentage", min: -50, max: 100, step: 1, slider: false, group: "Fixed Costs" },

  { key: "deliveryPercentage", label: "Delivery Orders %", unit: "percentage", min: 0, max: 100, step: 1, slider: false, group: "Channel & Fees" },
  { key: "swiggyCommissionPercentage", label: "Swiggy Commission", unit: "percentage", min: 0, max: 100, step: 1, slider: false, group: "Channel & Fees" },
  { key: "zomatoCommissionPercentage", label: "Zomato Commission", unit: "percentage", min: 0, max: 100, step: 1, slider: false, group: "Channel & Fees" },
  { key: "royaltyPercentage", label: "Royalty", unit: "percentage", min: 0, max: 100, step: 1, slider: false, group: "Channel & Fees" },
  { key: "franchiseFeePercentage", label: "Franchise Fee", unit: "percentage", min: 0, max: 100, step: 1, slider: false, group: "Channel & Fees" },

  { key: "workingDays", label: "Working Days", unit: "count", min: 0, max: 31, step: 1, slider: false, group: "Operating Hours" },
  { key: "businessHours", label: "Business Hours", unit: "count", min: 0, max: 24, step: 1, slider: false, group: "Operating Hours" },
];

export const OVERRIDE_FIELD_GROUPS = [...new Set(OVERRIDE_FIELDS.map((f) => f.group))];

/**
 * Scenario type as a signal, not a fill — a dot and coloured text, so a list
 * of scenarios stays white instead of carrying a column of tinted pills.
 */
export const SCENARIO_TYPE_STYLES: Record<string, { text: string; dot: string }> = {
  CONSERVATIVE: { text: "text-amber-700", dot: "bg-amber-500" },
  EXPECTED: { text: "text-blue-700", dot: "bg-blue-600" },
  OPTIMISTIC: { text: "text-emerald-700", dot: "bg-emerald-600" },
  CUSTOM: { text: "text-gray-600", dot: "bg-gray-400" },
};

/** Projected-vs-actual movement reads green when up, red when down. */
export const signedText = (value: number | null | undefined) =>
  value == null ? "text-gray-500" : value >= 0 ? "text-emerald-700" : "text-red-700";

export const fmtSignedPercentage = (value: number | null | undefined, digits = 1) =>
  value == null ? "—" : `${value > 0 ? "+" : ""}${value.toFixed(digits)}%`;

/** The shared form-control look for this module's scenario forms. */
export const FIELD_CLASS =
  "w-full rounded-md border border-gray-200 bg-white text-[12px] text-gray-900 outline-none transition focus:border-[#b10000] disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400";

/** The three periods every scenario tab supports; Overview and Reports add a custom range. */
export const SCENARIO_PERIODS = [
  { key: "currentMonth", label: "Current Month" },
  { key: "currentQuarter", label: "Current Quarter" },
  { key: "currentYear", label: "Current Year" },
];
