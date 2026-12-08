import { afterEach, describe, expect, it, vi } from "vitest";
import { todayISO } from "@/utils/dates";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DailyStockAudit from "./DailyStockAudit";
import {
  authenticatedState,
  jsonResponse,
  renderWithProviders,
  requestUrl,
} from "@/test/test-utils";

/**
 * The end-of-day count. Everything on this page feeds a wastage figure someone
 * is answerable for, so the arithmetic and the date it is filed against both
 * matter more than the markup.
 */

const ROWS = [
  {
    ingredientId: 1,
    name: "Rice",
    unit: "Kg",
    openingQty: 50,
    sopConsumed: 10,
    expectedClosing: 40,
    closingQty: null,
    pricePerUnit: 60,
    notes: null,
    auditSaved: false,
  },
  {
    ingredientId: 2,
    name: "Sunflower Oil",
    unit: "Litre",
    openingQty: 20,
    sopConsumed: 5,
    expectedClosing: 15,
    closingQty: null,
    pricePerUnit: 120,
    notes: null,
    auditSaved: false,
  },
];

/** Records what actually went over the wire, read off the real Request. */
type Call = { url: string; method: string; body?: any };

const stubApi = (rows: unknown = ROWS) => {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = requestUrl(input);
      const method = String(
        init?.method ?? (input instanceof Request ? input.method : "GET"),
      ).toUpperCase();
      let body: any;
      if (method !== "GET") {
        const raw =
          input instanceof Request ? await input.clone().text() : String(init?.body ?? "");
        try {
          body = raw ? JSON.parse(raw) : undefined;
        } catch {
          body = raw;
        }
      }
      calls.push({ url, method, body });
      return jsonResponse({ success: true, data: method === "GET" ? rows : {} });
    }),
  );
  return calls;
};

const render = async (rows: unknown = ROWS) => {
  const calls = stubApi(rows);
  renderWithProviders(<DailyStockAudit />, { preloadedState: authenticatedState() });
  await waitFor(() => expect(screen.getByLabelText(/actual closing stock for rice/i)).toBeInTheDocument());
  return calls;
};

const dateInput = () => screen.getByLabelText("Audit date") as HTMLInputElement;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("DailyStockAudit — the date it files against", () => {
  it("seeds the date from the local calendar, not from toISOString()", async () => {
    // The page used to seed from `new Date().toISOString().slice(0, 10)` — the
    // UTC date, which in India is still yesterday until 05:30. A closing count
    // filed after midnight, the shift this page exists for, went in against the
    // previous day, while the picker's own `max` said today.
    //
    // Asserted against todayISO() rather than by faking a timezone: this suite
    // pins no TZ, so a test that hard-codes "IST at 19:00 UTC" passes on a
    // developer's machine in Asia/Calcutta and fails in a UTC CI box, which is
    // worse than no test. That the two disagree overnight is todayISO()'s own
    // contract and is covered in utils/dates.test.ts.
    stubApi();
    renderWithProviders(<DailyStockAudit />, { preloadedState: authenticatedState() });
    expect(dateInput().value).toBe(todayISO());
  });

  it("will not offer a future date", async () => {
    stubApi();
    renderWithProviders(<DailyStockAudit />, { preloadedState: authenticatedState() });
    expect(dateInput().max).toBe(todayISO());
  });
});

describe("DailyStockAudit — variance summary", () => {
  it("counts variances instead of adding kilograms to litres", async () => {
    const user = userEvent.setup();
    await render();

    // Rice 2 Kg short of expectation, Oil 1 Litre over.
    await user.clear(screen.getByLabelText(/actual closing stock for rice/i));
    await user.type(screen.getByLabelText(/actual closing stock for rice/i), "38");
    await user.clear(screen.getByLabelText(/actual closing stock for sunflower oil/i));
    await user.type(screen.getByLabelText(/actual closing stock for sunflower oil/i), "16");

    // The old header summed 2 + (−1) and printed "1.00 units" — a quantity of
    // nothing, since one side is mass and the other volume.
    expect(screen.queryByText(/units$/)).not.toBeInTheDocument();

    const summary = screen.getByText("Variances").parentElement as HTMLElement;
    expect(summary).toHaveTextContent("1 over");
    expect(summary).toHaveTextContent("1 under");

    // Cost is the one thing that does add across ingredients: 2 Kg × ₹60.
    const cost = screen.getByText("Wastage Cost").parentElement as HTMLElement;
    expect(cost).toHaveTextContent("₹120");
  });

  it("leaves the under-used row out of the wastage cost", async () => {
    const user = userEvent.setup();
    await render();

    await user.clear(screen.getByLabelText(/actual closing stock for sunflower oil/i));
    await user.type(screen.getByLabelText(/actual closing stock for sunflower oil/i), "16");

    const cost = screen.getByText("Wastage Cost").parentElement as HTMLElement;
    expect(cost).toHaveTextContent("₹0");
  });
});

describe("DailyStockAudit — saving", () => {
  it("clears the saved confirmation when the date changes", async () => {
    const user = userEvent.setup();
    await render();

    await user.click(screen.getByRole("button", { name: /save audit/i }));
    await waitFor(() => expect(screen.getByText("Saved")).toBeInTheDocument());

    // It was set on save and never cleared, so it sat over a different day's
    // unsaved figures claiming they had been filed.
    await user.clear(dateInput());
    await user.type(dateInput(), "2026-09-01");
    await waitFor(() => expect(screen.queryByText("Saved")).not.toBeInTheDocument());
  });

  it("posts every counted row, pre-filled ones included", async () => {
    const user = userEvent.setup();
    const calls = await render();

    await user.click(screen.getByRole("button", { name: /save audit/i }));

    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    const post = calls.find((c) => c.method === "POST") as Call;
    expect(post.body.entries).toHaveLength(2);
    expect(post.body.entries[0]).toMatchObject({ ingredientId: 1, closingQty: 40 });
  });
});

describe("DailyStockAudit — a row with no expectation", () => {
  it("reports no variance rather than measuring against zero", async () => {
    // `expectedClosing` is nullable — the seeding effect has always guarded for
    // it — but the arithmetic did not, and `null - 5` is `-5`. A row the server
    // could not compute an expectation for reported a confident "5 under".
    const user = userEvent.setup();
    await render([{ ...ROWS[0], expectedClosing: null }]);

    const qty = screen.getByLabelText(/actual closing stock for rice/i);
    expect(qty).toHaveValue(null); // not pre-filled, since there is nothing to fill from
    await user.type(qty, "5");

    // The summary strip appears — something was counted — but this row
    // contributes no variance to it, and costs nothing.
    const summary = screen.getByText("Variances").parentElement as HTMLElement;
    expect(summary).toHaveTextContent("0 over");
    expect(summary).toHaveTextContent("0 under");
    const cost = screen.getByText("Wastage Cost").parentElement as HTMLElement;
    expect(cost).toHaveTextContent("₹0");
  });

  it("still measures a genuine expectation of zero", async () => {
    // The distinction the fix turns on: nought is a real expectation.
    const user = userEvent.setup();
    await render([{ ...ROWS[0], expectedClosing: 0, pricePerUnit: 60 }]);

    const qty = screen.getByLabelText(/actual closing stock for rice/i);
    await user.clear(qty);
    await user.type(qty, "2");

    const summary = screen.getByText("Variances").parentElement as HTMLElement;
    expect(summary).toHaveTextContent("1 under");
  });
});

describe("DailyStockAudit — notes", () => {
  it("keeps the note field out of the way until asked for", async () => {
    const user = userEvent.setup();
    await render();

    // Every row is pre-filled with Expected, so the old `hasValue` condition
    // rendered a note input under all of them — doubling the height of a
    // 200-row table for a field almost nobody fills in.
    expect(screen.queryByLabelText("Note for Rice")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /add note for rice/i }));
    expect(screen.getByLabelText("Note for Rice")).toBeInTheDocument();
  });

  it("shows a note that already exists without being asked", async () => {
    await render([{ ...ROWS[0], notes: "Spillage in store" }]);
    expect(screen.getByLabelText("Note for Rice")).toHaveValue("Spillage in store");
  });
});
