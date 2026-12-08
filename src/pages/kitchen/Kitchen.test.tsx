import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import Kitchen from "./Kitchen";
import {
  authenticatedState,
  jsonResponse,
  renderWithProviders,
} from "@/test/test-utils";

describe("Kitchen analytics page", () => {
  it("shows a loading indicator before data arrives", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {})),
    ); // never resolves
    renderWithProviders(<Kitchen />, { preloadedState: authenticatedState() });
    expect(
      screen.getByText("Loading kitchen analytics..."),
    ).toBeInTheDocument();
  });

  it("renders kitchen KPI cards once data loads", async () => {
    // jsonResponse, not a `{ json }` stand-in: fetchBaseQuery calls
    // response.clone() and reads its headers, so the hand-rolled object this
    // used to return made every query reject — and reject invisibly, because
    // the page renders its empty state either way.
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() =>
        jsonResponse({
          success: true,
          data: {
            summary: {
              totalOrders: 128,
              avgTime: 18,
              slaPercent: 92,
              fastestOrder: 6,
              peakHourLabel: "1 PM - 2 PM",
            },
            hourlyData: [],
            dailyTrend: [],
            tableTurnData: [],
            topItems: [],
            slowestOrders: [],
            orderTypeSpeeds: [],
          },
        }),
      ),
    );

    renderWithProviders(<Kitchen />, { preloadedState: authenticatedState() });

    await waitFor(() =>
      expect(
        screen.queryByText("Loading kitchen analytics..."),
      ).not.toBeInTheDocument(),
    );

    expect(screen.getByText("128")).toBeInTheDocument();
    expect(screen.getByText("18m")).toBeInTheDocument();
    expect(screen.getByText("92%")).toBeInTheDocument();
    expect(screen.getByText("6m")).toBeInTheDocument();
    expect(screen.getByText("1 PM - 2 PM")).toBeInTheDocument();
  });

  /** Renders the page against one kitchen-analytics payload. */
  const renderWith = async (summary: Record<string, unknown>, extra = {}) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() =>
        jsonResponse({
          success: true,
          data: {
            summary,
            hourlyData: [],
            dailyTrend: [],
            tableTurnData: [],
            topItems: [],
            slowestOrders: [],
            orderTypeSpeeds: [],
            ...extra,
          },
        }),
      ),
    );
    renderWithProviders(<Kitchen />, { preloadedState: authenticatedState() });
    await waitFor(() =>
      expect(screen.queryByText("Loading kitchen analytics...")).not.toBeInTheDocument(),
    );
  };

  it("does not report a red 0% SLA for a period with nothing to measure", async () => {
    // `summary.slaPercent >= 80` is false for undefined, so a branch with no
    // completed orders used to show 0% in the same red as one that missed the
    // target on every single order. Absent and nought are not the same answer.
    await renderWith({ totalOrders: 0, avgTime: 0, fastestOrder: 0 });

    const sla = screen.getByText("SLA Compliance").closest("div") as HTMLElement;
    expect(sla).toHaveTextContent("—");
    expect(sla).not.toHaveTextContent("0%");
  });

  it("still shows a genuine 0% SLA, which is a measurement", async () => {
    await renderWith({ totalOrders: 12, slaPercent: 0 });

    const sla = screen.getByText("SLA Compliance").closest("div") as HTMLElement;
    expect(sla).toHaveTextContent("0%");
  });

  it("will not predict an ETA from no completed orders", async () => {
    // Only Delivery used to check `sampleSize`; Dine-In and Takeaway printed a
    // confident prediction with "Historical avg: 0m" under it.
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const url = String(input instanceof Request ? input.url : input);
        if (url.includes("eta")) {
          return jsonResponse({
            success: true,
            data: {
              dineIn: { predictedMinutes: 14, historicalAvgMinutes: 0, sampleSize: 0 },
              takeaway: { predictedMinutes: 9, historicalAvgMinutes: 11, sampleSize: 4 },
            },
          });
        }
        return jsonResponse({
          success: true,
          data: {
            summary: { totalOrders: 5 },
            hourlyData: [],
            dailyTrend: [],
            tableTurnData: [],
            topItems: [],
            slowestOrders: [],
            orderTypeSpeeds: [],
          },
        });
      }),
    );
    renderWithProviders(<Kitchen />, { preloadedState: authenticatedState() });
    await waitFor(() =>
      expect(screen.queryByText("Loading kitchen analytics...")).not.toBeInTheDocument(),
    );

    await waitFor(() => {
      const dineIn = screen.getByText("Dine-In ETA").closest("div") as HTMLElement;
      expect(dineIn).not.toHaveTextContent("14m");
    });
    // The one with real history still reports.
    const takeaway = screen.getByText("Takeaway ETA").closest("div") as HTMLElement;
    expect(takeaway).toHaveTextContent("9m");
  });
});
