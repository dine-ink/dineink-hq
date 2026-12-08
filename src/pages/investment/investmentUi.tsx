import type { ReactNode } from "react";
import { INVESTMENT_STATUSES, RISK_STYLES, STATUS_STYLES } from "./investmentCategories";

/** Project status as a dot plus a word. */
export function StatusLabel({ status }: { status: string }) {
  const style = STATUS_STYLES[status] || STATUS_STYLES.PLANNED;
  const label = INVESTMENT_STATUSES.find((s) => s.key === status)?.label || status;

  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${style.text}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} />
      {label}
    </span>
  );
}

/** Derived risk level, same treatment as status. */
export function RiskLabel({ risk }: { risk: "low" | "medium" | "high" }) {
  const style = RISK_STYLES[risk];

  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${style.text}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} />
      {risk} risk
    </span>
  );
}

/**
 * One figure in a divided metric strip — the label above, the value below.
 * Used for the portfolio summary and a project's ROI/NPV/IRR/payback.
 */
export function Metric({
  label,
  value,
  hint,
  valueClass = "text-gray-900",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  valueClass?: string;
}) {
  return (
    <div className="px-3 py-2">
      <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">{label}</p>
      <p className={`mt-0.5 text-[16px] font-bold leading-tight tabular-nums ${valueClass}`}>
        {value}
      </p>
      {hint && <p className="text-[10px] text-gray-400">{hint}</p>}
    </div>
  );
}

/** Wrapper that turns a set of `Metric`s into one bordered, divided strip. */
export function MetricStrip({
  children,
  columns = 4,
}: {
  children: ReactNode;
  columns?: 3 | 4;
}) {
  const cols = columns === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4";
  return (
    <div
      className={`grid grid-cols-2 divide-x divide-y divide-gray-200 overflow-hidden border border-gray-200 bg-white lg:divide-y-0 ${cols}`}
    >
      {children}
    </div>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-500">
        {label}
      </span>
      {children}
    </label>
  );
}
