import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Customers from "./Customers";
import {
  authenticatedState,
  jsonResponse,
  renderWithProviders,
  requestUrl,
} from "@/test/test-utils";

/**
 * Characterisation tests for the Customers page.
 *
 * This screen is where LTV, CAC, churn rate and the LTV:CAC ratio are read, and
 * those are numbers a marketing budget gets set against — so what is pinned here
 * is the arithmetic and the *population* each figure is computed over, not the
 * markup. The list and its search, the four overview KPIs, the three tabs (and
 * that the RFM request waits for its tab), and the 30/90-day recency edges.
 *
 * Every mock answers with a real `Response` from `jsonResponse` and reads the
 * URL off the real `Request` with `requestUrl`. A hand-rolled `{ json }` stub
 * makes fetchBaseQuery reject on `response.clone()`, and this page renders a
 * perfectly plausible all-zero dashboard from an empty customer list — so the
 * whole suite would pass while proving nothing.
 *
 * TIMEZONES. The repo pins no `TZ`, so every fixture date below is built by
 * local-calendar arithmetic from "now" rather than written as a literal. A
 * hard-coded ISO string turns each of these into a test of the machine's clock
 * offset: `2026-09-01T00:00:00Z` is August in Asia/Calcutta and September in a
 * UTC CI box, and the recency buckets and the month-to-date window would then
 * disagree across the two. Run this file under `TZ=UTC` and unset; both pass.
 */

/** A Date `days` before now, stepped on the local calendar. */
const daysAgo = (days: number): Date => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
};

/** The same instant as an ISO string — what the API hands back. */
const daysAgoISO = (days: number): string => daysAgo(days).toISOString();

/** "YYYY-MM-DD" for the first of the current month, by the local calendar. */
const localMonthStart = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
};

/** "YYYY-MM-DD" for today, by the local calendar. */
const localToday = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

const bill = (days: number, total: number) => ({
  id: `${days}-${total}`,
  total,
  createdAt: daysAgoISO(days),
});

/**
 * Four customers: 3 repeat (visits > 1) of 4, ₹16,500 of revenue, ₹4,125
 * average. One of each segment band, and one of each recency bucket.
 */
const CUSTOMERS = [
  {
    id: 1,
    name: "Anita Rao",
    phone: "9000000001",
    visits: 6,
    spend: 9000,
    preferredOrderType: "DINE_IN",
    lastVisit: daysAgoISO(2),
    bills: [bill(45, 1500), bill(5, 1500)],
  },
  {
    id: 2,
    name: "Bharat Singh",
    phone: "9000000002",
    visits: 5,
    spend: 4000,
    preferredOrderType: "TAKEAWAY",
    lastVisit: daysAgoISO(31),
    bills: [bill(40, 800)],
  },
  {
    id: 3,
    name: "Chetan Iyer",
    phone: "9000000003",
    visits: 1,
    spend: 1200,
    preferredOrderType: "DINE_IN",
    lastVisit: daysAgoISO(91),
    bills: [bill(91, 1200)],
  },
  {
    id: 4,
    name: "Divya Menon",
    phone: "9000000004",
    visits: 2,
    spend: 2300,
    preferredOrderType: "DINE_IN",
    lastVisit: daysAgoISO(89),
    bills: [bill(89, 1150)],
  },
];

/**
 * Three customers positioned against the cohort windows, for the LTV/CAC chain.
 * The cohort is whoever billed in the 30-to-60-day-old window; retention is
 * whoever billed again inside the last 30 days.
 */

/** Bought 45 days ago and came back 5 days ago: in the cohort, and retained. */
const RETAINED = {
  id: 1,
  name: "Returned",
  phone: "9200000001",
  visits: 2,
  spend: 2000,
  lastVisit: daysAgoISO(5),
  bills: [bill(45, 1000), bill(5, 1000)],
};

/** Bought 45 days ago and never came back: in the cohort, and lost. */
const LOST = {
  id: 2,
  name: "Gone",
  phone: "9200000002",
  visits: 1,
  spend: 2000,
  lastVisit: daysAgoISO(45),
  bills: [bill(45, 2000)],
};

/** Bought 5 days ago only: too recent to be in the prior 30-day cohort at all. */
const TOO_RECENT = {
  id: 3,
  name: "Brand New",
  phone: "9200000003",
  visits: 1,
  spend: 1000,
  lastVisit: daysAgoISO(5),
  bills: [bill(5, 1000)],
};

const RFM = {
  total: 2,
  segmentCounts: { Champion: 1, Loyal: 1 },
  segmentRevenue: { Champion: 9000, Loyal: 4000 },
  customers: [
    {
      id: 1,
      name: "Anita Rao",
      phone: "9000000001",
      segment: "Champion",
      R: 5,
      F: 5,
      M: 4,
      rfm: 14,
      recencyDays: 2,
      frequency: 6,
      monetary: 9000,
    },
    {
      id: 2,
      name: "Bharat Singh",
      phone: "9000000002",
      segment: "Loyal",
      R: 3,
      F: 4,
      M: 3,
      rfm: 10,
      recencyDays: 31,
      frequency: 5,
      monetary: 4000,
    },
  ],
};

interface StubOptions {
  customers?: unknown[];
  rfm?: unknown;
  /** The dashboard overview payload — `newCustomersCount` is CAC's denominator. */
  overview?: unknown;
  /** The Insights setup payload — `marketingSpend` is CAC's numerator. */
  insights?: unknown;
}

/** Stubs every request this page makes and records the URLs, in order. */
function stubApi({
  customers = CUSTOMERS,
  rfm = RFM,
  overview = { newCustomersCount: 4 },
  insights = { marketingSpend: 10000 },
}: StubOptions = {}) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = requestUrl(input);
      calls.push(url);

      // The branch customer list answers under `customers`, not `data` — see
      // customersApi's unwrapCustomers.
      if (url.includes("/customerByBranch"))
        return jsonResponse({ success: true, customers });
      if (url.includes("customer-rfm"))
        return jsonResponse({ success: true, data: rfm });
      if (url.includes("restaurantDashboardOverview"))
        return jsonResponse({ success: true, data: overview });
      if (url.includes("/analytics/insights/"))
        return jsonResponse({ success: true, data: insights });
      return jsonResponse({ success: true, data: null });
    }),
  );
  return calls;
}

async function renderCustomers(options: StubOptions = {}) {
  const calls = stubApi(options);
  const view = renderWithProviders(<Customers />, {
    preloadedState: authenticatedState(),
  });
  // The whole page is replaced by a spinner while the customer query is in
  // flight, so the heading is the first thing that proves the data arrived.
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Customers" })).toBeInTheDocument(),
  );
  return { ...view, calls };
}

/**
 * The tile or chip carrying `label`, located by walking up from the label text
 * to the nearest ancestor that holds something else as well — its figure.
 *
 * Deliberately not `closest(".rounded-xl")` or a fixed number of hops: this has
 * to keep pointing at the same tile across a restyle, and a label sitting beside
 * a status dot has one more wrapper than a label that doesn't. The `h1` guard is
 * for "Customers", which is both the page heading and a KPI label.
 */
const tile = (label: string): HTMLElement => {
  for (const node of screen.getAllByText(label)) {
    let el: HTMLElement | null = node.parentElement;
    for (let hop = 0; hop < 3 && el; hop += 1) {
      if (el.querySelector("h1")) break;
      if ((el.textContent ?? "").trim() !== label) return el;
      el = el.parentElement;
    }
  }
  throw new Error(`No tile labelled "${label}"`);
};

const openTab = (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(screen.getByRole("button", { name }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Customers list", () => {
  it("renders every customer with its identity and spend", async () => {
    await renderCustomers();

    const table = screen.getByRole("table");
    expect(within(table).getByText("Anita Rao")).toBeInTheDocument();
    expect(within(table).getByText("Bharat Singh")).toBeInTheDocument();
    expect(within(table).getByText("Chetan Iyer")).toBeInTheDocument();
    expect(within(table).getByText("Divya Menon")).toBeInTheDocument();
    expect(within(table).getByText("9000000001")).toBeInTheDocument();
    // Grouped, like the churned table beside it. Both this column and the Avg
    // Spend chip used to interpolate the raw number.
    expect(within(table).getByText("₹9,000")).toBeInTheDocument();
    expect(within(table).getByText("₹1,500")).toBeInTheDocument();
  });

  it("filters by name", async () => {
    const user = userEvent.setup();
    await renderCustomers();

    await user.type(screen.getByPlaceholderText("Search customer..."), "anita");

    const table = screen.getByRole("table");
    expect(within(table).getByText("Anita Rao")).toBeInTheDocument();
    expect(within(table).queryByText("Bharat Singh")).not.toBeInTheDocument();
  });

  it("filters by phone number", async () => {
    const user = userEvent.setup();
    await renderCustomers();

    await user.type(
      screen.getByPlaceholderText("Search customer..."),
      "9000000003",
    );

    const table = screen.getByRole("table");
    expect(within(table).getByText("Chetan Iyer")).toBeInTheDocument();
    expect(within(table).queryByText("Anita Rao")).not.toBeInTheDocument();
  });

  it("says so when nothing matches, rather than showing an empty table", async () => {
    const user = userEvent.setup();
    await renderCustomers();

    await user.type(screen.getByPlaceholderText("Search customer..."), "zzz");

    expect(screen.getByText("No customers yet")).toBeInTheDocument();
  });

  it("survives a customer with neither name nor phone on file", async () => {
    // `c.name.toLowerCase()` on a null would take the whole page down; the
    // filter's `?? ""` is what keeps a half-captured walk-in harmless.
    const user = userEvent.setup();
    await renderCustomers({
      customers: [...CUSTOMERS, { id: 5, name: null, phone: null, visits: 0, spend: 0 }],
    });

    expect(tile("Customers")).toHaveTextContent("5");
    await user.type(screen.getByPlaceholderText("Search customer..."), "anita");
    expect(tile("Customers")).toHaveTextContent("1");
  });
});

describe("Customers overview KPIs", () => {
  it("counts customers and repeat customers, and totals their spend", async () => {
    await renderCustomers();

    // 4 customers, 3 of them with more than one visit.
    expect(tile("Customers")).toHaveTextContent("4");
    expect(tile("Repeat")).toHaveTextContent("3");
    // 9,000 + 4,000 + 1,200 + 2,300, and that over 4 customers, rounded.
    expect(tile("Revenue")).toHaveTextContent("₹16,500");
    expect(tile("Avg Spend")).toHaveTextContent("₹4,125");
  });

  it("recomputes the header KPIs against the search, not the whole list", async () => {
    // These four chips summarise the table beneath them, so they follow the
    // search box. Pinned because the churn tab's KPIs deliberately do not.
    const user = userEvent.setup();
    await renderCustomers();

    await user.type(screen.getByPlaceholderText("Search customer..."), "anita");

    expect(tile("Customers")).toHaveTextContent("1");
    expect(tile("Repeat")).toHaveTextContent("1");
    expect(tile("Revenue")).toHaveTextContent("₹9,000");
    expect(tile("Avg Spend")).toHaveTextContent("₹9,000");
  });

  it("reports zero average rather than dividing by no customers", async () => {
    await renderCustomers({ customers: [] });

    expect(tile("Customers")).toHaveTextContent("0");
    expect(tile("Avg Spend")).toHaveTextContent("₹0");
  });
});

describe("Customers tabs", () => {
  it("shows the customer table on Overview and swaps it for the churn blocks", async () => {
    const user = userEvent.setup();
    await renderCustomers();

    expect(screen.getByPlaceholderText("Search customer...")).toBeInTheDocument();

    await openTab(user, "Churn Analysis");

    expect(
      screen.queryByPlaceholderText("Search customer..."),
    ).not.toBeInTheDocument();
    expect(tile("Churn Rate")).toBeInTheDocument();
    expect(screen.getByText("Top 10 Customers by Spend")).toBeInTheDocument();
  });

  it("asks for the RFM scores only once the RFM tab is opened", async () => {
    // The RFM endpoint scores every customer in the branch. It used to be
    // fetched on mount for a tab most people never open.
    const user = userEvent.setup();
    const { calls } = await renderCustomers();

    expect(calls.some((url) => url.includes("customer-rfm"))).toBe(false);

    await openTab(user, "Churn Analysis");
    expect(calls.some((url) => url.includes("customer-rfm"))).toBe(false);

    await openTab(user, "RFM Score");
    await waitFor(() =>
      expect(calls.some((url) => url.includes("customer-rfm"))).toBe(true),
    );
    expect(
      await screen.findByText("All Customers — RFM Scores"),
    ).toBeInTheDocument();
  });

  it("renders the RFM segment counts and per-customer scores", async () => {
    const user = userEvent.setup();
    await renderCustomers();

    await openTab(user, "RFM Score");

    await waitFor(() =>
      expect(screen.getByText("All Customers — RFM Scores")).toBeInTheDocument(),
    );
    expect(tile("Champion")).toHaveTextContent("1");
    expect(tile("Loyal")).toHaveTextContent("1");
    const table = screen.getAllByRole("table")[0];
    expect(within(table).getByText("14")).toBeInTheDocument();
    expect(within(table).getByText("2d ago")).toBeInTheDocument();
  });

  it("returns to the overview table", async () => {
    const user = userEvent.setup();
    await renderCustomers();

    await openTab(user, "Churn Analysis");
    await openTab(user, "Overview");

    expect(screen.getByPlaceholderText("Search customer...")).toBeInTheDocument();
  });
});

/**
 * The recency buckets come from `getCustomerSegment`, which every screen that
 * segments customers shares. The edges are 30 and 90 days; these fixtures sit
 * one day either side of each so the assertion never turns on what time of day
 * the suite runs, or on a DST step moving an hour.
 */
describe("Customers churn buckets", () => {
  const EDGES = [
    { id: 1, name: "Just In", phone: "9100000001", visits: 3, spend: 100, lastVisit: daysAgoISO(29) },
    { id: 2, name: "Day Thirty One", phone: "9100000002", visits: 3, spend: 100, lastVisit: daysAgoISO(31) },
    { id: 3, name: "Day Eighty Nine", phone: "9100000003", visits: 3, spend: 100, lastVisit: daysAgoISO(89) },
    { id: 4, name: "Day Ninety One", phone: "9100000004", visits: 3, spend: 100, lastVisit: daysAgoISO(91) },
    { id: 5, name: "Never Seen", phone: "9100000005", visits: 1, spend: 100, lastVisit: null },
  ];

  it("splits Active, At Risk and Churned at the 30 and 90 day edges", async () => {
    const user = userEvent.setup();
    await renderCustomers({ customers: EDGES });

    await openTab(user, "Churn Analysis");

    // 29 days → Active. 31 and 89 → At Risk. 91, and a customer who has never
    // visited at all, → Churned.
    expect(tile("Active")).toHaveTextContent("1");
    expect(tile("At Risk")).toHaveTextContent("2");
    expect(tile("Churned")).toHaveTextContent("2");
  });

  it("lists the at-risk and churned customers by name", async () => {
    const user = userEvent.setup();
    await renderCustomers({ customers: EDGES });

    await openTab(user, "Churn Analysis");

    expect(screen.getAllByText("Day Thirty One").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Day Eighty Nine").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Day Ninety One").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Never Seen").length).toBeGreaterThan(0);
  });

  it("does not filter the churn buckets by the overview search box", async () => {
    const user = userEvent.setup();
    await renderCustomers({ customers: EDGES });

    await user.type(screen.getByPlaceholderText("Search customer..."), "Just In");
    await openTab(user, "Churn Analysis");

    expect(tile("Active")).toHaveTextContent("1");
    expect(tile("At Risk")).toHaveTextContent("2");
    expect(tile("Churned")).toHaveTextContent("2");
  });
});

/**
 * The cohort churn rate — customers who bought in the prior 30-day window and
 * did not come back in the current one, over that cohort. Distinct from the
 * recency buckets above, which are an outreach list rather than the KPI.
 */
describe("Customers cohort churn rate", () => {
  const churnTab = async () => {
    const user = userEvent.setup();
    return { user, open: () => openTab(user, "Churn Analysis") };
  };

  it("reports the share of the prior cohort that did not return", async () => {
    // Both bought 45 days ago; only one came back inside the last 30.
    const { open } = await churnTab();
    await renderCustomers({ customers: [RETAINED, LOST] });
    await open();

    expect(tile("Churn Rate")).toHaveTextContent("50.0%");
  });

  it("still reports a genuine zero as 0.0%", async () => {
    // There is a cohort, and all of it came back. That is a real measurement
    // of zero churn and must not be confused with having nothing to measure.
    const { open } = await churnTab();
    await renderCustomers({ customers: [RETAINED] });
    await open();

    expect(tile("Churn Rate")).toHaveTextContent("0.0%");
  });
});

/**
 * The month-to-date window behind `newCustomersThisMonth`, which is CAC's
 * denominator.
 *
 * `new Date(y, m, 1).toISOString().slice(0, 10)` is a *local* midnight printed
 * as a *UTC* date, so anywhere ahead of UTC it names the last day of the
 * previous month — in IST, September's window opened on "2026-08-31". A
 * customer acquired on 31 August was then counted as a September acquisition,
 * and a larger denominator makes CAC look cheaper than it is.
 */
describe("Customers month-to-date window", () => {
  it("asks for the month starting on the local first, not the UTC one", async () => {
    const { calls } = await renderCustomers();

    const overview = calls.find((url) =>
      url.includes("restaurantDashboardOverview"),
    );
    expect(overview).toBeDefined();
    expect(overview).toContain(`from=${localMonthStart()}`);
    expect(overview).toContain(`to=${localToday()}`);
    // Whatever today's date is, the window never opens in a previous month.
    expect(overview).toContain(`from=${localMonthStart().slice(0, 7)}-01`);
  });
});

/**
 * Where this page is dangerous: every one of these figures defaulted to a
 * number when its input was missing, and a number here is an answer somebody
 * sets a marketing budget against. A dash is not a degraded reading — it is the
 * only honest one.
 */
describe("Customers figures that cannot be measured", () => {
  const openChurn = async (options: StubOptions) => {
    const user = userEvent.setup();
    const view = await renderCustomers(options);
    await openTab(user, "Churn Analysis");
    return view;
  };

  it("does not report 0% churn when there was no cohort to measure", async () => {
    // Nobody bought in the 30-to-60-day-old window, so there is no denominator.
    // "0.0%" here reads as "nobody is leaving"; the truth is "we cannot tell".
    await openChurn({ customers: [TOO_RECENT] });

    expect(tile("Churn Rate")).toHaveTextContent("—");
    expect(tile("Churn Rate")).not.toHaveTextContent("0.0%");
    expect(tile("Churn Rate")).toHaveTextContent(/prior 30-day window/);
  });

  it("does not report a lifetime value built on a churn rate it never had", async () => {
    // The cascade: churn 0 → annual churn 0 → no lifespan → LTV silently
    // becomes exactly one year's revenue, with nothing on screen saying so.
    await openChurn({ customers: [TOO_RECENT] });

    expect(tile("Lifetime Value")).toHaveTextContent("—");
    expect(tile("Lifetime Value")).toHaveTextContent(/needs a measurable churn rate/);
    expect(tile("LTV : CAC")).toHaveTextContent("—");
  });

  it("keeps the one-year assumption for a genuine 0% churn, and names it", async () => {
    // A measured zero is a real reading, so the long-standing substitute stays
    // — but the tile now says which assumption produced the figure.
    await openChurn({ customers: [RETAINED] });

    expect(tile("Churn Rate")).toHaveTextContent("0.0%");
    // 2,000 of billing over one customer, and one year of it.
    expect(tile("Lifetime Value")).toHaveTextContent("₹2,000");
    expect(tile("Lifetime Value")).toHaveTextContent(/one year's revenue assumed/);
  });

  it("does not report CAC as ₹0 when nobody was acquired this month", async () => {
    await openChurn({
      customers: [RETAINED, LOST],
      overview: { newCustomersCount: 0 },
    });

    expect(tile("CAC")).toHaveTextContent("—");
    expect(tile("CAC")).not.toHaveTextContent("₹0");
    expect(tile("CAC")).toHaveTextContent(/no new customers this month/);
  });

  it("tells an unset marketing budget apart from a budget of zero", async () => {
    // `Number(setup?.marketingSpend || 0)` made the two the same figure, and
    // a zero numerator prints CAC as ₹0 — "acquisition is free".
    await openChurn({ customers: [RETAINED, LOST], insights: {} });

    expect(tile("CAC")).toHaveTextContent("—");
    expect(tile("CAC")).toHaveTextContent(/no marketing spend recorded/);
    expect(tile("LTV : CAC")).toHaveTextContent("—");
  });

  it("computes CAC and the ratio when both inputs are there", async () => {
    // 10,000 of spend over 4 new customers, against an LTV of ~₹2,000.
    await openChurn({
      customers: [RETAINED, LOST],
      overview: { newCustomersCount: 4 },
      insights: { marketingSpend: 10000 },
    });

    expect(tile("Churn Rate")).toHaveTextContent("50.0%");
    expect(tile("Lifetime Value")).toHaveTextContent("₹2,000");
    expect(tile("CAC")).toHaveTextContent("₹2,500");
    expect(tile("LTV : CAC")).toHaveTextContent("0.8x");
  });
});

/**
 * The churn rate came from `customers` and the repeat rate from `filtered`, so
 * two percentages sitting side by side described different populations and
 * typing in the Overview search moved one of them.
 */
describe("Customers unit-economics population", () => {
  it("measures every figure in the strip over the whole customer book", async () => {
    const user = userEvent.setup();
    await renderCustomers();

    // 3 of 4 customers have more than one visit.
    await openTab(user, "Churn Analysis");
    expect(tile("Repeat Rate")).toHaveTextContent("75.0%");

    await openTab(user, "Overview");
    await user.type(screen.getByPlaceholderText("Search customer..."), "anita");
    await openTab(user, "Churn Analysis");

    // Anita alone would be 100%. The strip is not a view of the search.
    expect(tile("Repeat Rate")).toHaveTextContent("75.0%");
    expect(tile("Active")).toHaveTextContent("1");
  });

  it("says so rather than reporting a 0% repeat rate with nobody on file", async () => {
    const user = userEvent.setup();
    await renderCustomers({ customers: [] });

    await openTab(user, "Churn Analysis");

    expect(tile("Repeat Rate")).toHaveTextContent("—");
    expect(tile("Repeat Rate")).not.toHaveTextContent("0.0%");
  });
});
