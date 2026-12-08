import { afterEach, describe, expect, it, vi } from "vitest";
import { Provider } from "react-redux";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PaymentDayTrackerTab from "./PaymentDayTrackerTab";
import { authenticatedState, makeTestStore } from "@/test/test-utils";

/**
 * The calendar builds its cell keys as `YYYY-MM-DD` strings and matches them
 * against the date half of each entry's ISO dueDate. That string identity is
 * the load-bearing part: re-parsing either side into a Date would put an
 * 18:30-UTC payment on the previous day in IST, and the entry would silently
 * vanish from the grid while still appearing in the list. These pin the
 * mapping — day totals land on the right cells, and clicking a cell narrows
 * the list to that day.
 */

const ENTRIES = [
  {
    source: "MONTHLY_DUE" as const,
    id: 1,
    label: "SALARIES",
    amount: 231840,
    dueDate: "2026-08-08T00:00:00.000Z",
  },
  {
    source: "VENDOR_INVOICE" as const,
    id: 2,
    label: "INV-234-526",
    amount: 11767,
    dueDate: "2026-08-08T00:00:00.000Z",
  },
  {
    source: "EMI" as const,
    id: 3,
    label: "Dining Furniture EMI",
    amount: 5345,
    dueDate: "2026-08-01T00:00:00.000Z",
  },
];

const renderTab = () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      new Response(JSON.stringify({ success: true, data: ENTRIES }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
  const store = makeTestStore(authenticatedState());
  render(
    <Provider store={store}>
      <PaymentDayTrackerTab month={8} year={2026} />
    </Provider>,
  );
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("PaymentDayTrackerTab", () => {
  it("totals each day onto its own calendar cell", async () => {
    renderTab();

    // 8 Aug carries both the salary run and one invoice: 231840 + 11767.
    const eighth = await screen.findByRole("button", {
      name: /08 Aug.*₹2,43,607.*2 payments/i,
    });
    expect(eighth).toBeInTheDocument();

    // 1 Aug carries the EMI alone.
    expect(
      screen.getByRole("button", { name: /01 Aug.*₹5,345.*1 payments/i }),
    ).toBeInTheDocument();
  });

  it("selecting a day narrows the list to that day, and Show all restores it", async () => {
    const user = userEvent.setup();
    renderTab();

    const eighth = await screen.findByRole("button", { name: /08 Aug.*2 payments/i });
    await user.click(eighth);

    expect(screen.getByText("SALARIES")).toBeInTheDocument();
    expect(screen.queryByText("Dining Furniture EMI")).toBeNull();

    await user.click(screen.getByRole("button", { name: /show all/i }));
    expect(screen.getByText("Dining Furniture EMI")).toBeInTheDocument();
  });

  it("sums the month by source alongside the overall total", async () => {
    renderTab();

    // Scheduled = 231840 + 11767 + 5345. It appears twice — the tally and the
    // list header — so this asserts presence, not uniqueness.
    expect((await screen.findAllByText("₹2,48,952")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("₹2,31,840").length).toBeGreaterThan(0); // Monthly Due
    expect(screen.getAllByText("₹11,767").length).toBeGreaterThan(0); // Vendor Invoice
  });
});
