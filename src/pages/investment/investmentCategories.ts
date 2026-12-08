// Display-only metadata for Investment Analysis — reuses budgetCategories.ts's
// fmtCategoryValue formatter instead of implementing currency/percentage
// formatting a fourth time (Budget, Scenario, Forecast, now Investment). The
// backend's Investment Engine (investment.formulas.ts) is the sole source of
// every ROI/NPV/IRR/Payback number; this file only knows how to label and
// color them.
export { fmtCategoryValue } from "@/pages/budget/budgetCategories";

export const INVESTMENT_TYPES = [
  { key: "NEW_BRANCH", label: "New Branch" },
  { key: "BRANCH_EXPANSION", label: "Branch Expansion" },
  { key: "KITCHEN_UPGRADE", label: "Kitchen Upgrade" },
  { key: "EQUIPMENT_PURCHASE", label: "Equipment Purchase" },
  { key: "INTERIOR_RENOVATION", label: "Interior Renovation" },
  { key: "DELIVERY_EXPANSION", label: "Delivery Expansion" },
  { key: "MARKETING_INVESTMENT", label: "Marketing Investment" },
  { key: "FRANCHISE_OUTLET", label: "Franchise Outlet" },
  { key: "CUSTOM", label: "Custom Investment" },
];

export const INVESTMENT_STATUSES = [
  { key: "PLANNED", label: "Planned" },
  { key: "IN_PROGRESS", label: "In Progress" },
  { key: "COMPLETED", label: "Completed" },
  { key: "CANCELLED", label: "Cancelled" },
];

/**
 * Status and risk as signals rather than fills: a dot marks the row and the
 * text carries the colour, so a table of projects stays white instead of
 * becoming a column of tinted pills.
 */
export const STATUS_STYLES: Record<string, { text: string; dot: string }> = {
  PLANNED: { text: "text-blue-700", dot: "bg-blue-600" },
  IN_PROGRESS: { text: "text-amber-700", dot: "bg-amber-500" },
  COMPLETED: { text: "text-emerald-700", dot: "bg-emerald-600" },
  CANCELLED: { text: "text-gray-500", dot: "bg-gray-400" },
};

export const RISK_STYLES: Record<string, { text: string; dot: string }> = {
  low: { text: "text-emerald-700", dot: "bg-emerald-600" },
  medium: { text: "text-amber-700", dot: "bg-amber-500" },
  high: { text: "text-red-700", dot: "bg-red-600" },
};

/** Money and ratios read green when positive, red when negative — the one place colour is not just a label. */
export const signedText = (value: number | null | undefined) =>
  value == null ? "text-gray-500" : value >= 0 ? "text-emerald-700" : "text-red-700";

/** The shared form-control look for this module's create/edit forms. */
export const FIELD_CLASS =
  "w-full rounded-md border border-gray-200 bg-white px-2 py-1.5 text-[12px] text-gray-900 outline-none transition focus:border-[#b10000]";

/** A simple, documented risk read: negative/zero NPV or a payback that never happens within the project life is "high" risk; a payback beyond half the project life is "medium"; anything else is "low". */
export const riskLevelFor = (npv: number | null, paybackPeriodYears: number | null, projectLifeYears: number): "low" | "medium" | "high" => {
  if (npv === null || npv <= 0 || paybackPeriodYears === null) return "high";
  if (paybackPeriodYears > projectLifeYears / 2) return "medium";
  return "low";
};

export const ASSUMPTION_FIELDS = [
  { key: "initialInvestment", label: "Initial Investment (₹)", currency: true },
  { key: "monthlyRevenueIncrease", label: "Monthly Revenue Increase (₹)", currency: true },
  { key: "revenueGrowthPercentage", label: "Annual Revenue Growth (%)", percentage: true },
  { key: "expectedCostSavings", label: "Expected Cost Savings (₹/month)", currency: true },
  { key: "labourSavings", label: "Labour Savings (₹/month)", currency: true },
  { key: "additionalOperatingExpenses", label: "Additional Operating Expenses (₹/month)", currency: true },
  { key: "maintenanceCost", label: "Maintenance Cost (₹/year)", currency: true },
  { key: "salvageValue", label: "Salvage Value (₹)", currency: true },
  { key: "discountRate", label: "Discount Rate (%)", percentage: true },
  { key: "inflationRate", label: "Inflation Rate (%)", percentage: true },
];
