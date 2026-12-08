import { afterEach, describe, expect, it, vi } from "vitest";
import { Provider } from "react-redux";
import { render, screen, within } from "@testing-library/react";
import MenuEngineeringMatrixTab, { MatrixTooltip } from "./MenuEngineeringMatrixTab";
import { authenticatedState, makeTestStore } from "@/test/test-utils";

/**
 * These pin the tab against a partial payload rather than against its numbers.
 *
 * The table used to print four of its five numeric columns raw and the fifth as
 * `item.cost.toFixed(2)`. A row without a cost therefore threw during render,
 * and a render-time throw takes the whole tab down — one missing field on one
 * dish, and the operator sees a blank page instead of a blank cell. `summary`
 * had the same shape: it was dereferenced three levels deep while only `items`
 * was ever checked.
 *
 * So each case here feeds the tab something a real response has been known to
 * be missing and asserts the tab is still on screen, with an em-dash where the
 * figure would have been. The last case is the other half of the contract: a
 * genuine 0 is an answer, not an absence, and must never print as a dash —
 * which is what a `|| "—"` fallback would have done.
 */

const DOSA = {
  id: 11,
  name: "Masala Dosa",
  category: "South Indian",
  classification: "STAR",
  quantitySold: 40,
  popularityShare: 55,
  price: 180,
  cost: 68.5,
  margin: 111.5,
  marginPct: 62,
};

const SUMMARY = {
  star: 1,
  plowhorse: 0,
  puzzle: 0,
  dog: 0,
  avgMargin: 62,
  popularityThresholdPct: 25,
};

const renderTab = (data: unknown) => {
  // A real Response, not a `{ json }` stand-in: fetchBaseQuery clones the
  // response and reads its headers, and a plain object makes the query reject —
  // which renders the empty state and would pass these tests while proving
  // nothing.
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ success: true, data }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    ),
  );
  render(
    <Provider store={makeTestStore(authenticatedState())}>
      <MenuEngineeringMatrixTab />
    </Provider>,
  );
};

/**
 * Waits for the loaded tab, then hands back the dish table's `<tr>`.
 *
 * Anchored on a dish name rather than on "Popularity vs. Margin": the loading
 * skeleton is that same panel with that same title, so waiting on the title
 * resolves while the query is still in flight. `findAll`, because
 * MobileTableCards renders every row twice — once as the table, once as a card.
 */
const findRowFor = async (name: string): Promise<HTMLElement> => {
  await screen.findAllByText(name);
  return rowFor(name);
};

/** The dish table's `<tr>` for a given dish. */
const rowFor = (name: string): HTMLElement => {
  const row = screen
    .getAllByRole("row")
    .find((r) => r.textContent?.includes(name));
  if (!row) throw new Error(`no table row for "${name}"`);
  return row;
};

// Cells are asserted by column index rather than by text, because every
// classification badge ("⭐ Star — protect it") carries an em-dash of its own —
// a row-level "does it contain —" check would pass on any row at all.
const COL = { price: 2, cost: 3, margin: 4, qtySold: 5, popularity: 6 };
const cell = (row: HTMLElement, index: number) =>
  within(row).getAllByRole("cell")[index];

/** The Quadrant Mix figure under a given label. */
const tally = (label: string) =>
  screen.getByText(label).nextElementSibling as HTMLElement;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("MenuEngineeringMatrixTab — partial payloads", () => {
  it("renders a dash for a row with no cost instead of taking the tab down", async () => {
    const { cost: _cost, ...noCost } = DOSA;
    renderTab({
      items: [
        { ...noCost, id: 12, name: "Filter Coffee", category: "Beverages", quantitySold: 10 },
        DOSA,
      ],
      summary: SUMMARY,
    });

    // The tab itself is still mounted, rows and all.
    const coffee = await findRowFor("Filter Coffee");
    expect(screen.getByText("Popularity vs. Margin")).toBeInTheDocument();
    expect(cell(coffee, COL.cost)).toHaveTextContent("—");
    expect(cell(coffee, COL.cost)).not.toHaveTextContent(/NaN|undefined/);

    // The complete row is unaffected, and rounds to the same two places.
    const dosa = rowFor("Masala Dosa");
    expect(cell(dosa, COL.cost)).toHaveTextContent("₹68.50");
    expect(cell(dosa, COL.margin)).toHaveTextContent("₹111.50");
  });

  it("keeps the tab mounted when the payload has items but no summary", async () => {
    renderTab({ items: [DOSA] });

    // The rows still render; only the summary-derived figures are unknown.
    expect(await findRowFor("Masala Dosa")).toBeInTheDocument();
    expect(screen.getByText("Popularity vs. Margin")).toBeInTheDocument();
    expect(tally("Stars")).toHaveTextContent("—");
    expect(tally("Dogs")).toHaveTextContent("—");
    expect(screen.queryByText(/NaN|undefined/)).toBeNull();
  });

  it("prints a genuine zero as 0, not as a dash", async () => {
    renderTab({
      items: [
        {
          ...DOSA,
          id: 13,
          name: "Complimentary Water",
          classification: "DOG",
          cost: 0,
          quantitySold: 0,
          popularityShare: 0,
          marginPct: 0,
        },
      ],
      // A zero quadrant count is a real count of zero dishes.
      summary: { ...SUMMARY, star: 0 },
    });

    const row = await findRowFor("Complimentary Water");
    expect(cell(row, COL.cost)).toHaveTextContent("₹0.00");
    expect(cell(row, COL.cost)).not.toHaveTextContent("—");
    expect(cell(row, COL.qtySold).textContent).toBe("0");
    expect(cell(row, COL.popularity)).toHaveTextContent("0.0%");
    expect(cell(row, COL.popularity)).not.toHaveTextContent("—");

    expect(tally("Stars").textContent).toBe("0");
  });
});

/**
 * The chart's tooltip, rendered on its own.
 *
 * It cannot be reached through the tab: ResponsiveContainer measures its box
 * with ResizeObserver, which setupTests stubs to a class that never calls back,
 * so under jsdom the chart is 0×0, recharts logs "The width(0) and height(0) of
 * chart should be greater than 0" and renders no surface at all — no dots to
 * hover, no axis, nothing. Hence MatrixTooltip being a component of its own:
 * rendered directly it is the same markup the chart shows on hover.
 *
 * The Y axis has no equivalent route. Its `tickFormatter` only ever runs inside
 * that same never-laid-out chart, and the formatter can't be exported for a
 * direct test either — react-refresh/only-export-components makes a
 * non-component export from a component file a lint error. So the tick format
 * is unasserted here, deliberately, rather than pinned by a test that renders
 * an empty chart and proves nothing.
 */
describe("MenuEngineeringMatrixTab — chart tooltip", () => {
  it("renders nothing when there is nothing hovered", () => {
    const { container } = render(<MatrixTooltip active={false} payload={[{ payload: DOSA }]} />);
    expect(container).toBeEmptyDOMElement();

    const { container: noPayload } = render(<MatrixTooltip active payload={[]} />);
    expect(noPayload).toBeEmptyDOMElement();
  });

  it("names the dish and calls the margin per-unit", () => {
    render(<MatrixTooltip active payload={[{ payload: DOSA }]} />);

    // A dot carries no label, so the name only exists here.
    expect(screen.getByText("Masala Dosa")).toBeInTheDocument();
    // "/unit" is the one thing the dead `formatter` said that the live content
    // did not — the figure is per unit sold, not the dish's total margin.
    // The rupee sign leads, and the figure is the table's grouped two decimals
    // rather than the raw `₹${value}` the dead formatter would have printed.
    expect(screen.getByText(/Margin\/unit ₹111\.50 · 55\.0% of sales/)).toBeInTheDocument();
    expect(screen.getByText("40 sold")).toBeInTheDocument();
  });

  it("dashes figures the dish is missing without dashing a genuine zero", () => {
    const { margin: _margin, ...noMargin } = DOSA;
    render(<MatrixTooltip active payload={[{ payload: { ...noMargin, quantitySold: 0 } }]} />);

    expect(screen.getByText(/Margin\/unit — · 55\.0% of sales/)).toBeInTheDocument();
    expect(screen.queryByText(/NaN|undefined|₹NaN/)).toBeNull();
    // Sold none is an answer, not an absence.
    expect(screen.getByText("0 sold")).toBeInTheDocument();
  });
});
