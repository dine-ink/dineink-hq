// Display-only metadata for the AI Financial Advisor — reuses budgetCategories.ts's
// fmtCategoryValue formatter instead of implementing currency/percentage
// formatting a sixth time. ai.service.ts (and the engines it composes) is
// the sole source of every number shown here; this file only knows how to
// label and color an Insight's category/severity.
export { fmtCategoryValue } from "@/pages/budget/budgetCategories";

export const PERIOD_OPTIONS = [
  { key: "currentMonth", label: "Current Month" },
  { key: "currentQuarter", label: "Current Quarter" },
  { key: "currentYear", label: "Current Year" },
];

export const CATEGORY_OPTIONS = [
  { key: "all", label: "All" },
  { key: "insight", label: "Insights" },
  { key: "risk", label: "Risks" },
  { key: "opportunity", label: "Opportunities" },
  { key: "recommendation", label: "Recommendations" },
  { key: "anomaly", label: "Anomalies" },
];

export const CATEGORY_LABELS: Record<string, string> = {
  insight: "Insight", risk: "Risk", opportunity: "Opportunity", recommendation: "Recommendation", anomaly: "Anomaly",
};

/** `text` colours the severity label, `rail` the marker that carries it at a glance. */
export const SEVERITY_STYLES: Record<string, { text: string; rail: string }> = {
  critical: { text: "text-red-700", rail: "bg-red-600" },
  high: { text: "text-orange-700", rail: "bg-orange-500" },
  medium: { text: "text-amber-700", rail: "bg-amber-500" },
  low: { text: "text-blue-700", rail: "bg-blue-500" },
  info: { text: "text-gray-500", rail: "bg-gray-400" },
};

/**
 * Insights arrive in whatever order the engines produced them. Sorting by this
 * puts a critical risk above an informational note, which is the order an owner
 * scanning the list needs rather than the order the server happened to emit.
 */
export const SEVERITY_RANK: Record<string, number> = {
  critical: 0, high: 1, medium: 2, low: 3, info: 4,
};

export const HEALTH_STYLES: Record<string, { text: string; tone: string; blurb: string }> = {
  excellent: { text: "text-emerald-700", tone: "emerald", blurb: "Performing ahead of plan" },
  good: { text: "text-blue-700", tone: "blue", blurb: "Tracking close to plan" },
  warning: { text: "text-amber-700", tone: "amber", blurb: "Drifting off plan" },
  critical: { text: "text-red-700", tone: "red", blurb: "Needs action this week" },
  "no-data": { text: "text-gray-500", tone: "gray", blurb: "Not enough data yet" },
};

/** Branch narratives carry a bare score with no status string, so derive one. */
export const healthToneForScore = (score: number) =>
  score >= 70 ? "emerald" : score >= 50 ? "amber" : "red";

export const CONFIDENCE_STYLES: Record<string, string> = {
  high: "text-emerald-700",
  medium: "text-amber-700",
  low: "text-gray-500",
};

/** Canned conversational questions the Ask AI tab offers — each maps 1:1 to a Conversational Finance API endpoint (spec section 9's own example question set). */
export const ASK_QUESTIONS = [
  { key: "why-profit-changed", label: "Why did profit change?", needsPercentage: false },
  { key: "best-performing-branch", label: "Which branch performed best?", needsPercentage: false },
  { key: "why-food-cost-changing", label: "Why is Food Cost changing?", needsPercentage: false },
  { key: "best-roi-investments", label: "What investments have the best ROI?", needsPercentage: false },
  { key: "what-if-sales-increase", label: "What happens if sales increase by X%?", needsPercentage: true },
  { key: "kpis-needing-attention", label: "Which KPIs need immediate attention?", needsPercentage: false },
];
