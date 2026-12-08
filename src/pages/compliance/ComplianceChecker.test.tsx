import { afterEach, describe, expect, it, vi } from "vitest";
import { Provider } from "react-redux";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ComplianceChecker from "./ComplianceChecker";
import { authenticatedState, makeTestStore } from "@/test/test-utils";

/**
 * Compliance is the first module migrated end to end, so these cover the two
 * things that were new in it: a summary invalidated alongside the list it is
 * derived from, and a two-step upload whose halves fail for different reasons.
 */

const RECORD = {
  id: 1,
  restaurantId: 10,
  branchId: 20,
  type: "FSSAI" as const,
  licenseNumber: "FS-123",
  issueDate: null,
  expiryDate: "2027-01-01",
  nextDueDate: null,
  status: "VALID" as const,
  documentUrl: null,
  lastRenewedDate: null,
  notes: null,
  createdAt: "2026-01-01",
  updatedAt: "2026-01-01",
};

const SUMMARY = { valid: 1, expiringSoon: 0, expired: 0, due: 0, total: 1 };

/** Real Response objects — fetchBaseQuery reads status/headers/text(). */
const respond = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

type WriteResult = { ok: boolean; status?: number; body?: unknown };

const mockApi = (onWrite: (url: string) => WriteResult) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      const method = String(
        init?.method ?? (input instanceof Request ? input.method : "GET"),
      ).toUpperCase();

      if (method === "GET") {
        return url.includes("/summary")
          ? respond({ success: true, data: SUMMARY })
          : respond({ success: true, data: [RECORD] });
      }
      const result = onWrite(url);
      return respond(
        result.body ?? { success: result.ok },
        result.status ?? (result.ok ? 200 : 400),
      );
    }),
  );
};

const renderPage = () => {
  const store = makeTestStore(authenticatedState());
  render(
    <Provider store={store}>
      <ComplianceChecker />
    </Provider>,
  );
  return { store };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ComplianceChecker", () => {
  it("renders records and the summary from their two queries", async () => {
    mockApi(() => ({ ok: true }));
    renderPage();
    expect((await screen.findAllByText("FS-123")).length).toBeGreaterThan(0);
    // The summary's "total" KPI.
    expect(screen.getAllByText("1").length).toBeGreaterThan(0);
  });

  it("reports a failed renewal rather than leaving the date unchanged in silence", async () => {
    const user = userEvent.setup();
    mockApi(() => ({
      ok: false,
      status: 400,
      body: { success: false, message: "Compliance record not found" },
    }));

    renderPage();
    await screen.findAllByText("FS-123");

    const renew = (await screen.findAllByRole("button", { name: /renew/i }))[0];
    await user.click(renew);

    await waitFor(() =>
      expect(screen.getByText("Compliance record not found")).toBeInTheDocument(),
    );
  });

  it("distinguishes a failed upload from a failed attach", async () => {
    const user = userEvent.setup();
    // The upload succeeds; attaching its URL to the record is what fails. The
    // remedy differs — the file is already stored, so retrying the upload is
    // not the fix — which is why the two steps are not one mutation.
    mockApi((url) =>
      url.includes("/upload")
        ? { ok: true, body: { success: true, data: { documentUrl: "/uploads/x.pdf" } } }
        : { ok: false, status: 500, body: { success: false } },
    );

    renderPage();
    await screen.findAllByText("FS-123");

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();
    await user.upload(fileInput, new File(["x"], "cert.pdf", { type: "application/pdf" }));

    await waitFor(() =>
      expect(screen.getByText(/couldn't attach it to this record/i)).toBeInTheDocument(),
    );
  });

  it("says what a renewal did not do on an expiry-dated record", async () => {
    // Only a GST filing rolls itself forward; the server recomputes its next
    // due date. A licence is dated by whoever issued it, so recording a renewal
    // cannot move expiryDate and the row stays Expired — which read as a button
    // that had done nothing.
    const user = userEvent.setup();
    mockApi(() => ({ ok: true }));
    renderPage();
    await screen.findAllByText("FS-123");

    await user.click((await screen.findAllByRole("button", { name: /renew/i }))[0]);

    await waitFor(() =>
      expect(screen.getByText(/set the new expiry date/i)).toBeInTheDocument(),
    );
  });

  it("does not report four zeros when the summary has not loaded", async () => {
    // `summary?.[k.key] ?? 0` rendered 0 across Valid / Expiring / Expired /
    // Due whenever the summary was missing. On a compliance screen four zeros
    // are the most reassuring possible reading of no data at all.
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input instanceof Request ? input.url : input);
        return url.includes("/summary")
          ? respond({ success: false, message: "upstream down" }, 500)
          : respond({ success: true, data: [RECORD] });
      }),
    );
    renderPage();
    await screen.findAllByText("FS-123");

    const expired = screen.getByText("Expired").parentElement as HTMLElement;
    expect(expired).toHaveTextContent("—");
    expect(expired).not.toHaveTextContent("0");
  });

});

/**
 * Categories are not a table. One exists because a record carries its name, so
 * creating a category is creating the first record of it — which means the only
 * thing standing between this page and a list reading "Trade Licence", "Trade
 * License" and "trade licence" as three sections is the match on submit.
 */
describe("ComplianceChecker — custom categories", () => {
  /** Captures the bodies of every write. */
  const writes: any[] = [];
  const mockWithWrites = (records: unknown[]) => {
    writes.length = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = input instanceof Request ? input : null;
        const url = String(request?.url ?? input);
        const method = (request?.method ?? init?.method ?? "GET").toUpperCase();
        if (method !== "GET") {
          if (request) writes.push(await request.clone().json());
          return respond({ success: true, data: {} });
        }
        return url.includes("/summary")
          ? respond({ success: true, data: SUMMARY })
          : respond({ success: true, data: records });
      }),
    );
  };

  it("gives a record of an unknown type a section of its own", async () => {
    // Before custom types the page drew a fixed four panels and filtered into
    // them, so a record of any other type was counted in the tiles at the top
    // and shown nowhere at all.
    mockWithWrites([{ ...RECORD, id: 2, type: "Trade Licence", licenseNumber: "TL-9" }]);
    renderPage();

    expect(await screen.findByText("Trade Licence")).toBeInTheDocument();
    expect(screen.getAllByText("TL-9").length).toBeGreaterThan(0);
  });

  it("creates a category by naming it on the record", async () => {
    const user = userEvent.setup();
    mockWithWrites([RECORD]);
    renderPage();
    await screen.findAllByText("FS-123");

    await user.click(screen.getByRole("button", { name: /new category/i }));
    await user.type(screen.getByLabelText(/category name/i), "Liquor Licence");
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => expect(writes.length).toBeGreaterThan(0));
    expect(writes[0].type).toBe("Liquor Licence");
  });

  it("files a differently-cased name under the category that already exists", async () => {
    const user = userEvent.setup();
    mockWithWrites([{ ...RECORD, id: 2, type: "Trade Licence", licenseNumber: "TL-9" }]);
    renderPage();
    await screen.findByText("Trade Licence");

    await user.click(screen.getByRole("button", { name: /new category/i }));
    await user.type(screen.getByLabelText(/category name/i), "  trade licence  ");
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => expect(writes.length).toBeGreaterThan(0));
    // The existing spelling wins — not a third near-duplicate section.
    expect(writes[0].type).toBe("Trade Licence");
  });

  it("will not create a category with no name", async () => {
    const user = userEvent.setup();
    mockWithWrites([RECORD]);
    renderPage();
    await screen.findAllByText("FS-123");

    await user.click(screen.getByRole("button", { name: /new category/i }));
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    expect(await screen.findByText(/give the new category a name/i)).toBeInTheDocument();
    expect(writes).toHaveLength(0);
  });

  it("lets an existing record be re-filed into another category", async () => {
    // The select was disabled outright, so a record put in the wrong section
    // could never be moved.
    const user = userEvent.setup();
    mockWithWrites([RECORD]);
    renderPage();
    await screen.findAllByText("FS-123");

    await user.click((await screen.findAllByRole("button", { name: /edit record/i }))[0]);
    const select = screen.getByLabelText(/compliance type/i) as HTMLSelectElement;
    expect(select).not.toBeDisabled();
    await user.selectOptions(select, "FIRE_SAFETY");
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => expect(writes.length).toBeGreaterThan(0));
    expect(writes[0].type).toBe("FIRE_SAFETY");
  });

  it("can still create a category when every record has been deleted", async () => {
    /*
     * The recovery path. Categories are derived from records, so a branch that
     * deletes everything has no custom sections left — and if the only way into
     * the dialog were a section's own Add button, a page in that state would
     * have nothing to press. The four built-in sections always render, and the
     * header's Add Record is independent of all of them.
     */
    const user = userEvent.setup();
    mockWithWrites([]);
    renderPage();

    await user.click(await screen.findByRole("button", { name: /new category/i }));
    await user.type(screen.getByLabelText(/category name/i), "Shop & Establishment");
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => expect(writes.length).toBeGreaterThan(0));
    expect(writes[0].type).toBe("Shop & Establishment");
  });

  it("keeps the two buttons to one job each", async () => {
    // New Category names a category; a section's Add puts a record inside the
    // one it belongs to and does not offer to change it.
    const user = userEvent.setup();
    mockWithWrites([RECORD]);
    renderPage();
    await screen.findAllByText("FS-123");

    await user.click(await screen.findByRole("button", { name: /new category/i }));
    // Two of these now — the button and the dialog it opened.
    expect(screen.getAllByText("New Category").length).toBeGreaterThan(1);
    expect(screen.getByLabelText(/category name/i)).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: /compliance type/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /cancel/i }));

    await user.click(screen.getAllByRole("button", { name: /^add$/i })[0]);
    expect(screen.getByText("Add FSSAI License")).toBeInTheDocument();
    expect(screen.queryByLabelText(/category name/i)).not.toBeInTheDocument();
  });
});
