import { useNavigate } from "react-router-dom";
import { useAppSelector } from "@/store";
import { useGetDashboardOverviewQuery } from "@/store/api/dashboardApi";
import { Button, LoadingOverlay, EmptyState } from "@/design";
import { ChartBarIcon, ArrowRightIcon } from "@heroicons/react/24/outline";
import { Panel } from "@/components/common/dashboardUi";

// Payment-method revenue mix already exists as the "Payment Split" panel on
// the main Dashboard (fed by /api/analytics/:restaurantId/
// restaurantDashboardOverview). Rather than fabricate a separate banking
// analytics endpoint, this tab reads the same payload for a quick preview
// and links out to the full Dashboard for the complete view — no new
// backend endpoint invented here.
export default function PaymentAnalyticsTab() {
  const navigate = useNavigate();
  const { from, to, preset } = useAppSelector((s) => s.dateRange);
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);

  /**
   * The same overview Dashboard and Reports read, so this shares their cache
   * entry rather than issuing a fourth request for it. Only the payment split
   * is wanted here.
   */
  const { data: overview, isFetching: loading } = useGetDashboardOverviewQuery(
    {
      restaurantId: user?.restaurantId as number,
      branchId: selectedBranch?.id as number,
      preset,
      from,
      to,
    },
    { skip: !user?.restaurantId || !selectedBranch?.id },
  );
  const paymentSplit: Record<string, number> | null =
    overview?.paymentSplit ?? null;

  if (loading) return <LoadingOverlay label="Loading payment analytics..." />;

  // Sorted biggest-first: the ranking is the finding, and object key order is
  // whatever the API happened to serialise.
  const entries = Object.entries(paymentSplit || {})
    .map(([key, value]) => [key, Number(value) || 0] as const)
    .sort((a, b) => b[1] - a[1]);
  const max = Math.max(...entries.map(([, v]) => v), 1);
  const total = entries.reduce((sum, [, v]) => sum + v, 0);
  const rupees = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;

  return (
    <div className="flex flex-col gap-2">
      {entries.length === 0 ? (
        <EmptyState
          icon={ChartBarIcon}
          title="No payment method data for this period"
          description="Revenue by payment method (Cash / Card / UPI / etc.) shows up here once bills are recorded. See the Payment Split panel on the main Dashboard for the full view."
          action={{ label: "Go to Dashboard", onClick: () => navigate("/dashboard") }}
        />
      ) : (
        <Panel
          title={`Payment split — ${from} → ${to}`}
          trailing={
            <Button
              size="sm"
              variant="outline"
              rightIcon={<ArrowRightIcon className="h-3.5 w-3.5" />}
              onClick={() => navigate("/dashboard")}
              className="shrink-0"
            >
              View full Dashboard
            </Button>
          }
        >
          {/* Divided rows, not one tinted card per method — and each row now
              carries its share of the total, which is the number this panel is
              actually asked for. */}
          <div className="divide-y divide-gray-100">
            {entries.map(([key, value]) => (
              <div key={key} className="flex items-center gap-3 px-3 py-1.5">
                <p className="w-28 shrink-0 truncate text-[12px] font-semibold text-gray-900">{key}</p>
                <div className="h-1.5 min-w-0 flex-1 bg-gray-100">
                  <div className="h-full bg-gray-400" style={{ width: `${Math.min((value / max) * 100, 100)}%` }} />
                </div>
                <p className="w-14 shrink-0 text-right text-[11px] tabular-nums text-gray-500">
                  {total > 0 ? ((value / total) * 100).toFixed(1) : "0.0"}%
                </p>
                <p className="w-24 shrink-0 text-right text-[12px] font-bold tabular-nums text-gray-900">
                  {rupees(value)}
                </p>
              </div>
            ))}
            <div className="flex items-center gap-3 bg-gray-50 px-3 py-1.5">
              <p className="w-28 shrink-0 text-[11px] font-bold uppercase tracking-wide text-gray-600">Total</p>
              <div className="min-w-0 flex-1" />
              <p className="w-14 shrink-0" />
              <p className="w-24 shrink-0 text-right text-[12px] font-bold tabular-nums text-gray-900">
                {rupees(total)}
              </p>
            </div>
          </div>
          <p className="border-t border-gray-100 px-3 py-1.5 text-[10px] text-gray-400">
            Sourced from the restaurant's main revenue analytics — a preview here, with the full breakdown on the
            Dashboard.
          </p>
        </Panel>
      )}
    </div>
  );
}
