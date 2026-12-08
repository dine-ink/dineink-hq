import type { ComponentProps, ReactNode } from "react";
import type { Tooltip } from "recharts";

/**
 * Recharts tooltip formatters.
 *
 * Recharts 3 types a Tooltip `formatter` as receiving `ValueType`, which is
 * `string | number | (string | number)[]` — not `number`. Every chart in this
 * app was written as `formatter={(v: number) => …}`, which TypeScript accepts
 * only while `strict` is off. Under strict it is 20-odd identical errors.
 *
 * The fix is one adapter rather than a cast at each call site. A cast would
 * silence the compiler while leaving the actual hazard in place: when Recharts
 * hands a formatter a string — which it does for a categorical axis, or for a
 * value that arrived from the API as `"1234.5"` — `(v: number) => v.toFixed(1)`
 * throws at runtime. Converting here means every chart handles that case the
 * same way instead of each one not handling it.
 */

/**
 * Derived from the component rather than written as `Formatter<number, string>`.
 *
 * `<Tooltip>` used without explicit generics resolves to
 * `Formatter<ValueType, NameType>`, and a formatter narrowed to `number` is not
 * assignable to it — so hand-writing the generics reproduces the original error
 * one level further out. `ComponentProps<typeof Tooltip>` is whatever the JSX
 * actually accepts, and stays correct if Recharts changes its defaults again.
 */
type TooltipFormatter = NonNullable<ComponentProps<typeof Tooltip>["formatter"]>;

/**
 * What Recharts lets a formatter return: a node, or a `[value, name]` pair that
 * replaces both halves of the tooltip row. Derived rather than restated, so the
 * pair form keeps working — several charts rely on it to relabel a series.
 */
type TooltipFormatterResult = ReturnType<TooltipFormatter>;

/**
 * Recharts' `ValueType` as a number.
 *
 * Falls back to 0 rather than producing NaN: a tooltip is a read-only
 * annotation, and "₹0" beside a bar is a visibly wrong number someone reports,
 * whereas "₹NaN" is a bug report about the app being broken. Neither is
 * correct, but only one is legible.
 */
const toNumber = (value: unknown): number => {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  // A range series (e.g. an area with [min, max]) arrives as a tuple; the first
  // entry is the one a single-value formatter is written against.
  if (Array.isArray(value)) return toNumber(value[0]);
  return 0;
};

/**
 * Wraps a numeric formatter so it satisfies Recharts' signature.
 *
 *   <Tooltip formatter={tooltipFormatter((v) => fmtCurrency(v))} />
 *
 * The `name` argument is passed through for the formatters that switch on the
 * series name; single-argument callbacks simply ignore it.
 */
export const tooltipFormatter =
  (format: (value: number, name: string) => TooltipFormatterResult): TooltipFormatter =>
  (value, name) =>
    format(toNumber(value), name == null ? "" : String(name));

/**
 * The same conversion for axis ticks. `tickFormatter` is typed more loosely
 * than `formatter`, so this exists for symmetry — a chart should not format its
 * axis and its tooltip through two different code paths.
 */
export const tickFormatter =
  (format: (value: number) => string) =>
  (value: unknown): string =>
    format(toNumber(value));

/**
 * The same parse as `toNumber`, but "no number" stays absent instead of
 * becoming 0.
 *
 * `toNumber`'s fallback is right for a tooltip, where the row exists and needs
 * something legible in it. It is wrong for an axis tick, where the choice is
 * between printing a label and printing none — inventing a "₹0" tick puts a
 * figure on the axis that no data supports. An empty or blank string is absent
 * for the same reason: `Number("")` is 0, which would quietly invent one.
 */
const toFiniteNumber = (value: unknown): number | null => {
  // NaN and ±Infinity are "no number" too, not values to print.
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

/**
 * Rupee axis ticks, abbreviated: `₹1.2L` / `₹45k` / `₹120`.
 *
 * A rupee axis cannot use recharts' `unit`, which is *appended* — an axis given
 * `unit="₹"` reads "100₹". (`unit="%"` is correct for the same reason this is
 * wrong: a percent sign belongs after the number, a rupee sign before it.)
 * There is no prefix form, so the sign has to come from a `tickFormatter`.
 *
 * Deliberately not a grouped two-decimal `money()`: those are right in a table
 * cell and wrong on an axis, which is a few characters wide — "₹1,25,000" does
 * not fit where "₹1.2L" does. A two- or three-figure number falls through to
 * the last arm and reads "₹110".
 */
export const rupeeTick = (value: unknown): string => {
  const n = toFiniteNumber(value);
  // An axis only ever gets ticks recharts computed off the domain, so this arm
  // is unreachable in practice. Empty rather than the "—" a table prints: a
  // dash sitting alone beside an axis reads as a tick label, not as an absence.
  if (n === null) return "";
  const abs = Math.abs(n);
  if (abs >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `₹${(n / 1000).toFixed(0)}k`;
  // Ticks land on round numbers, but a computed domain can hand back
  // 87.50000000000001 — the same float a table's two-decimal rule exists for.
  return `₹${Number(n.toFixed(2))}`;
};

/**
 * The same abbreviation without the rupee sign: `1.2L` / `45k` / `120`.
 *
 * This body existed four times, character for character — CashSessions,
 * BudgetCharts, CashFlowPredictor and ExecutiveCharts each declared their own
 * `shortCurrency`/`tickFormatter` local. All four ended in `String(v)` rather
 * than a two-decimal trim, so a computed domain handing back 87.50000000000001
 * printed it in full along the axis.
 *
 * Kept separate from `rupeeTick` rather than merged with a flag: those four
 * axes carry no currency symbol today, and adding one is a visual change to
 * five charts, not a refactor.
 */
export const compactNumber = (value: unknown): string => {
  const n = toFiniteNumber(value);
  if (n === null) return "";
  const abs = Math.abs(n);
  if (abs >= 100000) return `${(n / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${(n / 1000).toFixed(0)}k`;
  return String(Number(n.toFixed(2)));
};
