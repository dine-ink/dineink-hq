import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BulkSendPanel from "./BulkSendPanel";
import {
  authenticatedState,
  jsonResponse,
  renderWithProviders,
  requestUrl,
} from "@/test/test-utils";

/**
 * This panel messages real people, several hundred at a time, on a button whose
 * label is the only statement of how many. Everything here is about that count
 * being true.
 */

/** "YYYY-MM-DD" style ISO timestamp `days` before now, by the local calendar. */
const daysAgo = (days: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
};

// Recency buckets are Active ≤30d, At Risk 30–90d, Churned older or never.
const CUSTOMERS = [
  { id: 1, name: "Asha Menon", phone: "9000000001", lastVisit: daysAgo(3), preferredOrderType: "DINE_IN" },
  { id: 2, name: "Bharat Rao", phone: "9000000002", lastVisit: daysAgo(10), preferredOrderType: "DINE_IN" },
  { id: 3, name: "Chandni Iyer", phone: "9000000003", lastVisit: daysAgo(200), preferredOrderType: "DELIVERY" },
];

const TEMPLATES = [{ id: 7, name: "Diwali Offer", message: "Hi {{name}}, 20% off!", createdAt: daysAgo(30) }];

type Call = { url: string; method: string; body?: any };

const render = async (customers: unknown[] = CUSTOMERS) => {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : null;
      const method = (request?.method ?? init?.method ?? "GET").toUpperCase();
      let body: any;
      if (request && method !== "GET") {
        try {
          body = await request.clone().json();
        } catch {
          body = null;
        }
      }
      calls.push({ url: requestUrl(input), method, body });
      if (method !== "GET") {
        return jsonResponse({ success: true, data: { total: 2, sent: 2, failed: 0 } });
      }
      return jsonResponse({ success: true, data: customers });
    }),
  );
  renderWithProviders(<BulkSendPanel templates={TEMPLATES as any} />, {
    preloadedState: authenticatedState(),
  });
  await waitFor(() => expect(screen.getByText("Asha Menon")).toBeInTheDocument());
  return calls;
};

const segmentFilter = () => screen.getByDisplayValue("All Segments");

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("BulkSendPanel — recipients you cannot see", () => {
  it("says how many selected recipients a filter is hiding", async () => {
    // The hazard: selection is kept across filter changes (correctly — you
    // build a list segment by segment), but nothing said so. Selecting the two
    // Active customers and then filtering to Churned showed a list with nothing
    // ticked, while the button still promised to send to two.
    const user = userEvent.setup();
    await render();

    await user.click(screen.getByLabelText(/select Asha Menon/i));
    await user.click(screen.getByLabelText(/select Bharat Rao/i));
    expect(screen.getByText("2 selected")).toBeInTheDocument();
    expect(screen.queryByText(/hidden by filters/)).not.toBeInTheDocument();

    await user.selectOptions(segmentFilter(), "churned");

    expect(screen.getByText("2 selected")).toBeInTheDocument();
    expect(screen.getByText("2 hidden by filters")).toBeInTheDocument();
    // The button still means it — the point is that it now says so.
    expect(screen.getByRole("button", { name: /send to 2 customers/i })).toBeInTheDocument();
  });

  it("offers a way to clear a selection you cannot see", async () => {
    const user = userEvent.setup();
    await render();

    await user.click(screen.getByLabelText(/select Asha Menon/i));
    await user.selectOptions(segmentFilter(), "churned");
    await user.click(screen.getByRole("button", { name: /clear all/i }));

    expect(screen.getByText("0 selected")).toBeInTheDocument();
    expect(screen.queryByText(/hidden by filters/)).not.toBeInTheDocument();
  });

  it("sends to exactly the ids that were ticked, hidden or not", async () => {
    const user = userEvent.setup();
    const calls = await render();

    await user.click(screen.getByLabelText(/select Asha Menon/i));
    await user.selectOptions(segmentFilter(), "churned");
    await user.selectOptions(screen.getByDisplayValue("Select a template…"), "7");
    await user.click(screen.getByRole("button", { name: /send to 1 customer/i }));

    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    const post = calls.find((c) => c.method === "POST") as Call;
    expect(post.body.customerIds).toEqual([1]);
    expect(post.body.templateId).toBe(7);
  });
});

describe("BulkSendPanel — bad data", () => {
  it("does not crash on a customer with no name or phone", async () => {
    const user = userEvent.setup();
    await render([
      { id: 9, name: null, phone: null, lastVisit: null, preferredOrderType: null },
      ...CUSTOMERS,
    ]);

    // Searching used to call .toLowerCase() on the null name and take the panel
    // down with it.
    await user.type(screen.getByPlaceholderText(/search name or phone/i), "asha");
    expect(screen.getByText("Asha Menon")).toBeInTheDocument();
  });
});
