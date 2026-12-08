import { describe, expect, it, vi } from "vitest";
import { compactNumber, rupeeTick, tickFormatter, tooltipFormatter } from "./chartFormatters";

/**
 * The point of the adapter is not to satisfy the compiler — a cast would have
 * done that. It is that Recharts really does hand a formatter a string for a
 * value that arrived from the API as `"1234.5"`, and `(v: number) =>
 * v.toFixed(1)` throws on one. These cover the shapes that actually arrive.
 */

describe("tooltipFormatter", () => {
  const format = tooltipFormatter((v) => `₹${v.toFixed(2)}`);
  // Recharts passes (value, name, item, index, payload); only the first two
  // matter here, and the rest are irrelevant to the conversion.
  const call = (value: unknown, name: unknown = "Revenue") =>
    (format as unknown as (v: unknown, n: unknown) => unknown)(value, name);

  it("passes a number straight through", () => {
    expect(call(1234.5)).toBe("₹1234.50");
  });

  it("converts a numeric string — the case that used to throw", () => {
    expect(call("1234.5")).toBe("₹1234.50");
  });

  it("takes the first entry of a range tuple", () => {
    // An area/bar with a [min, max] value arrives as a tuple.
    expect(call([10, 90])).toBe("₹10.00");
  });

  it("falls back to 0 rather than NaN for a non-numeric value", () => {
    // "₹NaN" reads as a broken app; "₹0.00" reads as a wrong number. Neither is
    // right, but only one is legible to the person looking at it.
    expect(call("n/a")).toBe("₹0.00");
    expect(call(null)).toBe("₹0.00");
    expect(call(undefined)).toBe("₹0.00");
    expect(call({})).toBe("₹0.00");
  });

  it("guards against non-finite numbers", () => {
    expect(call(Infinity)).toBe("₹0.00");
    expect(call(NaN)).toBe("₹0.00");
  });

  it("passes the series name through for formatters that switch on it", () => {
    const byName = tooltipFormatter((v, name) =>
      name === "Revenue" ? `₹${v}` : `${v} orders`,
    ) as unknown as (v: unknown, n: unknown) => unknown;

    expect(byName(12, "Revenue")).toBe("₹12");
    expect(byName(12, "Orders")).toBe("12 orders");
  });

  it("gives a missing name to the callback as an empty string, not null", () => {
    const spy = vi.fn(() => "x");
    const f = tooltipFormatter(spy) as unknown as (v: unknown, n: unknown) => unknown;
    f(1, null);
    expect(spy).toHaveBeenCalledWith(1, "");
  });

  it("supports the [value, name] pair form used to relabel a series", () => {
    const pair = tooltipFormatter((v) => [`₹${v}`, "Revenue Required"]) as unknown as (
      v: unknown,
      n: unknown,
    ) => unknown;
    expect(pair(500, "required")).toEqual(["₹500", "Revenue Required"]);
  });
});

describe("tickFormatter", () => {
  it("applies the same conversion to axis ticks", () => {
    const format = tickFormatter((v) => `${(v / 1000).toFixed(1)}k`);
    expect(format(2500)).toBe("2.5k");
    expect(format("2500")).toBe("2.5k");
    expect(format("oops")).toBe("0.0k");
  });
});

/**
 * Reachable only from here. Under jsdom the `ResizeObserver` stub in
 * src/test/setupTests.ts never fires, so a ResponsiveContainer measures 0×0 and
 * recharts renders no tick nodes at all — a formatter left inside a chart
 * component has no test that can call it, and "₹NaN" on an axis ships.
 */
describe("rupeeTick", () => {
  it("abbreviates lakhs to one decimal", () => {
    expect(rupeeTick(125000)).toBe("₹1.3L");
    expect(rupeeTick(671895)).toBe("₹6.7L");
  });

  it("abbreviates thousands to whole units", () => {
    // Whole, not one decimal: "₹45k" and "₹45.0k" cost the same information and
    // different width, and the axis is the narrow place.
    expect(rupeeTick(45000)).toBe("₹45k");
    expect(rupeeTick(1500)).toBe("₹2k");
  });

  it("prints plain rupees below a thousand", () => {
    expect(rupeeTick(120)).toBe("₹120");
    expect(rupeeTick(999)).toBe("₹999");
  });

  it("switches at the thresholds themselves, not one above them", () => {
    expect(rupeeTick(999.99)).toBe("₹999.99");
    expect(rupeeTick(1000)).toBe("₹1k");
    expect(rupeeTick(99999)).toBe("₹100k");
    expect(rupeeTick(100000)).toBe("₹1.0L");
  });

  it("prints zero as a real ₹0", () => {
    // A margin axis crosses zero and the tick there is a fact, not an absence —
    // blanking it or dashing it would read as missing data.
    expect(rupeeTick(0)).toBe("₹0");
    expect(rupeeTick("0")).toBe("₹0");
  });

  it("carries a negative through every arm, sign after the symbol", () => {
    // A loss-making dish sits below the axis, so negatives are real ticks and
    // not an edge case. The minus lands inside — "₹-250", not "-₹250" — because
    // the sign comes from the number; pinned here so a rewrite has to be a
    // deliberate change to the axis rather than an accident.
    expect(rupeeTick(-250)).toBe("₹-250");
    expect(rupeeTick(-45000)).toBe("₹-45k");
    expect(rupeeTick(-125000)).toBe("₹-1.3L");
  });

  it("trims the float a computed domain hands back", () => {
    // Recharts derives ticks by division, so a domain of [0, 350] can produce
    // 87.50000000000001. Two decimals, then Number() to drop a trailing ".00".
    expect(rupeeTick(87.50000000000001)).toBe("₹87.5");
    expect(rupeeTick(110.004)).toBe("₹110");
  });

  it("reads a numeric value that arrived as a string", () => {
    expect(rupeeTick("1500")).toBe("₹2k");
    expect(rupeeTick("120.5")).toBe("₹120.5");
  });

  it("returns the empty string for a non-finite or absent value", () => {
    // Empty rather than "—": a dash alone beside an axis reads as a tick label.
    // The point of the guard is that none of these become "₹NaN".
    for (const value of [NaN, Infinity, -Infinity, null, undefined, "", "   ", "n/a", {}, []]) {
      expect(rupeeTick(value)).toBe("");
    }
  });
});

/**
 * This body was declared four times, character for character, across
 * CashSessions, BudgetCharts, CashFlowPredictor and ExecutiveCharts. All four
 * ended in `String(v)`, so a computed axis domain handing back
 * 87.50000000000001 printed every digit of it along the axis.
 */
describe("compactNumber", () => {
  it("abbreviates lakhs and thousands without a currency symbol", () => {
    expect(compactNumber(671895)).toBe("6.7L");
    expect(compactNumber(45000)).toBe("45k");
    expect(compactNumber(120)).toBe("120");
  });

  it("switches arms exactly on the boundaries", () => {
    expect(compactNumber(999.99)).toBe("999.99");
    expect(compactNumber(1000)).toBe("1k");
    expect(compactNumber(99999)).toBe("100k");
    expect(compactNumber(100000)).toBe("1.0L");
  });

  it("trims the float a computed domain hands back", () => {
    // The regression the four copies shared.
    expect(compactNumber(87.50000000000001)).toBe("87.5");
    expect(compactNumber(110.004)).toBe("110");
  });

  it("keeps a real zero", () => {
    expect(compactNumber(0)).toBe("0");
    expect(compactNumber("0")).toBe("0");
  });

  it("abbreviates negatives through every arm", () => {
    expect(compactNumber(-125000)).toBe("-1.3L");
    expect(compactNumber(-45000)).toBe("-45k");
    expect(compactNumber(-120)).toBe("-120");
  });

  it("gives an empty tick rather than NaN for anything unparseable", () => {
    for (const bad of [NaN, Infinity, -Infinity, null, undefined, "", "   ", "n/a", {}, []]) {
      expect(compactNumber(bad)).toBe("");
    }
  });

  it("carries no rupee sign — that is what rupeeTick is for", () => {
    // Folding the two together would put a ₹ on five axes that have none.
    expect(compactNumber(45000)).not.toContain("₹");
    expect(rupeeTick(45000)).toContain("₹");
  });
});
