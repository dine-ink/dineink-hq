import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import EquipmentList from "./EquipmentList";
import {
  authenticatedState,
  jsonResponse,
  renderWithProviders,
  requestUrl,
} from "@/test/test-utils";

/**
 * Equipment is where warranty and service dates live, and both tiles above the
 * table are counts of how urgent those dates are. The urgency rule is the thing
 * worth pinning: it decides a colour, a count and a warning banner, and it runs
 * over date-only strings against a live clock, which is where these go wrong.
 */

/** "YYYY-MM-DD", `offset` days from today by the local calendar. */
const dayOffset = (offset: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const item = (over: Record<string, unknown> = {}) => ({
  id: 1,
  restaurantId: 10,
  branchId: 20,
  name: "Walk-in Freezer",
  category: "Refrigeration",
  capacity: null,
  volume: null,
  itemCapacityCount: null,
  powerConsumptionKw: null,
  purchasePrice: null,
  purchaseDate: null,
  emiScheduleId: null,
  installationDate: null,
  warrantyExpiryDate: null,
  expectedLifespanMonths: null,
  serviceProviderName: null,
  serviceProviderContact: null,
  nextMaintenanceDate: null,
  maintenanceNotes: null,
  isActive: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  emiSchedule: null,
  ...over,
});

const render = async (equipment: unknown[], maintenanceDue: unknown[] = []) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = requestUrl(input);
      return jsonResponse({
        success: true,
        data: url.includes("maintenance-due") ? maintenanceDue : equipment,
      });
    }),
  );
  renderWithProviders(<EquipmentList />, { preloadedState: authenticatedState() });
  await waitFor(() => expect(screen.getByText("All Equipment")).toBeInTheDocument());
};

/**
 * The whole MetricCard whose label is `label`.
 *
 * `closest("div")` is not enough: the card puts its `sub` line in a sibling of
 * the block holding the label and the value, so the nearest common ancestor is
 * the card itself — label <p> → inner div → flex row → card.
 */
const tile = (label: string): HTMLElement => {
  let el: HTMLElement | null = screen.getByText(label).parentElement;
  for (let i = 0; i < 2 && el?.parentElement; i += 1) el = el.parentElement;
  return el as HTMLElement;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("EquipmentList — the warranty tile", () => {
  it("counts a warranty that has already lapsed", async () => {
    // This is the regression. The tile counted only "expiring within 30 days",
    // so equipment already OUT of warranty — the state you can do nothing about
    // and most need to know — was counted nowhere, and a branch full of lapsed
    // warranties read "0".
    await render([
      item({ id: 1, name: "Freezer", warrantyExpiryDate: dayOffset(-40) }),
      item({ id: 2, name: "Oven", warrantyExpiryDate: dayOffset(-5) }),
    ]);

    const warranty = tile("Warranty");
    expect(warranty).toHaveTextContent("2");
    expect(warranty).toHaveTextContent("2 already expired");
  });

  it("separates lapsed from merely expiring", async () => {
    await render([
      item({ id: 1, name: "Freezer", warrantyExpiryDate: dayOffset(-10) }),
      item({ id: 2, name: "Oven", warrantyExpiryDate: dayOffset(10) }),
      item({ id: 3, name: "Mixer", warrantyExpiryDate: dayOffset(400) }),
    ]);

    const warranty = tile("Warranty");
    // The far-future one is in neither group.
    expect(warranty).toHaveTextContent("2");
    expect(warranty).toHaveTextContent("1 already expired");
    expect(warranty).toHaveTextContent("1 within 30 days");
  });

  it("says nothing is expiring when nothing is", async () => {
    await render([item({ warrantyExpiryDate: dayOffset(400) })]);
    expect(tile("Warranty")).toHaveTextContent("none expiring soon");
  });
});

describe("EquipmentList — date urgency in the table", () => {
  it("treats a date falling today as due, not as overdue", async () => {
    // The old rule compared a UTC-midnight date against a live timestamp, so
    // in IST "expires today" produced Math.ceil(-0.2) === -0, and `-0 < 0` is
    // false — the boundary depended on what time the page was opened.
    await render([item({ name: "Fryer", warrantyExpiryDate: dayOffset(0) })]);

    const row = screen.getByText("Fryer").closest("tr") as HTMLElement;
    expect(within(row).getByText("today")).toBeInTheDocument();
  });

  it("shows how long ago a date passed", async () => {
    await render([item({ name: "Fryer", warrantyExpiryDate: dayOffset(-3) })]);
    const row = screen.getByText("Fryer").closest("tr") as HTMLElement;
    expect(within(row).getByText("3d ago")).toBeInTheDocument();
  });

  it("renders a dash, not 'Invalid Date', for an unparseable date", async () => {
    await render([item({ name: "Fryer", warrantyExpiryDate: "not-a-date" })]);
    expect(screen.queryByText(/Invalid Date/)).not.toBeInTheDocument();
  });

  it("does not flag decommissioned equipment as due for service", async () => {
    // The maintenance-due endpoint filters on isActive, so an inactive item
    // with an overdue date was a red dot the tile above could never account
    // for. The date still shows — it is on file — but without the urgency.
    await render([
      item({ name: "Old Fryer", isActive: false, nextMaintenanceDate: dayOffset(-10) }),
    ]);

    const row = screen.getByText("Old Fryer").closest("tr") as HTMLElement;
    expect(within(row).getByText("10d ago")).toBeInTheDocument();
    expect(row.querySelector(".bg-red-600")).toBeNull();
  });

  it("renders a dash when no date is set at all", async () => {
    await render([item({ name: "Fryer", warrantyExpiryDate: null })]);
    const row = screen.getByText("Fryer").closest("tr") as HTMLElement;
    expect(within(row).getAllByText("—").length).toBeGreaterThan(0);
  });
});
