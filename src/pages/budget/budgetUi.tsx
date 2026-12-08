import type { ReactNode } from "react";
import { BUDGET_STATUS_STYLES, varianceStatusOf } from "./budgetCategories";

/** How a category is performing against its budget. */
export function VarianceStatusLabel({ status }: { status: string }) {
  const style = varianceStatusOf(status);
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${style.text}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} />
      {style.label}
    </span>
  );
}

/** A budget's own lifecycle — draft, published, archived. */
export function BudgetStatusLabel({ status }: { status: string }) {
  const style = BUDGET_STATUS_STYLES[status] || BUDGET_STATUS_STYLES.DRAFT;
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold capitalize ${style.text}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} />
      {String(status ?? "").toLowerCase()}
    </span>
  );
}

/**
 * Achievement against budget as a bar. 100% is the target rather than the
 * maximum, so the track is scaled to 150% and the target sits at two thirds —
 * overshooting is visible instead of pinned to the end.
 */
export function AchievementBar({ percentage }: { percentage: number | null | undefined }) {
  if (percentage == null) return <div className="h-1.5" />;

  const capped = Math.max(0, Math.min(percentage, 150));
  const tone =
    percentage >= 100 ? "bg-emerald-600" : percentage >= 90 ? "bg-amber-500" : "bg-red-600";

  return (
    <div className="relative h-1.5 w-full overflow-hidden bg-gray-100">
      <span className={`absolute inset-y-0 left-0 ${tone}`} style={{ width: `${(capped / 150) * 100}%` }} />
      {/* The 100% mark, so "at budget" is a position and not just a number. */}
      <span className="absolute inset-y-0 left-2/3 w-px bg-gray-400" />
    </div>
  );
}

/** A labelled form control. */
export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-gray-500">
        {label}
        {hint}
      </span>
      {children}
    </label>
  );
}

/**
 * A number input carrying its unit as an adornment — ₹ ahead of a currency,
 * % behind a percentage — so the figure itself stays unambiguous.
 */
export function UnitInput({
  unit,
  ...props
}: { unit: "currency" | "percentage" | "count" } & React.InputHTMLAttributes<HTMLInputElement>) {
  const pad = unit === "currency" ? "pl-6 pr-2" : unit === "percentage" ? "pl-2 pr-6" : "px-2";

  return (
    <div className="relative">
      {unit === "currency" && (
        <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-gray-400">
          ₹
        </span>
      )}
      <input
        type="number"
        {...props}
        className={`w-full rounded-md border border-gray-200 bg-white py-1.5 text-[12px] text-gray-900 outline-none transition focus:border-[#b10000] disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400 ${pad}`}
      />
      {unit === "percentage" && (
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-gray-400">
          %
        </span>
      )}
    </div>
  );
}
