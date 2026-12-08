import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Vendors from "./Vendors";
import {
  authenticatedState,
  jsonResponse,
  renderWithProviders,
  requestUrl,
} from "@/test/test-utils";

/**
 * Characterisation tests for the vendor ledger.
 *
 * This is the screen where money owed to suppliers is read and paid, so what is
 * pinned here is deliberately about *figures and writes*, not about markup: the
 * list and its two filters, the header total against the sum of the per-vendor
 * balances, the three requests a row drill-down fires, and the two ways the Add
 * Vendor modal can end.
 *
 * Every mock returns a real `Response` via `jsonResponse` and reads its body off
 * the real `Request`, never a `{ json }` stand-in: fetchBaseQuery calls
 * `response.clone()` and reads its headers, so a plain object makes every RTK
 * Query request reject — and reject *invisibly*, because this page renders its
 * empty state either way and every assertion below would then be proving
 * nothing about vendors at all.
 */

const VENDORS = [
  {
    id: 1,
    name: "Fresh Farms",
    phone: "9000000001",
    email: "farms@test.in",
    address: "12 Market Road",
    vendorType: "Produce",
  },
  {
    id: 2,
    name: "Dairy Direct",
    phone: "9000000002",
    email: "dairy@test.in",
    address: "5 Milk Lane",
    vendorType: "Dairy",
  },
  {
    id: 3,
    name: "Spice World",
    phone: "9000000003",
    email: "spice@test.in",
    address: "9 Clove Street",
    vendorType: "Produce",
  },
];

/** Two vendors owe something, one is clear. Sum: 20,000. */
const OUTSTANDING = [
  { id: 1, name: "Fresh Farms", outstanding: 12500 },
  { id: 2, name: "Dairy Direct", outstanding: 7500 },
  { id: 3, name: "Spice World", outstanding: 0 },
];

const PERFORMANCE = [
  {
    id: 1,
    name: "Fresh Farms",
    totalPurchaseValue: 450000,
    invoiceCount: 11,
    overdueAmount: 3300,
    overdueInvoiceCount: 1,
    priceTrend: "RISING",
    avgPriceChangePct: 4,
    lastInvoiceDate: "2026-02-10T00:00:00.000Z",
  },
];

const PAYMENTS = [
  {
    id: 501,
    amount: 4000,
    paymentDate: "2026-02-01T00:00:00.000Z",
    paymentMethod: "CASH",
    notes: "Advance",
  },
];

const INVOICES = [
  {
    id: 77,
    invoiceNumber: "INV-77",
    status: "PARTIAL",
    totalAmount: 10000,
    paidAmount: 2500,
    documentUrl: null,
  },
];

const VENDOR_INGREDIENTS = [
  {
    id: 900,
    name: "Tomatoes",
    category: "Produce",
    unit: "kg",
    purchasePrice: 40,
    pricePerUnit: 40,
  },
];

const PRICE_HISTORY = [
  {
    ingredientId: 900,
    ingredientName: "Tomatoes",
    currentPrice: 44,
    previousPrice: 40,
    changePercent: 10,
  },
];

type Call = { url: string; method: string; body: unknown };

interface StubOptions {
  vendors?: unknown[];
  priceHistory?: unknown[];
  /** URL fragments whose GET should reject with a 500. */
  failGet?: string[];
  /** Reject every non-GET with this body, at this status. */
  failWrites?: { status: number; body: unknown };
}

/**
 * Stubs fetch for the whole page and records every call. Reads come from the
 * fixtures above; writes are accepted so a save runs to completion and the page
 * re-seeds from the (unchanged) GETs exactly as it does in the app.
 */
function stubApi({
  vendors = VENDORS,
  priceHistory = PRICE_HISTORY,
  failGet = [],
  failWrites,
}: StubOptions = {}) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : null;
      const url = requestUrl(input);
      const method = (request?.method ?? init?.method ?? "GET").toUpperCase();
      let body: unknown = null;
      if (request && method !== "GET") {
        try {
          body = await request.clone().json();
        } catch {
          body = null;
        }
      }
      calls.push({ url, method, body });

      if (method !== "GET") {
        if (failWrites) return jsonResponse(failWrites.body, failWrites.status);
        return jsonResponse({ success: true, data: { id: 99 } });
      }

      if (failGet.some((fragment) => url.includes(fragment))) {
        return jsonResponse({ success: false, message: "Upstream is down" }, 500);
      }

      const data = url.includes("fetchVendors")
        ? vendors
        : url.includes("/outstanding/")
          ? OUTSTANDING
          : url.includes("/performance/")
            ? PERFORMANCE
            : url.includes("/payments")
              ? PAYMENTS
              : url.includes("/invoices")
                ? INVOICES
                : url.includes("/pricing-history")
                  ? priceHistory
                  : url.endsWith("/ingredients")
                    ? VENDOR_INGREDIENTS
                    : [];
      return jsonResponse({ success: true, data });
    }),
  );
  return calls;
}

async function renderVendors(options: StubOptions = {}) {
  const calls = stubApi(options);
  const view = renderWithProviders(<Vendors />, {
    preloadedState: authenticatedState(),
  });
  // The vendor table replaces a spinner that carries no text, and the
  // "N suppliers" line reads "0 suppliers" while the query is still in flight —
  // waiting on either of those returns before the vendors have arrived.
  await waitFor(() => expect(screen.getAllByRole("table").length).toBeGreaterThan(0));
  return { ...view, calls };
}

/**
 * The vendor list table. It is the first `<table>` on the page; the performance
 * table follows it, and MobileTableCards mirrors every row into a phone card, so
 * an unscoped `getByText` on a vendor name matches several nodes.
 */
const vendorTable = () => screen.getAllByRole("table")[0];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Vendors list", () => {
  it("renders every vendor with its contact details and balance", async () => {
    await renderVendors();

    const table = vendorTable();
    expect(within(table).getByText("Fresh Farms")).toBeInTheDocument();
    expect(within(table).getByText("Dairy Direct")).toBeInTheDocument();
    expect(within(table).getByText("Spice World")).toBeInTheDocument();
    expect(within(table).getByText("9000000001")).toBeInTheDocument();
    expect(within(table).getByText("farms@test.in")).toBeInTheDocument();
    expect(screen.getByText("3 suppliers")).toBeInTheDocument();

    // A vendor owing nothing reads "Clear" rather than ₹0.
    expect(within(table).getByText("Clear")).toBeInTheDocument();
  });

  it("filters the list by the search box", async () => {
    const user = userEvent.setup();
    await renderVendors();

    await user.type(screen.getByPlaceholderText("Search vendors..."), "Dairy");

    expect(screen.getByText("1 suppliers")).toBeInTheDocument();
    const table = vendorTable();
    expect(within(table).getByText("Dairy Direct")).toBeInTheDocument();
    expect(within(table).queryByText("Fresh Farms")).not.toBeInTheDocument();
  });

  it("matches a phone number as well as a name", async () => {
    const user = userEvent.setup();
    await renderVendors();

    await user.type(
      screen.getByPlaceholderText("Search vendors..."),
      "9000000003",
    );

    expect(screen.getByText("1 suppliers")).toBeInTheDocument();
    expect(within(vendorTable()).getByText("Spice World")).toBeInTheDocument();
  });

  it("says so when nothing matches", async () => {
    const user = userEvent.setup();
    await renderVendors();

    await user.type(screen.getByPlaceholderText("Search vendors..."), "zzz");

    expect(screen.getByText("0 suppliers")).toBeInTheDocument();
    expect(
      screen.getAllByText("No vendors match your search").length,
    ).toBeGreaterThan(0);
  });

  it("filters the list by vendor type, and back again with All", async () => {
    const user = userEvent.setup();
    await renderVendors();

    await user.click(screen.getByRole("button", { name: "Dairy" }));

    expect(screen.getByText("1 suppliers")).toBeInTheDocument();
    expect(within(vendorTable()).getByText("Dairy Direct")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "All" }));
    expect(screen.getByText("3 suppliers")).toBeInTheDocument();
  });
});

describe("Vendors outstanding figures", () => {
  it("shows a header total equal to the sum of the per-vendor balances", async () => {
    // The header figure and the balances panel below it are two readings of the
    // same ledger; if they ever disagree, one of them is lying about money.
    await renderVendors();

    const total = OUTSTANDING.reduce((sum, v) => sum + v.outstanding, 0);
    expect(total).toBe(20000);
    expect(
      screen.getByText(`₹${total.toLocaleString("en-IN")}`),
    ).toBeInTheDocument();

    // And each vendor's own share is on screen, unrounded.
    expect(screen.getAllByText(/₹12,500/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/₹7,500/).length).toBeGreaterThan(0);
  });

  it("lists only the vendors who owe something in the balances block", async () => {
    await renderVendors();

    expect(screen.getByText("Outstanding Balances")).toBeInTheDocument();
    // Spice World is clear, so it has a table row but no balance row: two Pay
    // controls, not three.
    expect(screen.getAllByRole("button", { name: "Pay" })).toHaveLength(2);
  });

  it("opens the payment modal for the vendor whose Pay button was pressed", async () => {
    const user = userEvent.setup();
    await renderVendors();

    await user.click(screen.getAllByRole("button", { name: "Pay" })[0]);

    expect(screen.getByText("Record Payment")).toBeInTheDocument();
    // The vendor name sits in a span beside the caption, so assert on the
    // caption's whole text rather than on a bare "Fresh Farms", which also
    // matches the table row behind the modal.
    expect(screen.getByText(/Paying to:/)).toHaveTextContent("Fresh Farms");
  });
});

describe("Vendors detail drill-down", () => {
  it("loads payments, invoices and ingredients when a vendor row is opened", async () => {
    const user = userEvent.setup();
    const { calls } = await renderVendors();

    await user.click(
      screen.getAllByRole("button", { name: "View details" })[0],
    );

    await waitFor(() =>
      expect(screen.getByText("INV-77")).toBeInTheDocument(),
    );
    expect(screen.getByText("Payments")).toBeInTheDocument();
    expect(screen.getByText("₹4,000")).toBeInTheDocument();
    expect(screen.getAllByText("Tomatoes").length).toBeGreaterThan(0);

    // All three drill-down endpoints, for the vendor in the first row.
    expect(calls.some((c) => c.url.endsWith("/api/vendors/1/payments"))).toBe(
      true,
    );
    expect(calls.some((c) => c.url.endsWith("/api/vendors/1/invoices"))).toBe(
      true,
    );
    expect(
      calls.some((c) =>
        c.url.endsWith("/api/ingredients/vendors/1/ingredients"),
      ),
    ).toBe(true);
  });

  it("shows the price history for a vendor", async () => {
    const user = userEvent.setup();
    await renderVendors();

    await user.click(screen.getAllByRole("button", { name: "Price history" })[0]);

    await waitFor(() =>
      expect(screen.getAllByText("Tomatoes").length).toBeGreaterThan(0),
    );
    expect(screen.getByText(/Price History/)).toBeInTheDocument();
    expect(screen.getAllByText(/10%/).length).toBeGreaterThan(0);
  });
});

describe("Vendors Add Vendor modal", () => {
  const openAddVendor = async (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole("button", { name: /add vendor/i }));

  it("posts the new vendor with the branch scope and closes", async () => {
    const user = userEvent.setup();
    const { calls } = await renderVendors();

    await openAddVendor(user);
    await user.type(
      screen.getByPlaceholderText("e.g. Fresh Farms"),
      "Ocean Catch",
    );
    await user.type(
      screen.getByPlaceholderText("Contact number"),
      "9000000004",
    );
    await user.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() =>
      expect(
        calls.some(
          (c) => c.method === "POST" && c.url.endsWith("/api/ingredients/vendors"),
        ),
      ).toBe(true),
    );
    const post = calls.find(
      (c) => c.method === "POST" && c.url.endsWith("/api/ingredients/vendors"),
    ) as Call;
    expect(post.body).toMatchObject({
      name: "Ocean Catch",
      phone: "9000000004",
      restaurantId: 10,
      branchId: 20,
    });

    await waitFor(() =>
      expect(
        screen.queryByPlaceholderText("e.g. Fresh Farms"),
      ).not.toBeInTheDocument(),
    );
  });

  /**
   * The deliberate fix recorded in `handleSaveVendor`: closing the modal and
   * refetching on a failure showed the person the unchanged list, which reads
   * as success. The modal now stays open with what they typed still in it.
   */
  it("keeps the modal open with the typed values when the save fails", async () => {
    const user = userEvent.setup();
    await renderVendors({
      failWrites: {
        status: 400,
        body: { success: false, message: "Vendor name already exists" },
      },
    });

    await openAddVendor(user);
    await user.type(
      screen.getByPlaceholderText("e.g. Fresh Farms"),
      "Ocean Catch",
    );
    await user.type(
      screen.getByPlaceholderText("Email address"),
      "ocean@test.in",
    );
    await user.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() =>
      expect(screen.getByText("Vendor name already exists")).toBeInTheDocument(),
    );
    expect(screen.getByPlaceholderText("e.g. Fresh Farms")).toHaveValue(
      "Ocean Catch",
    );
    expect(screen.getByPlaceholderText("Email address")).toHaveValue(
      "ocean@test.in",
    );
  });

  it("is a real dialog: named, dismissible with Escape, immune to the backdrop", async () => {
    // Six hand-rolled modals on this page were a pair of divs — no role, no
    // aria-modal, nothing naming them, no Escape and no focus trap, so a
    // screen reader never learned one had opened.
    const user = userEvent.setup();
    await renderVendors();

    await openAddVendor(user);
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAccessibleName("Add Vendor");
    expect(dialog).toHaveAttribute("aria-modal", "true");

    // No <DialogPanel>, on purpose: with none, Headless UI counts the backdrop
    // as inside the dialog, so a slip of the mouse cannot discard typed input.
    await user.type(screen.getByPlaceholderText("e.g. Fresh Farms"), "Ocean");
    await user.click(dialog);
    expect(screen.getByPlaceholderText("e.g. Fresh Farms")).toHaveValue("Ocean");

    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("seeds the modal from the vendor being edited and PUTs to its id", async () => {
    const user = userEvent.setup();
    const { calls } = await renderVendors();

    await user.click(screen.getAllByRole("button", { name: "Edit" })[0]);
    expect(screen.getByPlaceholderText("e.g. Fresh Farms")).toHaveValue(
      "Fresh Farms",
    );

    await user.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() =>
      expect(
        calls.some(
          (c) =>
            c.method === "PUT" && c.url.endsWith("/api/ingredients/vendors/1"),
        ),
      ).toBe(true),
    );
  });
});

describe("Vendors failures that used to pass for data", () => {
  it("reports a drill-down that could not load, instead of ignoring the click", async () => {
    // The catch in `openDetailModal` was literally `{ /* silent */ }`. Any one
    // of its three parallel requests rejecting left the modal shut and the row
    // looking like a dead button.
    const user = userEvent.setup();
    await renderVendors({ failGet: ["/payments"] });

    await user.click(screen.getAllByRole("button", { name: "View details" })[0]);

    await waitFor(() =>
      expect(screen.getByText("Upstream is down")).toBeInTheDocument(),
    );
    expect(screen.queryByText("Ingredients Supplied")).not.toBeInTheDocument();
  });

  it("tells a failed price-history request apart from a vendor with no history", async () => {
    // `catch { data: [] }` made the two indistinguishable: a broken endpoint
    // read as a statement of fact about this vendor's prices.
    const user = userEvent.setup();
    await renderVendors({ failGet: ["/pricing-history"] });

    await user.click(screen.getAllByRole("button", { name: "Price history" })[0]);

    await waitFor(() =>
      expect(screen.getByText(/Could not load price history/)).toBeInTheDocument(),
    );
    expect(
      screen.queryByText(/No price history recorded/),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("still says 'no price history' when the request succeeds and is empty", async () => {
    const user = userEvent.setup();
    await renderVendors({ priceHistory: [] });

    await user.click(screen.getAllByRole("button", { name: "Price history" })[0]);

    await waitFor(() =>
      expect(screen.getByText(/No price history recorded/)).toBeInTheDocument(),
    );
    expect(
      screen.queryByText(/Could not load price history/),
    ).not.toBeInTheDocument();
  });
});

describe("Vendors with incomplete records", () => {
  const NAMELESS = [...VENDORS, { id: 4, name: null, phone: "9000000004" }];

  it("survives a vendor with no name at all", async () => {
    // `v.name.toLowerCase()` in the filter threw on one of these and took the
    // whole ledger with it — no list, no balances, no way to fix the record.
    const user = userEvent.setup();
    await renderVendors({ vendors: NAMELESS });

    expect(screen.getByText("4 suppliers")).toBeInTheDocument();
    expect(within(vendorTable()).getByText("Fresh Farms")).toBeInTheDocument();

    // And it is still findable by the one field it does have.
    await user.type(
      screen.getByPlaceholderText("Search vendors..."),
      "9000000004",
    );
    expect(screen.getByText("1 suppliers")).toBeInTheDocument();
  });

  it("does not match a nameless vendor against every search term", async () => {
    const user = userEvent.setup();
    await renderVendors({ vendors: NAMELESS });

    await user.type(screen.getByPlaceholderText("Search vendors..."), "Dairy");
    expect(screen.getByText("1 suppliers")).toBeInTheDocument();
  });
});

describe("Vendors paying an invoice from the drill-down", () => {
  /**
   * PayInvoiceDialog is rendered *inside* the detail dialog rather than beside
   * it. Headless UI marks everything outside an open dialog inert and traps
   * focus within it, so as a sibling this overlay would have been unclickable
   * and unfocusable — on the one control that records money against an
   * invoice. This is the test that would catch it if it ever moves back out.
   */
  it("records a payment against an invoice while the detail dialog is open", async () => {
    const user = userEvent.setup();
    const { calls } = await renderVendors();

    await user.click(screen.getAllByRole("button", { name: "View details" })[0]);
    await waitFor(() => expect(screen.getByText("INV-77")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Pay" }));

    // Pre-filled with what is still owed: 10,000 billed less 2,500 paid.
    const amount = screen.getByLabelText("Amount");
    expect(amount).toHaveValue(7500);

    await user.clear(amount);
    await user.type(amount, "2500");
    await user.click(screen.getByRole("button", { name: /record payment/i }));

    await waitFor(() =>
      expect(
        calls.some(
          (c) =>
            c.method === "PUT" && c.url.endsWith("/api/vendors/invoices/77/pay"),
        ),
      ).toBe(true),
    );
    const put = calls.find((c) =>
      c.url.endsWith("/api/vendors/invoices/77/pay"),
    ) as Call;
    expect(put.body).toEqual({ amount: 2500 });
  });

  it("does not let Escape close the ledger behind a half-typed amount", async () => {
    const user = userEvent.setup();
    await renderVendors();

    await user.click(screen.getAllByRole("button", { name: "View details" })[0]);
    await waitFor(() => expect(screen.getByText("INV-77")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Pay" }));

    // Focus is in the amount field, so Escape belongs to the payment dialog.
    await user.keyboard("{Escape}");

    expect(screen.queryByLabelText("Amount")).not.toBeInTheDocument();
    expect(screen.getByText("INV-77")).toBeInTheDocument();
  });
});

/**
 * The worst thing this page could do is not "fail to show a balance" but
 * "show a balance of zero". `outstanding` defaults to `[]` on a rejected
 * query, and every figure derived from it agreed: the header read ₹0, every
 * row read "Clear", and the balances panel vanished. Nothing on screen looked
 * broken — a vendor list with no balances is shaped exactly like a vendor list
 * with nothing owed.
 */
describe("Vendors — when balances cannot be loaded", () => {
  it("says so rather than reporting zero owed", async () => {
    await renderVendors({ failGet: ["/outstanding/"] });

    expect(
      await screen.findByText(/balances could not be loaded/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
  });

  it("does not print a total of ₹0 anywhere", async () => {
    // Asserted across the page rather than by locating the tile: "Outstanding"
    // is both the KPI label and a column header, so there is no single element
    // to point at. What matters is that the figure is absent, not where.
    await renderVendors({ failGet: ["/outstanding/"] });
    expect(screen.queryByText("₹0")).not.toBeInTheDocument();
  });

  it("does not mark every vendor Clear", async () => {
    await renderVendors({ failGet: ["/outstanding/"] });
    expect(screen.queryAllByText("Clear")).toHaveLength(0);
  });

  it("still reports a genuine zero as Clear when the balances did load", async () => {
    // The distinction the fix turns on: Spice World really does owe nothing.
    // getAllByText because MobileTableCards mirrors every row into a phone
    // card, so each cell exists twice in the DOM under jsdom.
    await renderVendors();
    await waitFor(() =>
      expect(screen.getAllByText("Clear").length).toBeGreaterThan(0),
    );
  });
});
