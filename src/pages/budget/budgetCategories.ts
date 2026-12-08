// Mirrors dineink-backend's budget.types.ts BUDGET_CATEGORIES — a display
// list only (label/unit for rendering), not a calculation. The backend is
// still the sole source of truth for validation and actual-value resolution;
// this just needs to know what to render in the grid and how to format it.
export interface BudgetCategoryDef {
  key: string;
  label: string;
  unit: "currency" | "percentage" | "count";
  group: string;
  /** true = a contracted/scheduled cost whose planned value is pre-filled from live data (Insights/payroll) when creating a budget, but still editable. */
  isFixed: boolean;
}

export const BUDGET_CATEGORIES: BudgetCategoryDef[] = [
  {
    key: "revenue",
    label: "Revenue",
    unit: "currency",
    group: "Revenue & Volume",
    isFixed: false,
  },
  { key: "orders", label: "Orders", unit: "count", group: "Revenue & Volume", isFixed: false },
  {
    key: "avgOrderValue",
    label: "Average Order Value",
    unit: "currency",
    group: "Revenue & Volume",
    isFixed: false,
  },

  {
    key: "foodCost",
    label: "Food Cost",
    unit: "currency",
    group: "Cost of Goods",
    isFixed: false,
  },
  {
    key: "foodCostPercentage",
    label: "Food Cost %",
    unit: "percentage",
    group: "Cost of Goods",
    isFixed: false,
  },
  {
    key: "primeCost",
    label: "Prime Cost",
    unit: "currency",
    group: "Cost of Goods",
    isFixed: false,
  },

  { key: "labour", label: "Labour", unit: "currency", group: "Labour", isFixed: true },
  {
    key: "labourPercentage",
    label: "Labour %",
    unit: "percentage",
    group: "Labour",
    isFixed: false,
  },

  {
    key: "rent",
    label: "Rent",
    unit: "currency",
    group: "Fixed Costs",
    isFixed: true,
  },
  {
    key: "loanEmi",
    label: "Loan EMI",
    unit: "currency",
    group: "Fixed Costs",
    isFixed: true,
  },
  {
    key: "internet",
    label: "Internet",
    unit: "currency",
    group: "Fixed Costs",
    isFixed: true,
  },
  {
    key: "phoneBills",
    label: "Phone Bills",
    unit: "currency",
    group: "Fixed Costs",
    isFixed: true,
  },
  {
    key: "accounting",
    label: "Accounting Fees",
    unit: "currency",
    group: "Fixed Costs",
    isFixed: true,
  },
  {
    key: "insurance",
    label: "Insurance",
    unit: "currency",
    group: "Fixed Costs",
    isFixed: true,
  },
  {
    key: "licenses",
    label: "Licenses & Permits",
    unit: "currency",
    group: "Fixed Costs",
    isFixed: true,
  },

  {
    key: "utilities",
    label: "Utilities",
    unit: "currency",
    group: "Operating Costs",
    isFixed: false,
  },
  {
    key: "marketing",
    label: "Marketing",
    unit: "currency",
    group: "Operating Costs",
    isFixed: false,
  },
  {
    key: "maintenance",
    label: "Maintenance",
    unit: "currency",
    group: "Operating Costs",
    isFixed: false,
  },
  {
    key: "cleaning",
    label: "Cleaning",
    unit: "currency",
    group: "Operating Costs",
    isFixed: false,
  },
  {
    key: "packaging",
    label: "Packaging",
    unit: "currency",
    group: "Operating Costs",
    isFixed: false,
  },
  {
    key: "deliveryCommission",
    label: "Delivery Commission",
    unit: "currency",
    group: "Operating Costs",
    isFixed: false,
  },
  {
    key: "operatingExpenses",
    label: "Operating Expenses",
    unit: "currency",
    group: "Operating Costs",
    isFixed: false,
  },

  { key: "ebitda", label: "EBITDA", unit: "currency", group: "Profitability", isFixed: false },
  {
    key: "netProfit",
    label: "Net Profit",
    unit: "currency",
    group: "Profitability",
    isFixed: false,
  },
  {
    key: "cashFlow",
    label: "Cash Flow",
    unit: "currency",
    group: "Profitability",
    isFixed: false,
  },
];

export const BUDGET_CATEGORY_GROUPS = [
  ...new Set(BUDGET_CATEGORIES.map((c) => c.group)),
];

export const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** Apr(fyStartYear) .. Mar(fyStartYear+1), matching the backend's FY convention. */
export const fyMonths = (
  fyStartYear: number,
): { year: number; month: number }[] => {
  const months: { year: number; month: number }[] = [];
  for (let i = 0; i < 12; i++) {
    const m = ((3 + i) % 12) + 1;
    const y = m >= 4 ? fyStartYear : fyStartYear + 1;
    months.push({ year: y, month: m });
  }
  return months;
};

export const fmtCategoryValue = (
  value: number | null | undefined,
  unit: BudgetCategoryDef["unit"],
): string => {
  if (value === null || value === undefined) return "—";
  if (unit === "percentage") return `${value.toFixed(1)}%`;
  if (unit === "count") return String(Math.round(value));
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
};

/**
 * Variance status as a signal, not a fill — a dot and coloured text, so the
 * 25-row variance table stays white instead of carrying a column of pills.
 */
export const VARIANCE_STATUS_STYLES: Record<string, { text: string; dot: string; label: string }> = {
  "on-track": { text: "text-emerald-700", dot: "bg-emerald-600", label: "On track" },
  warning: { text: "text-amber-700", dot: "bg-amber-500", label: "Warning" },
  critical: { text: "text-red-700", dot: "bg-red-600", label: "Critical" },
  "no-data": { text: "text-gray-500", dot: "bg-gray-400", label: "No data" },
};

export const varianceStatusOf = (status: string) =>
  VARIANCE_STATUS_STYLES[status] || VARIANCE_STATUS_STYLES["no-data"];

/** A budget's own lifecycle, separate from how it is performing. */
export const BUDGET_STATUS_STYLES: Record<string, { text: string; dot: string }> = {
  DRAFT: { text: "text-gray-600", dot: "bg-gray-400" },
  PUBLISHED: { text: "text-emerald-700", dot: "bg-emerald-600" },
  ARCHIVED: { text: "text-amber-700", dot: "bg-amber-500" },
};

export const signedText = (value: number | null | undefined) =>
  value == null ? "text-gray-500" : value >= 0 ? "text-emerald-700" : "text-red-700";

export const fmtSignedPercentage = (value: number | null | undefined, digits = 1) =>
  value == null ? "—" : `${value > 0 ? "+" : ""}${value.toFixed(digits)}%`;

/** The three periods every budget tab supports; Overview and Reports add a custom range. */
export const BUDGET_PERIODS = [
  { key: "currentMonth", label: "Current Month" },
  { key: "currentQuarter", label: "Current Quarter" },
  { key: "currentYear", label: "Current Year" },
];

/** The shared form-control look for this module's budget forms. */
export const FIELD_CLASS =
  "w-full rounded-md border border-gray-200 bg-white text-[12px] text-gray-900 outline-none transition focus:border-[#b10000]";
