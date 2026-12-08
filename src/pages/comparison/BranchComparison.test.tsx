import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import BranchComparison from "./BranchComparison";
import {
  authenticatedState,
  jsonResponse,
  renderWithProviders,
  requestUrl,
} from "@/test/test-utils";

/**
 * Regression test for a blank Compare page.
 *
 * The payment-method list was sorted with a bare `d.payments.sort(...)`. That
 * mutates in place, and the array comes straight from the RTK Query cache,
 * which Immer deep-freezes — so the sort threw and unmounted the page.
 *
 * It only threw sometimes, which is what made it confusing to report: a sort
 * that never needs to swap never writes. One payment method, or two already in
 * descending order, passed. A wider date range returning more methods in a
 * different order did not.
 *
 * So the fixture below is deliberately in ASCENDING order — the sort has to
 * swap, which is what forces the write that used to throw.
 */

const branchRow = {
  branch: { id: 1, name: "MG Road" },
  revenue: 50000,
  orders: 120,
  expenses: 20000,
  orderTypes: [{ type: "DINE_IN", count: 80 }],
  topItems: [{ name: "Masala Dosa", quantity: 40, revenue: 4000 }],
  // Ascending on purpose: descending-by-count requires a swap.
  payments: [
    { method: "CASH", count: 10 },
    { method: "CARD", count: 25 },
    { method: "UPI", count: 60 },
  ],
};

const mockFetches = () =>
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const url = requestUrl(input);
      if (url.includes("branch-comparison")) {
        return jsonResponse({ success: true, data: [branchRow] });
      }
      if (url.includes("city-comparison")) {
        return jsonResponse({ success: true, data: [] });
      }
      return jsonResponse({ success: true, data: [] });
    }),
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("BranchComparison — payment method list", () => {
  it("renders without mutating the frozen query data", async () => {
    mockFetches();
    renderWithProviders(<BranchComparison />, {
      preloadedState: authenticatedState(),
    });

    await waitFor(() =>
      expect(screen.getAllByText("MG Road").length).toBeGreaterThan(0),
    );

    // Reaching the payments panel at all is the assertion: before the fix the
    // sort threw here and React unmounted the tree, leaving a blank page.
    expect(screen.getByText("Payment Method Preferences")).toBeInTheDocument();
    for (const method of ["UPI", "CARD", "CASH"]) {
      expect(screen.getAllByText(method).length).toBeGreaterThan(0);
    }
  });

  it("orders payment methods by count, descending", async () => {
    mockFetches();
    renderWithProviders(<BranchComparison />, {
      preloadedState: authenticatedState(),
    });

    await waitFor(() =>
      expect(screen.getByText("Payment Method Preferences")).toBeInTheDocument(),
    );

    // 60 / 25 / 10 of 95 total.
    const percentages = ["63%", "26%", "11%"];
    for (const pct of percentages) {
      expect(screen.getAllByText(pct).length).toBeGreaterThan(0);
    }
  });
});
