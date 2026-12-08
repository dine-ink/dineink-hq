// Display constants and shared types for the Labor & Capacity page. Mirrors
// dineink-backend's modules/labor types — a rendering vocabulary only. Every
// number shown on this page is computed by labor.formulas.ts on the server;
// nothing here recalculates a requirement, a shortfall, or a verdict.

export const CONFIDENCE_STYLES: Record<string, { bg: string; text: string; border: string; dot: string }> = {
  high: { bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-200", dot: "bg-emerald-500" },
  medium: { bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200", dot: "bg-amber-500" },
  low: { bg: "bg-red-50", text: "text-red-700", border: "border-red-200", dot: "bg-red-500" },
};

/** Mirrors labor.formulas.ts's StationConstraint. */
export type StationConstraint = "EQUIPMENT_BOUND" | "LABOR_SHORT" | "UNSKILLED" | "BALANCED" | "IDLE";

// `dot` + `text` are the house rendering: a 2×2 square of colour beside a
// coloured label, so a table of twenty stations reads as one table rather than
// twenty tinted blocks. `chip` is the older filled-pill spelling and is kept
// because the other Labor tabs are free to reach for it; adding fields is
// always safer here than reshaping a map five files import.
export const CONSTRAINT_STYLES: Record<
  StationConstraint,
  { label: string; chip: string; dot: string; text: string; bar: string; help: string }
> = {
  EQUIPMENT_BOUND: {
    label: "Equipment bound",
    chip: "bg-red-50 text-red-700 border-red-200",
    dot: "bg-red-600",
    text: "text-red-700",
    bar: "#dc2626",
    help: "The station itself cannot produce any faster. Adding staff here will not raise output.",
  },
  LABOR_SHORT: {
    label: "Short of staff",
    chip: "bg-amber-50 text-amber-700 border-amber-200",
    dot: "bg-amber-500",
    text: "text-amber-700",
    bar: "#f59e0b",
    help: "The work is there and the equipment can keep up — there just aren't enough hands.",
  },
  UNSKILLED: {
    label: "Nobody trained",
    chip: "bg-violet-50 text-violet-700 border-violet-200",
    dot: "bg-violet-600",
    text: "text-violet-700",
    bar: "#7c3aed",
    help: "This station needs staffing, but nobody on the roster is marked able to work it.",
  },
  BALANCED: {
    label: "Balanced",
    chip: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-600",
    text: "text-emerald-700",
    bar: "#059669",
    help: "Staffing and throughput both keep up with the forecast workload.",
  },
  IDLE: {
    label: "No workload",
    chip: "bg-gray-100 text-gray-500 border-gray-200",
    dot: "bg-gray-300",
    text: "text-gray-500",
    bar: "#9ca3af",
    help: "No forecast demand passes through this station in the selected window.",
  },
};

/** Mirrors labor.formulas.ts's CapacityVerdict. */
export type CapacityVerdict =
  | "NOT_CONFIGURED"
  | "INVEST_IN_EQUIPMENT"
  | "HIRE_STAFF"
  | "REALLOCATE_STAFF"
  | "TRAIN_STAFF"
  | "ADD_SEATING"
  | "BALANCED";

// As with CONSTRAINT_STYLES: `dot` + `text` are what the plan renders now, and
// `card`/`icon` stay for any consumer still drawing the filled verdict card.
export const VERDICT_STYLES: Record<
  CapacityVerdict,
  {
    label: string;
    tone: "danger" | "warning" | "info" | "success" | "secondary";
    card: string;
    dot: string;
    text: string;
    icon: string;
  }
> = {
  // Deliberately NOT styled like the success verdict. "Can't tell yet" and
  // "you're fine" must never look alike — an unconfigured kitchen showing a
  // green all-clear is the worst thing this page could say. Grey, not emerald,
  // carries that apart once the fill is gone and only the dot is left.
  NOT_CONFIGURED: {
    label: "Not enough setup to judge",
    tone: "warning",
    card: "border-gray-300 bg-gray-50",
    dot: "bg-gray-400",
    text: "text-gray-700",
    icon: "⚙️",
  },
  INVEST_IN_EQUIPMENT: {
    label: "Buy / add equipment",
    tone: "danger",
    card: "border-red-200 bg-red-50/60",
    dot: "bg-red-600",
    text: "text-red-700",
    icon: "🔧",
  },
  HIRE_STAFF: {
    label: "Hire staff",
    tone: "warning",
    card: "border-amber-200 bg-amber-50/60",
    dot: "bg-amber-500",
    text: "text-amber-700",
    icon: "🧑‍🍳",
  },
  REALLOCATE_STAFF: {
    label: "Move people around",
    tone: "info",
    card: "border-blue-200 bg-blue-50/60",
    dot: "bg-blue-600",
    text: "text-blue-700",
    icon: "🔀",
  },
  TRAIN_STAFF: {
    label: "Train staff",
    tone: "secondary",
    card: "border-violet-200 bg-violet-50/60",
    dot: "bg-violet-600",
    text: "text-violet-700",
    icon: "🎓",
  },
  ADD_SEATING: {
    label: "Add seating / tables",
    tone: "info",
    card: "border-blue-200 bg-blue-50/60",
    dot: "bg-blue-600",
    text: "text-blue-700",
    icon: "🪑",
  },
  BALANCED: {
    label: "No action needed",
    tone: "success",
    card: "border-emerald-200 bg-emerald-50/60",
    dot: "bg-emerald-600",
    text: "text-emerald-700",
    icon: "✅",
  },
};

/** Common service windows, so a manager isn't typing hour numbers. */
export const WINDOW_PRESETS = [
  { key: "lunch", label: "Lunch (12–3 PM)", fromHour: 12, toHour: 14 },
  { key: "evening", label: "Evening (6–10 PM)", fromHour: 18, toHour: 21 },
  { key: "dinnerPeak", label: "Dinner peak (7–9 PM)", fromHour: 19, toHour: 20 },
  { key: "allDay", label: "All day (8 AM–11 PM)", fromHour: 8, toHour: 22 },
];

export const PLAN_WINDOW_OPTIONS = [
  { key: 15, label: "15 min (staff the sharpest burst)" },
  { key: 30, label: "30 min" },
  { key: 60, label: "60 min (recommended)" },
  { key: 90, label: "90 min (staff the sustained average)" },
];

export const BASIS_OPTIONS = [
  { key: "FORECAST", label: "Forecast trend" },
  { key: "HISTORICAL", label: "Historical average" },
];

export const PROFICIENCY_LABELS: Record<number, string> = {
  1: "Trainee",
  2: "Basic",
  3: "Competent",
  4: "Strong",
  5: "Expert",
};

export const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => ({
  key: h,
  label: h === 0 ? "12 AM" : h < 12 ? `${h} AM` : h === 12 ? "12 PM" : `${h - 12} PM`,
}));

/*
 * CHART_CARD lived here — a rounded, shadowed card shell every tab wrapped its
 * tables in. All six now use Panel from dashboardUi instead, which carries the
 * header strip too, so the constant had no callers left. Dashboard.tsx has its
 * own separate copy under the same name; this was not it.
 */
export const TICK = { fontSize: 10, fill: "#6b7280" };

/**
 * The dense filter control. These tabs put six of these in one row, so the
 * difference between py-2 and py-1 is a whole row of page height.
 */
export const DENSE_CONTROL =
  "rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-700 outline-none focus:border-[#b10000]";

export const fmtFte = (n: number | null | undefined) =>
  n == null ? "—" : (Math.round(n * 100) / 100).toFixed(2);

export const fmtMinutes = (n: number | null | undefined) =>
  n == null ? "—" : `${Math.round(n)}m`;

export const fmtInr = (n: number | null | undefined) =>
  n == null ? "—" : `₹${Math.round(n).toLocaleString("en-IN")}`;

/**
 * Lookups that survive a vocabulary the server knows and this file does not.
 *
 * The three maps above are keyed by unions mirrored by hand from
 * labor.formulas.ts. A constraint or verdict added there ships to this page
 * before anyone updates this file, and the call sites dereferenced the result
 * directly — `CONSTRAINT_STYLES[s.constraint].bar` — so one unrecognised
 * string threw "Cannot read properties of undefined" during render and took
 * the whole tab down with it. A staffing screen going blank because the
 * backend learned a new word is a poor trade for a colour.
 *
 * The fallbacks are deliberately the neutral ends of each scale: an unknown
 * constraint reads as IDLE (grey, "no workload") and an unknown verdict as
 * BALANCED, so a new category is under-stated rather than mis-stated. The
 * label still comes from the map, so the row shows the fallback's wording —
 * which is the cue that this file needs updating.
 */
export const constraintStyle = (constraint: string | null | undefined) =>
  CONSTRAINT_STYLES[constraint as StationConstraint] ?? CONSTRAINT_STYLES.IDLE;

export const verdictStyle = (verdict: string | null | undefined) =>
  VERDICT_STYLES[verdict as CapacityVerdict] ?? VERDICT_STYLES.BALANCED;

export const confidenceStyle = (confidence: string | null | undefined) =>
  CONFIDENCE_STYLES[confidence ?? ""] ?? CONFIDENCE_STYLES.low;
