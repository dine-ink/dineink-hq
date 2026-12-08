import { afterEach, describe, expect, it, vi } from "vitest";
import { Provider } from "react-redux";
import { render, screen, within } from "@testing-library/react";
import TransactionsTab from "./TransactionsTab";
import { authenticatedState, makeTestStore } from "@/test/test-utils";

/**
 * The tab's money-in / money-out / net / unmatched figures are derived from the
 * rows on screen rather than from an endpoint, so nothing server-side would
 * catch them going wrong. In particular `net` is credits minus debits — a sum
 * over the raw `amount` column would be meaningless, since debits are stored
 * positive and carry their direction in `type`.
 */

const TRANSACTIONS = [
  {
    id: 1,
    entryDate: "2026-09-02",
    description: "Card settlement",
    amount: 42000,
    type: "CREDIT",
    reconciliationStatus: "MATCHED",
    notes: null,
  },
  {
    id: 2,
    entryDate: "2026-09-03",
    description: "Vendor payment — ABC Supplies",
    amount: 15000,
    type: "DEBIT",
    reconciliationStatus: "UNMATCHED",
    notes: null,
  },
  {
    id: 3,
    entryDate: "2026-09-04",
    description: "UPI settlement",
    amount: 8000,
    type: "CREDIT",
    reconciliationStatus: "UNMATCHED",
    notes: null,
  },
];

const renderTab = (rows: unknown[] = TRANSACTIONS) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      new Response(JSON.stringify({ success: true, data: rows }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
  render(
    <Provider store={makeTestStore(authenticatedState())}>
      <TransactionsTab />
    </Provider>,
  );
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("TransactionsTab", () => {
  it("splits credits from debits rather than summing the amount column", async () => {
    renderTab();

    // Money In = 42000 + 8000; Money Out = 15000; Net = 35000.
    expect(await screen.findByText("₹50,000")).toBeInTheDocument();
    expect(screen.getByText("₹15,000")).toBeInTheDocument();
    expect(screen.getByText("₹35,000")).toBeInTheDocument();
  });

  it("counts only unmatched entries against the total", async () => {
    renderTab();

    // Waits on the loaded copy, not the "Unmatched" label — that renders with
    // the tally itself and is on screen while the query is still in flight.
    const sub = await screen.findByText("of 3 entries");
    const tally = within(sub.parentElement as HTMLElement);
    expect(tally.getByText("Unmatched")).toBeInTheDocument();
    expect(tally.getByText("2")).toBeInTheDocument();
  });

  it("shows a negative net with a sign rather than as a bare magnitude", async () => {
    renderTab([
      { ...TRANSACTIONS[1], amount: 60000 },
      { ...TRANSACTIONS[0], amount: 10000 },
    ]);

    // 10,000 in against 60,000 out.
    expect(await screen.findByText("−₹50,000")).toBeInTheDocument();
  });
});
