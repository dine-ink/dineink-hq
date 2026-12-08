import { Link } from "react-router-dom";
import { fmtCategoryValue } from "./aiCategories";

/** A supporting metric on an insight or answer, formatted through the shared budget formatter. */
export function MetricChip({ metric }: { metric: any }) {
  const value = metric.unit
    ? fmtCategoryValue(typeof metric.value === "number" ? metric.value : null, metric.unit)
    : String(metric.value ?? "—");

  return (
    <span className="inline-flex items-baseline gap-1 rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5">
      <span className="text-[10px] font-medium text-gray-500">{metric.label}</span>
      <span className="text-[11px] font-bold tabular-nums text-gray-900">{value}</span>
    </span>
  );
}

const prettyScreen = (path: string) =>
  path
    .replace("/dashboard/", "")
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * `relatedScreens` were plain `<a href>`, which in a SPA throws away the store
 * and reloads the whole app just to cross-link to another dashboard tab.
 */
export function ScreenLink({ to }: { to: string }) {
  return (
    <Link
      to={to}
      className="text-[10px] font-semibold text-gray-500 underline decoration-gray-300 underline-offset-2 transition hover:text-[#b10000] hover:decoration-[#b10000]"
    >
      {prettyScreen(to)}
    </Link>
  );
}
