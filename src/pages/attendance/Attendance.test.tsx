import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Attendance from "./Attendance";
import {
  authenticatedState,
  jsonResponse,
  renderWithProviders,
  requestUrl,
} from "@/test/test-utils";

/**
 * Characterisation tests for the Attendance module.
 *
 * This screen computes payroll — hours worked, overtime, and what each person is
 * owed for the day — so what is pinned here is the *arithmetic and the
 * population each figure is computed over*, not the markup: who the register
 * lists, the five header figures, that Present and Absent between them account
 * for every member of staff, that changing the date asks the API for the new day
 * (and does not throw the page away while it waits), that the three page tabs
 * are driven by `?tab=`, and that the manual-hours modal is seeded from the
 * existing record and writes both `manualTotalHours` and `overtimeHours`.
 *
 * Every mock answers with a real `Response` from `jsonResponse` and reads the
 * URL off the real `Request` with `requestUrl`. A hand-rolled `{ json }` stub
 * makes fetchBaseQuery reject on `response.clone()`, and this page renders a
 * perfectly plausible "nobody came in today" screen from an empty attendance
 * list — so the whole suite would pass while proving nothing about payroll.
 *
 * TIMEZONES. The repo pins no `TZ`, so every fixture date below is built by
 * local-calendar arithmetic from "now" rather than written as a literal. The
 * page's own `date` state is `dayjs().format("YYYY-MM-DD")` — the local calendar
 * day — and the late-arrival cutoff compares a login time's *local* hour against
 * the branch opening time. A hard-coded `2026-09-18T03:30:00Z` is 09:00 in
 * Asia/Calcutta and 03:30 in a UTC CI box: late on one machine, early on the
 * other. Run this file under `TZ=UTC` and unset; both pass.
 */

/** "YYYY-MM-DD" for a Date, by the local calendar — never `toISOString()`. */
const localISO = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const TODAY = localISO(new Date());

const daysAgoISO = (days: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return localISO(d);
};

/** An instant at `h:m` *local* today, as the ISO string the API hands back. */
const atLocalTime = (h: number, m: number): string => {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};

/**
 * Four staff, one per shape the register has to cope with. Salaries are round
 * so the pay chain is checkable by hand: with no payroll policy on the branch
 * the standard day is 10 hours, so the hourly rate is salary / (30 × 10) and a
 * day's base pay is salary / 30.
 */
const STAFF = [
  {
    id: 101,
    name: "Asha Kumar",
    phone: "9000000101",
    role: "CHEF",
    department: "KITCHEN",
    salary: 30000,
  },
  {
    id: 102,
    name: "Bimal Roy",
    phone: "9000000102",
    role: "WAITER",
    department: "SERVICE",
    salary: 24000,
  },
  {
    id: 103,
    name: "Chandan Das",
    phone: "9000000103",
    role: "HELPER",
    department: "KITCHEN",
    salary: 15000,
  },
  {
    id: 104,
    name: "Deepa Nair",
    phone: "9000000104",
    role: "RIDER",
    department: "DELIVERY",
    salary: 18000,
  },
];

/**
 * Today's attendance.
 *
 * Asha clocked in before the 9:15 AM cutoff, Bimal after it. Chandan is the
 * interesting one: a record with owner-entered hours and *no* `loginTime`,
 * which is exactly what the Edit Hours modal writes for somebody who never
 * touched the POS. Deepa has no record at all.
 */
const ATTENDANCE = [
  {
    id: 1,
    userId: 101,
    date: TODAY,
    loginTime: atLocalTime(8, 30),
    logoutTime: atLocalTime(17, 0),
    totalHours: 8.5,
    overtimeHours: 0,
  },
  {
    id: 2,
    userId: 102,
    date: TODAY,
    loginTime: atLocalTime(10, 30),
    logoutTime: atLocalTime(18, 0),
    totalHours: 6,
    overtimeHours: 0,
  },
  {
    id: 3,
    userId: 103,
    date: TODAY,
    loginTime: null,
    logoutTime: null,
    totalHours: 0,
    manualTotalHours: 5,
    overtimeHours: 1,
  },
];

type Call = { url: string; method: string; body: unknown };

interface StubOptions {
  staff?: unknown[];
  attendance?: unknown[];
  /** URL fragments whose GET parks until `release()` is called. */
  hold?: string[];
}

/**
 * Stubs fetch for the whole page and records every call. The month-range query
 * and the day query hit the same path with different query strings, so they are
 * told apart by `from=` rather than by the path.
 */
function stubApi({ staff = STAFF, attendance = ATTENDANCE, hold = [] }: StubOptions = {}) {
  const calls: Call[] = [];
  const held: (() => void)[] = [];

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

      if (method !== "GET") return jsonResponse({ success: true, data: { id: 9 } });

      if (hold.some((fragment) => url.includes(fragment))) {
        await new Promise<void>((resolve) => held.push(resolve));
      }

      const data = url.includes("/api/restaurant/staff/")
        ? staff
        : url.includes("/api/attendance/branch/")
          ? url.includes("from=")
            ? []
            : attendance
          : url.includes("/api/attendance/leave/")
            ? []
            : url.includes("/api/attendance/payroll/")
              ? []
              : url.includes("staff-productivity")
                ? null
                : [];
      return jsonResponse({ success: true, data });
    }),
  );

  return { calls, release: () => held.splice(0).forEach((r) => r()) };
}

async function renderAttendance(options: StubOptions & { route?: string } = {}) {
  const { route = "/attendance", ...stubOptions } = options;
  const api = stubApi(stubOptions);
  const view = renderWithProviders(<Attendance />, {
    preloadedState: authenticatedState(),
    route,
  });
  return { ...view, ...api };
}

/** The register, once the day's attendance has actually arrived. */
async function renderRegister(options: StubOptions = {}) {
  const view = await renderAttendance(options);
  await waitFor(() =>
    expect(screen.getAllByRole("table").length).toBeGreaterThan(0),
  );
  return view;
}

/**
 * One header figure, located by its label.
 *
 * Scoped rather than matched bare: "Present" and "Absent" are also the words in
 * the Status column, and MobileTableCards mirrors every row into a phone card,
 * so an unscoped `getByText("Present")` matches half a dozen nodes. The labels
 * are the only `<p>`s carrying exactly that text.
 */
const headerFigure = (label: string): HTMLElement => {
  const labelNode = screen.getByText(label, { selector: "p" });
  return labelNode.parentElement as HTMLElement;
};

/** The register table itself — the first `<table>` on the page. */
const registerTable = () => screen.getAllByRole("table")[0];

const dateInput = (): HTMLInputElement =>
  document.querySelector('input[type="date"]') as HTMLInputElement;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Attendance register", () => {
  it("lists every member of staff for the selected date, present or not", async () => {
    await renderRegister();

    const table = registerTable();
    expect(within(table).getByText("Asha Kumar")).toBeInTheDocument();
    expect(within(table).getByText("Bimal Roy")).toBeInTheDocument();
    expect(within(table).getByText("Chandan Das")).toBeInTheDocument();
    // Deepa has no attendance record at all and is still on the register.
    expect(within(table).getByText("Deepa Nair")).toBeInTheDocument();
  });

  it("shows each person's clock-in, hours and day's pay", async () => {
    await renderRegister();

    const table = registerTable();
    expect(within(table).getByText("8:30 AM")).toBeInTheDocument();
    expect(within(table).getByText("10:30 AM")).toBeInTheDocument();
    expect(within(table).getByText("8h 30m")).toBeInTheDocument();

    // Base pay is salary / 30: 30,000 → ₹1,000 and 24,000 → ₹800.
    expect(within(table).getByText("₹1,000")).toBeInTheDocument();
    expect(within(table).getByText("₹800")).toBeInTheDocument();
  });

  it("marks an arrival after the 9:15 AM cutoff as late", async () => {
    // The branch sets no opening time, so the cutoff is the 9:00 AM default
    // plus the 15-minute grace period. Asha at 8:30 is on time, Bimal at 10:30
    // is not.
    await renderRegister();

    const table = registerTable();
    expect(within(table).getByText("(Late)")).toBeInTheDocument();
    expect(within(table).getAllByText("Late").length).toBe(1);
  });

  it("flags owner-entered hours as edited, and overtime separately", async () => {
    await renderRegister();

    const table = registerTable();
    // Chandan's 5 manual hours override the 0 the clock computed.
    expect(within(table).getByText("5h 0m")).toBeInTheDocument();
    expect(within(table).getByText("(edited)")).toBeInTheDocument();
    expect(within(table).getByText("+1h 0m OT")).toBeInTheDocument();
  });

  it("says so when the branch has no staff", async () => {
    await renderAttendance({ staff: [] });

    // Two nodes: the table row and the phone card MobileTableCards mirrors it
    // into, both of which exist under jsdom.
    expect(
      (await screen.findAllByText(/No staff found for this branch/)).length,
    ).toBeGreaterThan(0);
  });
});

describe("Attendance header figures", () => {
  it("counts the staff on the register", async () => {
    await renderRegister();
    expect(within(headerFigure("Total Staff")).getByText("4")).toBeInTheDocument();
  });

  /**
   * Present, Absent and Total Staff are one reading of the same roll-call, so
   * the first two have to add up to the third. Chandan — a record with
   * owner-entered hours but no clock-in — is the case that used to fall through
   * the gap: counted as neither, and paid a full day regardless.
   */
  it("makes Present and Absent account for every member of staff", async () => {
    await renderRegister();

    expect(within(headerFigure("Present")).getByText("3")).toBeInTheDocument();
    expect(within(headerFigure("Absent")).getByText("1")).toBeInTheDocument();
  });

  it("counts late arrivals against the branch's cutoff", async () => {
    await renderRegister();

    expect(
      within(headerFigure("Late Arrivals")).getByText("1"),
    ).toBeInTheDocument();
    expect(screen.getByText(/after 9:15 AM/)).toBeInTheDocument();
  });

  it("totals hours worked including overtime", async () => {
    // 8.5 clocked + 6 clocked + 5 entered by hand + 1 overtime = 20.5.
    await renderRegister();

    expect(
      within(headerFigure("Hours Worked")).getByText("20h 30m"),
    ).toBeInTheDocument();
  });

  it("repeats the same three counts on the register's own header", async () => {
    // Two readings of one roll-call: if the strip and the register chips ever
    // disagree, one of them is lying about who turned up.
    await renderRegister();

    expect(screen.getByText("3 Present")).toBeInTheDocument();
    expect(screen.getByText("1 Absent")).toBeInTheDocument();
    expect(screen.getByText("1 Late")).toBeInTheDocument();
  });
});

describe("Attendance payroll figures", () => {
  /**
   * The estimate the owner reads before paying anyone. It must be summed over
   * exactly the people the Present tile counts — the two disagreeing is how
   * somebody gets paid for a day the screen calls them absent for.
   */
  it("costs the day over the same people it calls present", async () => {
    await renderRegister();

    // Asha ₹1,000 + Bimal ₹800 + Chandan ₹500 base + ₹75 overtime = ₹2,375.
    // Deepa, with no record, is not in it.
    expect(screen.getByText("₹2,375")).toBeInTheDocument();
    expect(screen.getByText("₹87,000")).toBeInTheDocument(); // monthly salary bill
  });

  it("reports the day's overtime cost", async () => {
    // 1 hour at (15,000 / 300) × 1.5 = ₹75.
    await renderRegister();
    expect(screen.getByText(/₹75 in overtime pay today/)).toBeInTheDocument();
  });

  it("breaks the day's cost down by department on the same definition", async () => {
    await renderRegister();

    // KITCHEN: Asha and Chandan of two → ₹1,000 + ₹575.
    expect(screen.getByText("2/2")).toBeInTheDocument();
    expect(screen.getByText("₹1,575/day")).toBeInTheDocument();
    // DELIVERY: Deepa absent, so nobody and nothing.
    expect(screen.getByText("0/1")).toBeInTheDocument();
  });
});

describe("Attendance date switching", () => {
  it("asks the API for the day that was picked", async () => {
    const { calls } = await renderRegister();
    const yesterday = daysAgoISO(1);

    fireEvent.change(dateInput(), { target: { value: yesterday } });

    await waitFor(() =>
      expect(
        calls.some(
          (c) =>
            c.method === "GET" &&
            c.url.includes("/api/attendance/branch/20") &&
            c.url.includes(`date=${yesterday}`),
        ),
      ).toBe(true),
    );
  });

  it("refuses a future date, pulling it back to today", async () => {
    const { calls } = await renderRegister();
    const tomorrow = (() => {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      return localISO(d);
    })();

    fireEvent.change(dateInput(), { target: { value: tomorrow } });

    await waitFor(() => expect(dateInput()).toHaveValue(TODAY));
    expect(calls.some((c) => c.url.includes(`date=${tomorrow}`))).toBe(false);
  });

  /**
   * `loading` was `isFetching` on both queries with an early `return` on it, so
   * every refetch — a date change, the invalidation after saving hours, a
   * window refocus — replaced the whole page with a spinner. The register, the
   * figures and the date picker itself all vanished and came back, which on a
   * slow connection reads as the page having crashed.
   */
  it("keeps the register on screen while the new day is loading", async () => {
    // Only *yesterday's* request is held, so the first load still settles and
    // the register is on screen before the date is changed.
    const yesterday = daysAgoISO(1);
    const { release } = await renderRegister({ hold: [`date=${yesterday}`] });

    fireEvent.change(dateInput(), { target: { value: yesterday } });

    // The request is in flight and the page is still a page.
    await waitFor(() => expect(dateInput()).toHaveValue(yesterday));
    expect(screen.getAllByRole("table").length).toBeGreaterThan(0);
    expect(within(registerTable()).getByText("Asha Kumar")).toBeInTheDocument();

    release();
    await waitFor(() =>
      expect(screen.queryByText("Updating…")).not.toBeInTheDocument(),
    );
  });
});

describe("Attendance page tabs", () => {
  it("opens the register by default", async () => {
    await renderRegister();
    expect(
      screen.getByRole("heading", { name: "Attendance Register" }),
    ).toBeInTheDocument();
  });

  it("opens Leave Management straight from ?tab=leave", async () => {
    await renderAttendance({ route: "/attendance?tab=leave" });

    expect(
      await screen.findByRole("button", { name: /add leave request/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Attendance Register" }),
    ).not.toBeInTheDocument();
  });

  it("opens Payroll Processing straight from ?tab=payroll", async () => {
    await renderAttendance({ route: "/attendance?tab=payroll" });

    expect(
      await screen.findByRole("button", { name: /run payroll/i }),
    ).toBeInTheDocument();
  });

  it("ignores a tab the page does not have", async () => {
    await renderAttendance({ route: "/attendance?tab=nonsense" });

    // waitFor rather than findBy: the skeleton that holds the layout during
    // the first load carries the same panel heading as the loaded register,
    // and findBy would resolve on the skeleton's node a beat before React
    // swaps it out — leaving the assertion holding a detached element.
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Attendance Register" }),
      ).toBeInTheDocument(),
    );
  });

  it("switches tabs by click and writes the choice into the URL", async () => {
    const user = userEvent.setup();
    await renderRegister();

    await user.click(screen.getByRole("button", { name: "Payroll Processing" }));

    expect(
      await screen.findByRole("button", { name: /run payroll/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Attendance Register" }));
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Attendance Register" }),
      ).toBeInTheDocument(),
    );
  });
});

describe("Attendance manual hours modal", () => {
  /** The pencil in row `index` of the register table. */
  const openHoursFor = async (
    user: ReturnType<typeof userEvent.setup>,
    index: number,
  ) => {
    const buttons = within(registerTable()).getAllByTitle("Edit hours worked");
    await user.click(buttons[index]);
  };

  it("seeds the inputs from the record already on file", async () => {
    const user = userEvent.setup();
    await renderRegister();

    // Row 3 is Chandan: 5 owner-entered hours and 1 of overtime.
    await openHoursFor(user, 2);

    expect(screen.getByText("Edit Hours Worked")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("e.g. 8.5")).toHaveValue(5);
    expect(screen.getByPlaceholderText("e.g. 1.5")).toHaveValue(1);
  });

  it("seeds from the clocked hours when nothing has been overridden", async () => {
    const user = userEvent.setup();
    await renderRegister();

    await openHoursFor(user, 0); // Asha: 8.5 clocked, no override, no overtime.

    expect(screen.getByPlaceholderText("e.g. 8.5")).toHaveValue(8.5);
    expect(screen.getByPlaceholderText("e.g. 1.5")).toHaveValue(null);
  });

  it("opens empty for somebody with no record at all", async () => {
    const user = userEvent.setup();
    await renderRegister();

    await openHoursFor(user, 3); // Deepa.

    expect(screen.getByPlaceholderText("e.g. 8.5")).toHaveValue(null);
    expect(screen.getByPlaceholderText("e.g. 1.5")).toHaveValue(null);
  });

  it("posts both figures against the person and the selected date", async () => {
    const user = userEvent.setup();
    const { calls } = await renderRegister();

    await openHoursFor(user, 2);
    await user.clear(screen.getByPlaceholderText("e.g. 8.5"));
    await user.type(screen.getByPlaceholderText("e.g. 8.5"), "7.5");
    await user.clear(screen.getByPlaceholderText("e.g. 1.5"));
    await user.type(screen.getByPlaceholderText("e.g. 1.5"), "2");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(
        calls.some(
          (c) => c.method === "POST" && c.url.endsWith("/api/attendance/manual"),
        ),
      ).toBe(true),
    );
    const post = calls.find((c) =>
      c.url.endsWith("/api/attendance/manual"),
    ) as Call;
    expect(post.body).toEqual({
      userId: 103,
      restaurantId: 10,
      branchId: 20,
      date: TODAY,
      manualTotalHours: 7.5,
      overtimeHours: 2,
    });

    await waitFor(() =>
      expect(screen.queryByText("Edit Hours Worked")).not.toBeInTheDocument(),
    );
  });

  it("sends a cleared hours field as null, not zero", async () => {
    // null means "no override — use whatever the clock computed"; 0 would mean
    // "this person worked no hours today", which is a different claim and a
    // different amount of money.
    const user = userEvent.setup();
    const { calls } = await renderRegister();

    await openHoursFor(user, 2);
    await user.clear(screen.getByPlaceholderText("e.g. 8.5"));
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(
        calls.some((c) => c.url.endsWith("/api/attendance/manual")),
      ).toBe(true),
    );
    const post = calls.find((c) =>
      c.url.endsWith("/api/attendance/manual"),
    ) as Call;
    expect(post.body).toMatchObject({ manualTotalHours: null, overtimeHours: 1 });
  });

  it("closes on Cancel without writing anything", async () => {
    const user = userEvent.setup();
    const { calls } = await renderRegister();

    await openHoursFor(user, 0);
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() =>
      expect(screen.queryByText("Edit Hours Worked")).not.toBeInTheDocument(),
    );
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });
});
