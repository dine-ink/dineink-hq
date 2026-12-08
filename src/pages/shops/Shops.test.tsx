import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Shops from "./Shops";
import {
  authenticatedState,
  jsonResponse,
  renderWithProviders,
  requestUrl,
} from "@/test/test-utils";

/**
 * Characterisation tests for the branch page: it loads one branch, shows its
 * details, its tables, its staff and its billing configuration, and swaps the
 * whole thing into an editable draft that Cancel throws away and Save posts.
 *
 * Every mock here returns a real `Response` via `jsonResponse`, never a
 * `{ json }` stand-in: fetchBaseQuery calls `response.clone()` and reads its
 * headers, so a hand-rolled object makes the branch query reject — and reject
 * invisibly, because this page renders an empty branch either way and every
 * assertion below would then be testing the empty state.
 */

const BRANCH = {
  id: 20,
  name: "Central Branch",
  address: "12 MG Road",
  city: "Bengaluru",
  state: "Karnataka",
  pincode: "560001",
  restaurant: {
    id: 10,
    name: "Test Restaurant",
    email: "hello@test.in",
    phone: "9876500000",
    logo: null,
  },
  tables: [
    { id: 1, name: "Table One", capacity: 4, status: "AVAILABLE" },
    { id: 2, name: "Table Two", capacity: 2, status: "OCCUPIED" },
  ],
  users: [
    {
      id: 101,
      name: "Asha Rao",
      role: "MANAGER",
      department: "SERVICE",
      shift: "MORNING",
      phone: "9000000001",
      email: "asha@test.in",
      salary: 32000,
      hasLogin: true,
    },
  ],
  billing: {
    billingTypes: ["Quick Billing"],
    paymentMethods: ["Cash"],
    gstPercentage: 5,
    serviceCharge: 10,
    includeGST: true,
    enableDiscount: false,
    enableTips: false,
  },
};

type Call = { url: string; method: string; body: unknown };

/**
 * Stubs fetch for the whole page and records every write. GET answers with
 * `branch`; anything else is an accepted write, so a save runs to completion
 * and the page re-seeds from the (unchanged) GET exactly as it does in the app.
 */
function stubApi(branch: unknown = BRANCH) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : null;
      const method = (request?.method ?? init?.method ?? "GET").toUpperCase();
      let body: unknown = null;
      if (request && method !== "GET") {
        try {
          body = await request.clone().json();
        } catch {
          body = null;
        }
      }
      calls.push({ url: requestUrl(input), method, body });
      if (method === "GET") return jsonResponse({ success: true, data: branch });
      return jsonResponse({ success: true, data: {} });
    }),
  );
  return calls;
}

/** Renders the page and waits for the branch query to settle. */
async function renderShops(branch: unknown = BRANCH) {
  const calls = stubApi(branch);
  const view = renderWithProviders(<Shops />, {
    preloadedState: authenticatedState(),
  });
  await waitFor(() =>
    expect(screen.queryByText("Loading branch...")).not.toBeInTheDocument(),
  );
  return { ...view, calls };
}

/**
 * The value a labelled branch-detail field is showing, whether it is rendered
 * as text or as a form control — the view/edit split is exactly what these
 * tests are pinning, so they must not depend on which one is on screen.
 */
function fieldValue(label: string): string {
  // Scoped to the caption element: an unlabelled `getByText` also matches the
  // wrapping div, whose whole text content is the caption while the value
  // beside it lives in an input.
  const caption = screen.getAllByText(label, { selector: "p, label" })[0];
  const block = caption.closest("div") as HTMLElement;
  const control = block.querySelector("input, select") as
    | HTMLInputElement
    | HTMLSelectElement
    | null;
  if (control) return control.value;
  return (block.textContent ?? "").replace(label, "").trim();
}

const enterEditMode = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: /edit branch/i }));

describe("Shops branch page", () => {
  it("shows a loading indicator before the branch arrives", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {})),
    ); // never resolves
    renderWithProviders(<Shops />, { preloadedState: authenticatedState() });
    expect(screen.getByText("Loading branch...")).toBeInTheDocument();
  });

  it("renders the branch identity and its detail fields", async () => {
    await renderShops();

    expect(screen.getByText("Test Restaurant")).toBeInTheDocument();
    expect(
      screen.getByText("Central Branch · Bengaluru · Karnataka"),
    ).toBeInTheDocument();

    expect(fieldValue("Email")).toBe("hello@test.in");
    expect(fieldValue("Phone")).toBe("9876500000");
    expect(fieldValue("Branch Address")).toBe("12 MG Road");
    expect(fieldValue("State")).toBe("Karnataka");
    expect(fieldValue("City")).toBe("Bengaluru");
    expect(fieldValue("Pincode")).toBe("560001");
  });

  it("renders the tables list", async () => {
    await renderShops();

    expect(screen.getByText("Tables")).toBeInTheDocument();
    // The table markup is mirrored into mobile cards, so each row is in the
    // DOM twice — count is not what this is asserting.
    expect(screen.getAllByText("Table One").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Table Two").length).toBeGreaterThan(0);
    expect(screen.getAllByText("OCCUPIED").length).toBeGreaterThan(0);
  });

  it("renders the staff table in view mode", async () => {
    await renderShops();

    expect(screen.getByText("1 team members")).toBeInTheDocument();
    expect(screen.getAllByText("Asha Rao").length).toBeGreaterThan(0);
    expect(screen.getAllByText("MANAGER").length).toBeGreaterThan(0);
    expect(screen.getAllByText("₹32,000").length).toBeGreaterThan(0);
    // View mode is a read-only table: no staff form controls on screen.
    expect(screen.queryByPlaceholderText("Enter name")).not.toBeInTheDocument();
  });

  it("renders the billing settings", async () => {
    await renderShops();

    expect(screen.getByText("Billing Settings")).toBeInTheDocument();
    expect(screen.getByText("Table Wise Billing")).toBeInTheDocument();
    expect(screen.getByText("QR Ordering")).toBeInTheDocument();
    // View mode renders these as text with their unit, not as readOnly inputs.
    expect(fieldValue("GST Percentage")).toBe("5%");
    expect(fieldValue("Service Charge")).toBe("10%");
    expect(screen.getByText("Payment Methods")).toBeInTheDocument();
    expect(screen.getByText("UPI")).toBeInTheDocument();
  });

  it("swaps the staff table for editable cards and reveals the add buttons", async () => {
    const user = userEvent.setup();
    await renderShops();

    expect(screen.queryByText("+ Add Table")).not.toBeInTheDocument();
    expect(screen.queryByText("+ Add Staff")).not.toBeInTheDocument();

    await enterEditMode(user);

    expect(screen.getByText("+ Add Table")).toBeInTheDocument();
    expect(screen.getByText("+ Add Staff")).toBeInTheDocument();
    // The staff card carries the same person as an editable form.
    expect(screen.getByPlaceholderText("Enter name")).toHaveValue("Asha Rao");
    expect(screen.getByPlaceholderText("Enter email")).toHaveValue(
      "asha@test.in",
    );
  });

  it("adds a table row and a staff card to the draft", async () => {
    const user = userEvent.setup();
    await renderShops();
    await enterEditMode(user);

    await user.click(screen.getByText("+ Add Table"));
    await user.click(screen.getByText("+ Add Staff"));

    // Three tables, but MobileTableCards mirrors every row into a phone card,
    // so each table control is in the DOM twice. Staff edit cards are not a
    // table and are not mirrored.
    expect(screen.getAllByPlaceholderText("Table name").length).toBe(6);
    expect(screen.getAllByPlaceholderText("Enter name").length).toBe(2);
  });

  it("discards the draft on Cancel", async () => {
    const user = userEvent.setup();
    const { calls } = await renderShops();
    await enterEditMode(user);

    const pincode = screen.getByDisplayValue("560001");
    await user.clear(pincode);
    await user.type(pincode, "999999");
    expect(fieldValue("Pincode")).toBe("999999");

    await user.click(screen.getByRole("button", { name: /cancel/i }));

    expect(fieldValue("Pincode")).toBe("560001");
    // Cancel re-seeds from the cached payload rather than issuing a request.
    expect(calls.filter((c) => c.method !== "GET")).toHaveLength(0);
  });

  it("posts the branch and its staff on Save", async () => {
    const user = userEvent.setup();
    const { calls } = await renderShops();
    await enterEditMode(user);

    const pincode = screen.getByDisplayValue("560001");
    await user.clear(pincode);
    await user.type(pincode, "560002");

    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() =>
      expect(
        calls.some((c) => c.method === "PUT" && c.url.endsWith("/branch/20")),
      ).toBe(true),
    );
    const branchPut = calls.find(
      (c) => c.method === "PUT" && c.url.endsWith("/branch/20"),
    ) as Call;
    expect(branchPut.body).toMatchObject({ pincode: "560002" });
    expect((branchPut.body as { tables: unknown[] }).tables).toHaveLength(2);

    // An existing person is updated at their own server id, never created.
    await waitFor(() =>
      expect(
        calls.some((c) => c.url.endsWith("/staff/101") && c.method === "PUT"),
      ).toBe(true),
    );
    expect(calls.some((c) => c.url.endsWith("/staff/create"))).toBe(false);

    // The page leaves edit mode once the save lands.
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /edit branch/i }),
      ).toBeInTheDocument(),
    );
  });
});

describe("Shops billing toggles", () => {
  it("operates the billing module switches from the keyboard", async () => {
    // Every one of these was a `<div onClick>`: no role, no aria-checked, no
    // tabIndex and no key handler, so the entire Billing Settings section was
    // unreachable without a mouse.
    const user = userEvent.setup();
    await renderShops();
    await enterEditMode(user);

    const qr = screen.getByRole("switch", { name: /QR Ordering/i });
    expect(qr).toHaveAttribute("aria-checked", "false");

    qr.focus();
    await user.keyboard(" ");
    expect(qr).toHaveAttribute("aria-checked", "true");

    await user.keyboard("{Enter}");
    expect(qr).toHaveAttribute("aria-checked", "false");
  });

  it("toggles a billing module when its label text is clicked", async () => {
    // The module rows were a `<label>` with no `htmlFor` and no control inside,
    // so clicking the words did nothing while the 36px switch beside them
    // worked — unlike Payment Methods, where the whole row was clickable.
    const user = userEvent.setup();
    await renderShops();
    await enterEditMode(user);

    await user.click(screen.getByText("Takeaway Billing"));

    expect(
      screen.getByRole("switch", { name: /Takeaway Billing/i }),
    ).toHaveAttribute("aria-checked", "true");
  });

  it("operates the preference switches from the keyboard", async () => {
    const user = userEvent.setup();
    await renderShops();
    await enterEditMode(user);

    const tips = screen.getByRole("switch", { name: /Customer Tips/i });
    expect(tips).toHaveAttribute("aria-checked", "false");
    tips.focus();
    await user.keyboard(" ");
    expect(tips).toHaveAttribute("aria-checked", "true");
  });

  it("keeps the switches inert outside edit mode", async () => {
    const user = userEvent.setup();
    await renderShops();

    const qr = screen.getByRole("switch", { name: /QR Ordering/i });
    expect(qr).toHaveAttribute("aria-checked", "false");
    await user.click(qr);
    expect(qr).toHaveAttribute("aria-checked", "false");
  });

  it("toggles a payment method and saves the new list", async () => {
    const user = userEvent.setup();
    const { calls } = await renderShops();
    await enterEditMode(user);

    await user.click(screen.getByText("UPI"));
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() =>
      expect(
        calls.some((c) => c.method === "PUT" && c.url.endsWith("/branch/20")),
      ).toBe(true),
    );
    const put = calls.find(
      (c) => c.method === "PUT" && c.url.endsWith("/branch/20"),
    ) as Call;
    expect(
      (put.body as { billing: { paymentMethods: string[] } }).billing
        .paymentMethods,
    ).toEqual(["Cash", "UPI"]);
  });
});

describe("Shops zero values", () => {
  const ZEROED = {
    ...BRANCH,
    tables: [{ id: 1, name: "Table One", capacity: 0, status: "AVAILABLE" }],
    users: [{ ...BRANCH.users[0], salary: 0 }],
    billing: { ...BRANCH.billing, gstPercentage: 0, serviceCharge: 0 },
  };

  it("shows a deliberate 0% GST rather than an empty field", async () => {
    // `billing.gstPercentage || ""` blanked a real zero, so a branch that
    // charges no GST looked identical to one nobody had configured.
    const user = userEvent.setup();
    await renderShops(ZEROED);

    expect(fieldValue("GST Percentage")).toBe("0%");
    expect(fieldValue("Service Charge")).toBe("0%");

    await enterEditMode(user);
    expect(fieldValue("GST Percentage")).toBe("0");
    expect(fieldValue("Service Charge")).toBe("0");
  });

  it("still leaves an unconfigured tax field empty for its placeholder", async () => {
    const user = userEvent.setup();
    await renderShops({
      ...BRANCH,
      billing: {
        ...BRANCH.billing,
        gstPercentage: null,
        serviceCharge: undefined,
      },
    });

    expect(fieldValue("GST Percentage")).toBe("—");

    await enterEditMode(user);
    expect(fieldValue("GST Percentage")).toBe("");
    expect(fieldValue("Service Charge")).toBe("");
  });

  it("shows a zero-capacity table as 0 seats, not blank", async () => {
    const user = userEvent.setup();
    await renderShops(ZEROED);

    expect(screen.getAllByText("0 seats").length).toBeGreaterThan(0);

    await enterEditMode(user);
    expect(screen.getAllByPlaceholderText("4")[0]).toHaveValue(0);
  });

  it("shows a zero salary as ₹0 rather than an em dash", async () => {
    await renderShops(ZEROED);

    expect(screen.getAllByText("₹0").length).toBeGreaterThan(0);
  });

  it("still shows an em dash for a staff member with no salary recorded", async () => {
    await renderShops({
      ...BRANCH,
      users: [{ ...BRANCH.users[0], salary: null }],
    });

    const salaryCells = screen.getAllByText("—");
    expect(salaryCells.length).toBeGreaterThan(0);
    expect(screen.queryByText("₹0")).not.toBeInTheDocument();
  });
});

describe("Shops accessibility of read-only fields", () => {
  it("renders branch details as text in view mode, not read-only inputs", async () => {
    // A `readOnly` input is announced as an editable textbox by a screen
    // reader, and offers a caret for a value that cannot be changed.
    await renderShops();

    expect(screen.queryByDisplayValue("hello@test.in")).not.toBeInTheDocument();
    expect(screen.getByText("hello@test.in")).toBeInTheDocument();
  });

  it("renders those same fields as inputs in edit mode", async () => {
    const user = userEvent.setup();
    await renderShops();
    await enterEditMode(user);

    expect(screen.getByDisplayValue("hello@test.in")).toBeInTheDocument();
  });
});

describe("Shops new-row identity", () => {
  it("keeps two staff added in the same tick apart", async () => {
    // Both rows were keyed on `Date.now()`, so two adds inside one millisecond
    // produced the same id and `updateStaffField` then wrote to both.
    const user = userEvent.setup();
    await renderShops();
    await enterEditMode(user);

    await user.click(screen.getByText("+ Add Staff"));
    await user.click(screen.getByText("+ Add Staff"));

    const nameInputs = screen.getAllByPlaceholderText("Enter name");
    expect(nameInputs).toHaveLength(3);
    await user.type(nameInputs[0], "Bela");

    expect(nameInputs[0]).toHaveValue("Bela");
    expect(nameInputs[1]).toHaveValue("");
  });

  it("does not send a client-invented id to the staff create endpoint", async () => {
    const user = userEvent.setup();
    const { calls } = await renderShops();
    await enterEditMode(user);

    await user.click(screen.getByText("+ Add Staff"));
    await user.type(screen.getAllByPlaceholderText("Enter name")[0], "Bela");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() =>
      expect(calls.some((c) => c.url.endsWith("/staff/create"))).toBe(true),
    );
    const create = calls.find((c) => c.url.endsWith("/staff/create")) as Call;
    const body = create.body as Record<string, unknown>;
    expect(body.name).toBe("Bela");
    expect(body.branchId).toBe(20);
    expect(body.restaurantId).toBe(10);
    // The server issues ids; a `Date.now()` stand-in has no business in the
    // request, and neither has the page's own draft flag.
    expect(body).not.toHaveProperty("id");
    expect(body).not.toHaveProperty("_isNew");
  });

  /**
   * The opposite of the staff case, and the reason this is a test rather than
   * a comment.
   *
   * `_isNew` reads like internal draft bookkeeping, but for PUT /branch/:id it
   * is the wire contract. The server splits the array on it:
   *
   *   const newTables   = tables.filter((t) => t._isNew && t.name)
   *   const incomingIds = tables.filter((t) => !t._isNew).map((t) => +t.id)
   *
   * creating the first group, updating the second, and deleting any existing
   * table whose id is absent from `incomingIds`. Strip the flag as "cleanup"
   * and a new table is never created — it is taken for an existing row and
   * sent to `update` under `id: NaN`. Adding a table simply stops working.
   */
  it("keeps _isNew on a new table, because the branch endpoint splits on it", async () => {
    const user = userEvent.setup();
    const { calls } = await renderShops();
    await enterEditMode(user);

    await user.click(screen.getByText("+ Add Table"));
    await user.type(screen.getAllByPlaceholderText("Table name")[0], "Patio");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() =>
      expect(
        calls.some((c) => c.method === "PUT" && c.url.endsWith("/branch/20")),
      ).toBe(true),
    );
    const put = calls.find(
      (c) => c.method === "PUT" && c.url.endsWith("/branch/20"),
    ) as Call;
    const tables = (put.body as { tables: Record<string, unknown>[] }).tables;
    const patio = tables.find((t) => t.name === "Patio") as Record<
      string,
      unknown
    >;
    expect(patio).toBeTruthy();
    expect(patio._isNew).toBe(true);
    // The rows the server already knows about keep their real ids, which is
    // what stops the server deleting them as "missing from incomingIds".
    expect(tables.find((t) => t.name === "Table One")?.id).toBe(1);
    expect(tables.find((t) => t.name === "Table One")).not.toHaveProperty(
      "_isNew",
    );
  });
});

describe("Shops empty states", () => {
  it("says so once, compactly, when there is no staff", async () => {
    await renderShops({ ...BRANCH, users: [] });

    expect(screen.getByText("0 team members")).toBeInTheDocument();
    expect(screen.getByText(/no staff added yet/i)).toBeInTheDocument();
    // One line, not a 2xl emoji over a headline over a hint.
    expect(screen.queryByText("👤")).not.toBeInTheDocument();
  });
});
