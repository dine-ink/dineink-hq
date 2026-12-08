import type { ReactNode } from "react";
import { fmtSignedPercentage, SCENARIO_TYPE_STYLES } from "./scenarioCategories";
import { TrendIcon } from "@/utils/kpiDisplay";
import { trendStyle } from "@/utils/kpiStyles";

/** Scenario type as a dot plus a word. */
export function ScenarioTypeLabel({ type }: { type: string }) {
  const style = SCENARIO_TYPE_STYLES[type] || SCENARIO_TYPE_STYLES.CUSTOM;
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold capitalize ${style.text}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} />
      {String(type ?? "").toLowerCase()}
    </span>
  );
}

export function ActiveLabel({ isActive }: { isActive: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${isActive ? "text-emerald-700" : "text-gray-500"}`}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${isActive ? "bg-emerald-600" : "bg-gray-400"}`} />
      {isActive ? "Active" : "Archived"}
    </span>
  );
}

/** Direction arrow plus the signed variance, coloured by whether the move is good for this KPI. */
export function VarianceDelta({
  direction,
  higherIsBetter,
  variancePercentage,
}: {
  direction: string | null;
  higherIsBetter: boolean;
  variancePercentage: number | null | undefined;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums ${trendStyle(direction, higherIsBetter)}`}
    >
      <TrendIcon direction={direction} />
      {fmtSignedPercentage(variancePercentage)}
    </span>
  );
}

/**
 * A variance rendered as a bar either side of a centre line, so a column of
 * KPIs can be compared at a glance. Clamped at ±50% — beyond that the exact
 * length stops mattering and the number beside it carries the detail.
 */
export function VarianceBar({ variancePercentage }: { variancePercentage: number | null | undefined }) {
  if (variancePercentage == null) return <div className="h-1.5" />;

  const magnitude = Math.min(Math.abs(variancePercentage), 50) / 50;
  const positive = variancePercentage >= 0;

  return (
    <div className="relative h-1.5 w-full overflow-hidden bg-gray-100">
      <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-gray-300" />
      <span
        className={`absolute inset-y-0 ${positive ? "bg-emerald-500" : "bg-red-500"}`}
        style={{
          width: `${magnitude * 50}%`,
          left: positive ? "50%" : undefined,
          right: positive ? undefined : "50%",
        }}
      />
    </div>
  );
}

/** A labelled form control, with an optional trailing action (the per-field Reset). */
export function Field({
  label,
  action,
  children,
}: {
  label: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <label className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
          {label}
        </label>
        {action}
      </div>
      {children}
    </div>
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
  const pad =
    unit === "currency" ? "pl-6 pr-2" : unit === "percentage" ? "pl-2 pr-6" : "px-2";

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
