import { useState } from "react";
import { ScaleIcon, UserGroupIcon } from "@heroicons/react/24/outline";
import { Alert, MetricCard } from "@/design";
import { Panel, SkeletonRows } from "@/components/common/dashboardUi";
import { useLaborQuery, useLaborScope } from "./useLaborApi";
import MobileTableCards from "@/components/common/MobileTableCards";
import { confirmAction } from "@/utils/confirmAction";

// Calibration: comparing the labor standards an owner entered against what the
// kitchen actually did. The honesty of this tab matters more than its numbers —
// order duration is wall clock, which includes queue wait and parallel cooking,
// so only RELATIVE per-item differences are recoverable. The UI says so.

/**
 * Control styling, local on purpose — see StationsTab for the long version:
 * @/design's <Button size="sm"> is h-8 with a shadow, and a className cannot
 * shrink it, because Tailwind emits the taller rule last and it wins.
 */
const HEAD_BTN_PRIMARY =
  "flex h-7 items-center gap-1 bg-[#b10000] px-2 text-[11px] font-semibold text-white transition hover:bg-[#950000] disabled:opacity-40";
const TH = "whitespace-nowrap px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wide text-gray-500";
// Figures and the word above them line up on the same edge, or the column stops
// reading as a column.
const TH_NUM = `${TH} text-right`;

interface CalibrationItem {
  menuItemId: number;
  itemName: string;
  factor: number;
  observationCount: number;
  stations: {
    stationId: number;
    code: string;
    standardMinutes: number;
    suggestedMinutes: number;
    observedMinutes: number | null;
    observationCount: number;
  }[];
}

interface CalibrationResponse {
  trailingDays: number;
  ordersConsidered: number;
  ordersUsable: number;
  maxConcurrencyUsed: number;
  applied: boolean;
  items: CalibrationItem[];
  staffThroughput: {
    userId: number;
    name: string;
    hoursOnShift: number;
    ordersCompletedDuringShift: number;
    ordersPerHour: number;
    branchAverageOrdersPerHour: number;
    relativeIndex: number;
  }[];
  staffThroughputCaveat: string;
}

export default function CalibrationTab() {
  const { restaurantId, branchId, request } = useLaborScope();
  const [days, setDays] = useState(60);

  const path = restaurantId && branchId ? `/${restaurantId}/${branchId}/calibration?days=${days}` : null;
  const { data, loading, error, reload } = useLaborQuery<CalibrationResponse>(path);

  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const apply = async () => {
    const confirmed = await confirmAction({
      title: "Record these measured times against your labor standards?",
      message:
        "Your entered standards are not overwritten — the measured figures are stored alongside them, and the plan only starts using a measured time once it has 20+ observations.",
      tone: "primary",
      confirmLabel: "Record",
    });
    if (!confirmed) return;
    setBusy(true);
    setActionError(null);
    try {
      const result = await request(`/${restaurantId}/${branchId}/calibration/apply`, {
        method: "POST",
        body: JSON.stringify({ days }),
      });
      reload();
      setNotice(`Recorded measured times for ${result.items.length} item(s).`);
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const usablePercent =
    data && data.ordersConsidered > 0 ? Math.round((data.ordersUsable / data.ordersConsidered) * 100) : 0;

  return (
    <div className="space-y-2">
      {/* The tab's <h3> is gone — the page header already names it. What is left
          is the one sentence saying what the tab does, on the same line as the
          two controls that drive it. */}
      <div className="flex flex-col gap-2 border border-gray-200 bg-white px-3 py-1.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-3xl text-[11px] text-gray-500">
          Checks your entered labor standards against completed order times, and flags the items that are
          relatively slower or faster than you assumed.
        </p>
        <div className="flex shrink-0 items-center gap-1.5">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="h-7 border border-gray-200 bg-white px-2 text-[11px] font-semibold tabular-nums text-gray-700 outline-none focus:border-[#b10000]"
            aria-label="Calibration window"
          >
            {[30, 60, 90, 180].map((d) => (
              <option key={d} value={d}>
                Last {d} days
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={apply}
            disabled={busy || !data || data.items.length === 0}
            className={HEAD_BTN_PRIMARY}
          >
            Record measured times
          </button>
        </div>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {actionError && (
        <Alert variant="danger" title="Could not apply calibration" onDismiss={() => setActionError(null)}>
          {actionError}
        </Alert>
      )}
      {error && <Alert variant="danger" title="Could not load calibration">{error}</Alert>}

      {loading && (
        <Panel title="Comparing standards against order history">
          <SkeletonRows count={5} />
        </Panel>
      )}

      {!loading && data && (
        <>
          <Alert variant="info" title="What this can and cannot measure">
            An order's duration is one number covering several items, and it includes queue wait as well as
            hands-on work — so the <strong>absolute</strong> level of minutes is not recoverable from it. Only{" "}
            <strong>relative</strong> differences between items are, and the factors below are centred so the
            typical item sits at 1.00. A factor of 1.30 means "this item runs 30% longer than your standard
            relative to the rest of the menu", not "add 30% to every standard".
          </Alert>

          <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
            <MetricCard
              label="Orders Considered"
              value={data.ordersConsidered.toLocaleString("en-IN")}
              sub={`completed in the last ${data.trailingDays} days`}
              status="info"
            />
            <MetricCard
              label="Orders Used"
              value={data.ordersUsable.toLocaleString("en-IN")}
              sub={`${usablePercent}% — only quiet-kitchen orders qualify`}
              status={usablePercent >= 20 ? "success" : "warning"}
            />
            <MetricCard
              label="Items Measured"
              value={data.items.length}
              sub="with enough appearances to compare"
              status="secondary"
            />
            <MetricCard
              label="Queue Cutoff"
              value={`≤ ${data.maxConcurrencyUsed}`}
              sub="other orders open when the ticket started"
              status="neutral"
            />
          </div>

          {data.ordersUsable === 0 && (
            <Alert variant="warning" title="No orders qualified for calibration">
              Calibration only uses orders cooked when at most {data.maxConcurrencyUsed} other orders were open,
              because otherwise the duration is mostly queue wait rather than cooking. Either this kitchen is
              always busy, or there aren't enough completed orders with station standards yet.
            </Alert>
          )}

          {data.items.length > 0 && (
            <Panel title="Suggested Corrections" icon={ScaleIcon}>
              <p className="border-b border-gray-100 px-3 py-1.5 text-[11px] text-gray-500">
                Biggest disagreements first. Anything near 1.00 means your entered standard already matches
                what the kitchen does.
              </p>
              <div className="overflow-x-auto">
                <MobileTableCards>
                  <table className="min-w-full text-[12px]">
                    <thead className="bg-gray-50">
                      <tr className="border-b border-gray-200">
                        <th className={TH}>Item</th>
                        <th className={TH_NUM}>Factor</th>
                        <th className={TH_NUM}>Observations</th>
                        <th className={TH}>Per-station standard → measured</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {data.items.map((item) => {
                        const off = Math.abs(item.factor - 1);
                        return (
                          <tr key={item.menuItemId}>
                            <td className="px-3 py-1.5 font-semibold text-gray-900">{item.itemName}</td>
                            <td className="px-3 py-1.5 text-right">
                              <span
                                className={`font-bold tabular-nums ${
                                  off < 0.1
                                    ? "text-emerald-600"
                                    : item.factor > 1
                                      ? "text-red-600"
                                      : "text-blue-600"
                                }`}
                              >
                                {item.factor.toFixed(2)}×
                              </span>
                              <p className="text-[10px] text-gray-400">
                                {off < 0.1
                                  ? "standard is right"
                                  : item.factor > 1
                                    ? "slower than entered"
                                    : "faster than entered"}
                              </p>
                            </td>
                            <td className="px-3 py-1.5 text-right tabular-nums text-gray-500">
                              {item.observationCount}
                              {item.observationCount < 20 && (
                                <p className="text-[10px] text-amber-600">below the 20 needed to be used</p>
                              )}
                            </td>
                            <td className="px-3 py-1.5">
                              {/* Each station used to be a filled grey chip, so a
                                  six-station item was six blocks on every row.
                                  Plain text with the code greyed reads the same
                                  and lets the minutes stay the loud part. */}
                              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-gray-500">
                                {item.stations.map((s) => (
                                  <span key={s.stationId} className="whitespace-nowrap">
                                    <span className="font-mono text-gray-400">{s.code}</span>{" "}
                                    <span className="tabular-nums">{s.standardMinutes}m</span> →{" "}
                                    <strong className="tabular-nums text-gray-900">{s.suggestedMinutes}m</strong>
                                  </span>
                                ))}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </MobileTableCards>
              </div>
            </Panel>
          )}

          {/* Per-employee throughput — carefully framed */}
          {data.staffThroughput.length > 0 && (
            <Panel title="Shift Throughput by Staff Member" icon={UserGroupIcon}>
              <p className="border-b border-gray-100 px-3 py-1.5 text-[11px] text-gray-500">
                Orders the kitchen completed while each person was clocked in.
              </p>
              <div className="overflow-x-auto">
                <MobileTableCards>
                  <table className="min-w-full text-[12px]">
                    <thead className="bg-gray-50">
                      <tr className="border-b border-gray-200">
                        <th className={TH}>Staff</th>
                        <th className={TH_NUM}>Hours on shift</th>
                        <th className={TH_NUM}>Orders during shift</th>
                        <th className={TH_NUM}>Orders/hr</th>
                        <th className={TH_NUM}>vs branch average</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {data.staffThroughput.map((s) => (
                        <tr key={s.userId}>
                          <td className="px-3 py-1.5 font-semibold text-gray-900">{s.name}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-gray-500">
                            {s.hoursOnShift.toFixed(1)}
                          </td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-gray-500">
                            {s.ordersCompletedDuringShift}
                          </td>
                          <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-gray-900">
                            {s.ordersPerHour.toFixed(2)}
                          </td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-gray-500">
                            {s.relativeIndex.toFixed(2)}×
                            <span className="ml-1 text-[10px] text-gray-400">
                              (avg {s.branchAverageOrdersPerHour.toFixed(2)}/hr)
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </MobileTableCards>
              </div>
              {/* The caveat keeps its amber, but as a dot and coloured text
                  rather than a tinted strip — it has to be read, not just
                  noticed, and a filled block invites skipping. */}
              <div className="flex items-start gap-1.5 border-t border-gray-200 px-3 py-2">
                <span className="mt-1 h-2 w-2 shrink-0 bg-amber-500" aria-hidden="true" />
                <div>
                  <p className="text-[11px] font-semibold text-amber-800">Not an individual speed rating</p>
                  <p className="text-[11px] text-amber-700">{data.staffThroughputCaveat}</p>
                </div>
              </div>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
