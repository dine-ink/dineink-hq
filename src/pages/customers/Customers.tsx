import { Pagination, usePagination } from "@/design";
import { useState, type ReactNode } from "react";
import { useAppSelector } from "@/store";
import {
  useGetCustomersByBranchQuery,
  useGetCustomerRfmQuery,
} from "@/store/api/customersApi";
import { useGetDashboardOverviewQuery } from "@/store/api/dashboardApi";
import { useGetInsightsSetupQuery } from "@/store/api/insightsApi";
import {
  ArrowTrendingDownIcon,
  CalendarDaysIcon,
  ChartBarIcon,
  ChatBubbleLeftRightIcon,
  CurrencyRupeeIcon,
  ExclamationTriangleIcon,
  EyeIcon,
  MagnifyingGlassIcon,
  UsersIcon,
} from "@heroicons/react/24/outline";
import SendWhatsAppDialog from "@/components/common/SendWhatsAppDialog";
import ResponsiveTable, {
  type ResponsiveColumn,
} from "@/components/common/ResponsiveTable";
import TabStrip from "@/components/common/TabStrip";
import {
  EmptyState,
  Panel,
  Skeleton,
  SkeletonRows,
  Tally,
} from "@/components/common/dashboardUi";
import {
  getCustomerSegment,
  SEGMENT_LABELS,
  SEGMENT_STYLES,
} from "@/utils/customerSegments";
import { todayISO } from "@/utils/dates";

const DAY_MS = 1000 * 60 * 60 * 24;

/**
 * The em dash every uncomputable figure renders as.
 *
 * The distinction this page turns on: "0" is a measurement and "—" is the
 * absence of one. A churn rate of 0%, a CAC of ₹0 and an LTV:CAC of 0x are all
 * claims about the business; printing them when the inputs were missing is the
 * one failure mode that changes a budget decision without anyone noticing.
 */
const NOT_MEASURABLE = "—";

/** A percentage, or the dash when there was nothing to compute it from. */
const pct = (value: number | null) =>
  value === null ? NOT_MEASURABLE : `${value.toFixed(1)}%`;

/** Rupees to the nearest whole, or the dash. */
const money = (value: number | null) =>
  value === null ? NOT_MEASURABLE : `₹${Math.round(value).toLocaleString("en-IN")}`;

const avgBillOf = (c: any) => (c.visits ? Math.round(c.spend / c.visits) : 0);

const segmentOf = (c: any) =>
  c.spend > 5000 ? "VIP" : c.visits > 3 ? "Regular" : "New";

/** Whole days since a last visit, or null when there has never been one. */
const daysSince = (lastVisit: string | null | undefined) =>
  lastVisit ? Math.floor((Date.now() - new Date(lastVisit).getTime()) / DAY_MS) : null;

/**
 * Colour on this page is a signal, never decoration: a status dot or a figure
 * whose colour says how healthy it is. Counts and money render in plain
 * gray-900, so the only coloured things on screen are the ones worth looking
 * at twice.
 */
type Tone = { dot: string; text: string };

const SPEND_BAND_TONE: Record<string, Tone> = {
  VIP: { dot: "bg-violet-500", text: "text-violet-700" },
  Regular: { dot: "bg-blue-500", text: "text-blue-700" },
  New: { dot: "bg-gray-400", text: "text-gray-600" },
};

const RFM_SEGMENT_TONE: Record<string, Tone> = {
  Champion: { dot: "bg-emerald-500", text: "text-emerald-700" },
  Loyal: { dot: "bg-blue-500", text: "text-blue-700" },
  Potential: { dot: "bg-violet-500", text: "text-violet-700" },
  "At Risk": { dot: "bg-amber-500", text: "text-amber-700" },
  Lost: { dot: "bg-red-500", text: "text-red-700" },
};

const NEUTRAL_TONE: Tone = { dot: "bg-gray-400", text: "text-gray-600" };

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "churn", label: "Churn Analysis" },
  { id: "rfm", label: "RFM Score" },
] as const;

/** A categorical label in the dense-dashboard convention: solid square, then the label. */
function DotLabel({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-2 w-2 shrink-0 ${tone.dot}`} />
      <span className={`text-[11px] font-semibold whitespace-nowrap ${tone.text}`}>
        {children}
      </span>
    </span>
  );
}

/**
 * One cell of a divided KPI strip: label, figure, and a line saying what the
 * figure is. `sub` carries the derivation (and, when a figure is a dash, the
 * reason it could not be computed) — that sentence is the difference between a
 * number somebody can act on and one they have to guess at.
 */
function StatCell({
  label,
  value,
  sub,
  tone = "text-gray-900",
  dot,
}: {
  label: string;
  value: ReactNode;
  sub: string;
  tone?: string;
  dot?: string;
}) {
  return (
    <div className="px-3 py-2">
      <div className="flex items-center gap-1.5">
        {dot && <span className={`h-2 w-2 shrink-0 ${dot}`} />}
        <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-gray-500">
          {label}
        </p>
      </div>
      <p className={`mt-0.5 text-[15px] font-bold tabular-nums ${tone}`}>{value}</p>
      <p className="mt-0.5 text-[10px] leading-tight text-gray-400">{sub}</p>
    </div>
  );
}

/** A single R, F or M score — coloured by band, no filled pill. */
function RfmScore({ value }: { value: number }) {
  return (
    <span
      className={`text-[12px] font-bold tabular-nums ${value >= 4 ? "text-emerald-700" : value === 3 ? "text-amber-700" : "text-red-700"}`}
    >
      {value}
    </span>
  );
}

/** Name + phone — the cell that identifies a customer row. */
function CustomerIdentity({ customer }: { customer: any }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[12px] font-semibold text-gray-900">
        {customer.name}
      </p>
      <p className="text-[10px] tabular-nums text-gray-400">{customer.phone}</p>
    </div>
  );
}

export default function Customers() {
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);
  const [search, setSearch] = useState("");
  // Written by the row's View button and read by nothing — there is no detail
  // drawer on this page, so the control is a no-op. Left wired rather than
  // deleted: removing it would also remove the only affordance a detail view
  // would hang off, and that is a product decision, not a cleanup.
  const [_selectedCustomer, setSelectedCustomer] = useState<any>(null);
  const [messageCustomer, setMessageCustomer] = useState<any>(null);

  /**
   * The two inputs behind LTV:CAC. Neither endpoint is defined here — the
   * overview is dashboardApi's and the Insights setup figures are insightsApi's
   * — so this page reads what Dashboard and Insights have already fetched
   * rather than asking again.
   *
   * Both bounds are built from local calendar components, via the same helper
   * the date filters use. `new Date(y, m, 1).toISOString().slice(0, 10)` is a
   * *local* midnight rendered as a *UTC* date, so anywhere ahead of UTC the
   * month began on the last day of the previous month: in IST, September's
   * window opened on "2026-08-31". Anyone acquired that day was counted as a
   * September acquisition, which inflates `newCustomersThisMonth` and so
   * understates CAC — and CAC is the denominator of LTV:CAC.
   */
  const mtdWindow = (() => {
    const now = new Date();
    return {
      from: todayISO(new Date(now.getFullYear(), now.getMonth(), 1)),
      to: todayISO(now),
    };
  })();

  const scope = {
    restaurantId: user?.restaurantId as number,
    branchId: selectedBranch?.id as number,
  };
  const skip = { skip: !user?.restaurantId || !selectedBranch?.id };

  const { data: mtdAnalytics = null } = useGetDashboardOverviewQuery(
    { ...scope, preset: "month", ...mtdWindow },
    skip,
  );
  const { data: insightsSetup } = useGetInsightsSetupQuery(scope, skip);
  /**
   * `null` when the Insights setup carries no marketing figure at all.
   *
   * The previous `|| 0` made "no budget recorded" and "a budget of zero" the
   * same number, and a zero numerator prints CAC as ₹0 — "acquisition is free"
   * — on a restaurant that has simply never filled the field in. A genuine 0
   * still reads as 0.
   */
  const rawMarketingSpend = insightsSetup?.marketingSpend;
  const marketingSpend =
    rawMarketingSpend === null ||
    rawMarketingSpend === undefined ||
    rawMarketingSpend === "" ||
    !Number.isFinite(Number(rawMarketingSpend))
      ? null
      : Number(rawMarketingSpend);

  // The AbortController this replaced was cancelling a superseded request,
  // which the query subscription does itself.
  const { data: customers = [], isFetching: loading } = useGetCustomersByBranchQuery(
    scope,
    skip,
  );
  const filtered = customers.filter(
    (c) =>
      (c.name ?? "").toLowerCase().includes(search.toLowerCase()) ||
      (c.phone ?? "").includes(search),
  );
  // Every table on this page pages the same way, with a rows-per-page the
  // person picks (the overview used to be a fixed 5 rows; the churn and RFM
  // tables were silently cut at 15, 20 and 50).
  const overviewPager = usePagination(filtered, 10);
  const paginatedCustomers = overviewPager.pageRows;
  const [activeTab, setActiveTab] = useState<"overview" | "churn" | "rfm">(
    "overview",
  );
  const total = filtered.length;
  const repeat = filtered.filter((c) => c.visits > 1).length;
  const revenue = filtered.reduce((s, c) => s + c.spend, 0);
  const avg = total ? Math.round(revenue / total) : 0;

  // Churn analysis — thresholds live in utils/customerSegments.ts so every
  // screen that segments customers (this page, WhatsApp bulk send) agrees.
  const now = new Date();
  const active = customers.filter((c) => getCustomerSegment(c.lastVisit) === "active");
  const atRisk = customers.filter((c) => getCustomerSegment(c.lastVisit) === "at_risk");
  const churned = customers.filter((c) => getCustomerSegment(c.lastVisit) === "churned");
  const atRiskPager = usePagination(atRisk, 10);
  const churnedPager = usePagination(churned, 10);
  const topCustomers = [...customers]
    .sort((a, b) => b.spend - a.spend)
    .slice(0, 10);
  const prevWindowStart = new Date(now.getTime() - 60 * DAY_MS);
  const prevWindowEnd = new Date(now.getTime() - 30 * DAY_MS);
  // Cohort-based Churn Rate = customers who purchased in the prior 30-day
  // window but did NOT return in the current 30-day window, ÷ that prior
  // cohort — the standard "lost ÷ start of period" formula, distinct from
  // the recency-bucket "Churned" count above (which is an operational
  // outreach list, not the KPI).
  const cohortCustomers = customers.filter((c) =>
    (c.bills || []).some((b: any) => {
      const t = new Date(b.createdAt).getTime();
      return t >= prevWindowStart.getTime() && t < prevWindowEnd.getTime();
    }),
  );
  const retainedFromCohort = cohortCustomers.filter((c) =>
    (c.bills || []).some(
      (b: any) => new Date(b.createdAt).getTime() >= prevWindowEnd.getTime(),
    ),
  );
  /**
   * `null`, not 0, when nobody bought in the prior 30-day window.
   *
   * There is no denominator, so the honest answer is "we cannot tell yet". The
   * old 0 was indistinguishable from a measured zero and read on the tile as
   * "nobody is leaving" — then cascaded: 0 monthly churn → 0 annual churn → no
   * lifespan → LTV quietly falling back to a single year's revenue. The null is
   * carried the whole way down rather than collapsed here.
   */
  const monthlyChurnRate =
    cohortCustomers.length > 0
      ? (cohortCustomers.length - retainedFromCohort.length) /
        cohortCustomers.length
      : null;
  const churnRatePercentage =
    monthlyChurnRate === null ? null : monthlyChurnRate * 100;
  /**
   * Measured over every customer in the branch, not over `filtered`.
   *
   * This tile sits in the same strip as the churn rate, CAC and LTV:CAC, and
   * all of those are whole-book figures. Taking this one from the search-box
   * result meant typing a name on the Overview tab moved the repeat rate and
   * left the churn rate beside it untouched — two adjacent percentages
   * describing different populations. The header chips still follow the
   * search, because those summarise the table directly beneath them.
   */
  const repeatCustomerRatePercentage = customers.length
    ? (customers.filter((c) => c.visits > 1).length / customers.length) * 100
    : null;

  // LTV = Avg Annual Revenue per Customer × Avg Customer Lifespan, with
  // lifespan implied by the churn rate (1 ÷ annualized churn) — the standard
  // substitute when true multi-year retention history isn't tracked. This is
  // revenue-based (not profit-based), since per-customer gross margin isn't
  // available here.
  const twelveMoAgo = new Date(now.getTime() - 365 * DAY_MS);
  const billsLast12Mo = customers.flatMap((c) =>
    (c.bills || []).filter(
      (b: any) => new Date(b.createdAt).getTime() >= twelveMoAgo.getTime(),
    ),
  );
  const revenueLast12Mo = billsLast12Mo.reduce(
    (s, b: any) => s + Number(b.total || 0),
    0,
  );
  const customersLast12Mo = customers.filter((c) =>
    (c.bills || []).some(
      (b: any) => new Date(b.createdAt).getTime() >= twelveMoAgo.getTime(),
    ),
  ).length;
  const avgAnnualRevenuePerCustomer =
    customersLast12Mo > 0 ? revenueLast12Mo / customersLast12Mo : 0;
  // Average Visit Frequency = total visits ÷ total customers, over a
  // trailing 12-month window (visits/year, not lifetime average).
  const avgVisitFrequency =
    customersLast12Mo > 0 ? billsLast12Mo.length / customersLast12Mo : 0;
  const annualChurnRate =
    monthlyChurnRate === null ? null : 1 - Math.pow(1 - monthlyChurnRate, 12);
  const avgLifespanYears =
    annualChurnRate !== null && annualChurnRate > 0 ? 1 / annualChurnRate : null;
  /**
   * Two quite different reasons the lifespan can be missing, and they are not
   * the same answer.
   *
   * Churn measured at exactly 0% implies an unbounded lifespan; the standing
   * substitute is one year's revenue, kept as it was but now said out loud on
   * the tile so nobody reads it as a computed lifetime. Churn that could not be
   * measured at all leaves nothing to substitute *for*, so LTV is null and the
   * tile shows a dash rather than twelve months of revenue dressed up as a
   * lifetime value.
   */
  const ltv =
    avgLifespanYears !== null
      ? avgAnnualRevenuePerCustomer * avgLifespanYears
      : annualChurnRate === 0
        ? avgAnnualRevenuePerCustomer
        : null;

  const newCustomersThisMonth = Number(mtdAnalytics?.newCustomersCount || 0);
  /** Needs both a recorded spend and somebody to have divided it between. */
  const cac =
    marketingSpend !== null && newCustomersThisMonth > 0
      ? marketingSpend / newCustomersThisMonth
      : null;
  const ltvCacRatio = ltv !== null && cac !== null && cac > 0 ? ltv / cac : null;

  // Only asked for while its tab is open, which was an early return before.
  const { data: rfmData = null, isFetching: rfmLoading } = useGetCustomerRfmQuery(
    scope,
    { skip: !user?.restaurantId || !selectedBranch?.id || activeTab !== "rfm" },
  );
  const rfmPager = usePagination<any>(rfmData?.customers || [], 10);

  if (loading) {
    return (
      <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
        <div className="flex w-full flex-col gap-2">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </main>
    );
  }

  const customerColumns: ResponsiveColumn<any>[] = [
    {
      header: "Customer",
      primary: true,
      render: (c) => <CustomerIdentity customer={c} />,
    },
    {
      header: "Visits",
      align: "right",
      render: (c) => (
        <span className="text-[12px] tabular-nums text-gray-700">{c.visits}</span>
      ),
    },
    {
      header: "Avg Bill",
      align: "right",
      render: (c) => (
        <span className="text-[12px] tabular-nums text-gray-700">
          ₹{avgBillOf(c).toLocaleString("en-IN")}
        </span>
      ),
    },
    {
      // Grouped like every other money figure on the page. This column and the
      // Avg Spend chip were the two that printed a raw `₹9000` while the
      // churned table beside them printed `₹9,000` for the same field.
      header: "Spend",
      align: "right",
      render: (c) => (
        <span className="text-[12px] font-semibold tabular-nums text-gray-900">
          ₹{Number(c.spend || 0).toLocaleString("en-IN")}
        </span>
      ),
    },
    {
      header: "Preferred",
      render: (c) => (
        <span className="text-[11px] text-gray-600">
          {(c.preferredOrderType || "-").replace("_", " ")}
        </span>
      ),
    },
    {
      header: "Last Visit",
      align: "right",
      render: (c) => (
        <span className="text-[11px] tabular-nums text-gray-500">
          {c.lastVisit ? new Date(c.lastVisit).toLocaleDateString() : "-"}
        </span>
      ),
    },
    {
      header: "Segment",
      badge: true,
      render: (c) => {
        const segment = segmentOf(c);
        return (
          <DotLabel tone={SPEND_BAND_TONE[segment] ?? NEUTRAL_TONE}>
            {segment}
          </DotLabel>
        );
      },
    },
    {
      header: "Action",
      footer: true,
      render: (c) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCustomer(c)}
            title="View customer"
            aria-label={`View ${c.name ?? "customer"}`}
            className="group flex h-7 w-7 items-center justify-center border border-gray-200 bg-white transition hover:bg-[#b10000]"
          >
            <EyeIcon className="h-3.5 w-3.5 text-gray-600 transition-colors group-hover:text-white" />
          </button>
          <button
            type="button"
            onClick={() => setMessageCustomer(c)}
            title="Send WhatsApp message"
            aria-label={`Send WhatsApp message to ${c.name ?? "customer"}`}
            className="group flex h-7 w-7 items-center justify-center border border-gray-200 bg-white transition hover:bg-[#b10000]"
          >
            <ChatBubbleLeftRightIcon className="h-3.5 w-3.5 text-gray-600 transition-colors group-hover:text-white" />
          </button>
        </div>
      ),
    },
  ];

  const churnedColumns: ResponsiveColumn<any>[] = [
    {
      header: "Customer",
      primary: true,
      render: (c) => (
        <p className="min-w-0 truncate text-[12px] font-semibold text-gray-900">
          {c.name}
        </p>
      ),
    },
    {
      header: "Days Since",
      badge: true,
      align: "right",
      render: (c) => {
        const days = daysSince(c.lastVisit);
        // Red because it is an urgency, not because a number needs colouring.
        return (
          <span className="text-[11px] font-bold tabular-nums text-red-700">
            {days === null ? NOT_MEASURABLE : `${days}d`}
          </span>
        );
      },
    },
    {
      header: "Phone",
      render: (c) => (
        <span className="tabular-nums text-gray-500">{c.phone}</span>
      ),
    },
    {
      header: "Total Visits",
      align: "right",
      render: (c) => <span className="tabular-nums text-gray-700">{c.visits}</span>,
    },
    {
      header: "Total Spend",
      align: "right",
      render: (c) => (
        <span className="font-semibold tabular-nums text-gray-900">
          ₹{Number(c.spend || 0).toLocaleString("en-IN")}
        </span>
      ),
    },
    {
      header: "Last Visit",
      align: "right",
      render: (c) => (
        <span className="tabular-nums text-gray-500">
          {c.lastVisit ? new Date(c.lastVisit).toLocaleDateString() : "Never"}
        </span>
      ),
    },
    {
      header: "Avg Bill",
      align: "right",
      render: (c) => (
        <span className="tabular-nums text-gray-600">₹{avgBillOf(c)}</span>
      ),
    },
  ];

  const rfmColumns: ResponsiveColumn<any>[] = [
    {
      header: "Customer",
      primary: true,
      render: (c) => <CustomerIdentity customer={c} />,
    },
    {
      header: "Segment",
      badge: true,
      render: (c) => (
        <DotLabel tone={RFM_SEGMENT_TONE[c.segment] ?? NEUTRAL_TONE}>
          {c.segment}
        </DotLabel>
      ),
    },
    { header: "R Score", align: "right", render: (c) => <RfmScore value={c.R} /> },
    { header: "F Score", align: "right", render: (c) => <RfmScore value={c.F} /> },
    { header: "M Score", align: "right", render: (c) => <RfmScore value={c.M} /> },
    {
      header: "Total",
      align: "right",
      render: (c) => (
        <>
          <span className="text-[12px] font-bold tabular-nums text-gray-900">
            {c.rfm}
          </span>
          <span className="text-[10px] tabular-nums text-gray-400">/15</span>
        </>
      ),
    },
    {
      header: "Last Visit",
      align: "right",
      render: (c) => (
        <span className="tabular-nums text-gray-500">{c.recencyDays}d ago</span>
      ),
    },
    {
      header: "Visits",
      align: "right",
      render: (c) => (
        <span className="tabular-nums text-gray-700">{c.frequency}</span>
      ),
    },
    {
      header: "Spend",
      align: "right",
      render: (c) => (
        <span className="font-semibold tabular-nums text-gray-900">
          ₹{c.monetary.toLocaleString("en-IN")}
        </span>
      ),
    },
  ];

  /**
   * These summarise the table directly beneath them, so they follow the search
   * box — unlike the Unit Economics strip on the Churn tab, which is measured
   * over the whole customer book.
   */
  const headerStats = [
    { label: "Customers", value: `${total}` },
    { label: "Repeat", value: `${repeat}` },
    { label: "Avg Spend", value: `₹${avg.toLocaleString("en-IN")}` },
    { label: "Revenue", value: `₹${revenue.toLocaleString("en-IN")}` },
    { label: "Visit Frequency", value: `${avgVisitFrequency.toFixed(1)}/yr` },
  ];

  return (
    <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
      <div className="mx-auto flex h-full w-full flex-col gap-2 overflow-hidden">
        <div className="border border-gray-200 bg-white">
          <div className="flex flex-col gap-2 px-3 py-2.5 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-[#b10000]">
                <UsersIcon className="h-4 w-4 text-white" />
              </div>
              <div className="min-w-0">
                <h1 className="text-[17px] font-bold leading-tight tracking-tight text-gray-900">
                  Customers
                </h1>
                <p className="text-[11px] leading-tight text-gray-500">
                  Customer analytics, retention and churn intelligence
                </p>
              </div>
            </div>

            <TabStrip tabs={TABS} value={activeTab} onChange={setActiveTab} />
          </div>

          <div className="grid grid-cols-2 divide-x divide-y divide-gray-200 border-t border-gray-200 sm:grid-cols-3 xl:grid-cols-5 xl:divide-y-0">
            {headerStats.map((k) => (
              <div key={k.label} className="px-3 py-2">
                <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                  {k.label}
                </p>
                <p className="mt-0.5 text-[15px] font-bold tabular-nums text-gray-900">
                  {k.value}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
          {activeTab === "overview" && (
            <Panel
              title="Customer Insights"
              icon={UsersIcon}
              trailing={
                <div className="relative shrink-0">
                  <MagnifyingGlassIcon className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                  <input
                    aria-label="Search customers"
                    placeholder="Search customer..."
                    className="h-7 w-40 border border-gray-200 bg-white pl-7 pr-2 text-[11px] outline-none transition focus:border-[#b10000] lg:w-56"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      overviewPager.setPage(1);
                    }}
                  />
                </div>
              }
            >
              <ResponsiveTable
                columns={customerColumns}
                data={paginatedCustomers}
                rowKey={(c) => c.id}
                minWidth="48rem"
                emptyMessage="No customers yet"
              />
              <Pagination
                page={overviewPager.page}
                totalPages={overviewPager.totalPages}
                onPageChange={overviewPager.setPage}
                pageSize={overviewPager.pageSize}
                onPageSizeChange={overviewPager.setPageSize}
                range={{ from: overviewPager.from, to: overviewPager.to, total: overviewPager.total, noun: "customers" }}
              />
            </Panel>
          )}

          {activeTab === "churn" && (
            <>
              {/* RECENCY BUCKETS — an outreach list, not the churn KPI. */}
              <Panel title="Customer Recency" icon={CalendarDaysIcon}>
                <div className="grid grid-cols-1 divide-x divide-y divide-gray-100 sm:grid-cols-3 sm:divide-y-0">
                  <StatCell
                    label={SEGMENT_LABELS.active}
                    value={active.length}
                    sub="visited in last 30 days"
                    tone="text-emerald-700"
                    dot={SEGMENT_STYLES.active.dot}
                  />
                  <StatCell
                    label={SEGMENT_LABELS.at_risk}
                    value={atRisk.length}
                    sub="30–90 days since visit"
                    tone="text-amber-700"
                    dot={SEGMENT_STYLES.at_risk.dot}
                  />
                  <StatCell
                    label={SEGMENT_LABELS.churned}
                    value={churned.length}
                    sub="no visit in 90+ days"
                    tone="text-red-700"
                    dot={SEGMENT_STYLES.churned.dot}
                  />
                </div>
              </Panel>

              {/* UNIT ECONOMICS — every figure here is whole-book, never filtered. */}
              <Panel title="Unit Economics" icon={CurrencyRupeeIcon}>
                <div className="grid grid-cols-2 divide-x divide-y divide-gray-100 xl:grid-cols-5 xl:divide-y-0">
                  <StatCell
                    label="Lifetime Value"
                    value={money(ltv)}
                    sub={
                      avgLifespanYears !== null
                        ? `₹${avgAnnualRevenuePerCustomer.toLocaleString(undefined, { maximumFractionDigits: 0 })}/yr × ${avgLifespanYears.toFixed(1)}yr lifespan`
                        : annualChurnRate === 0
                          ? "0% churn — one year's revenue assumed"
                          : "needs a measurable churn rate"
                    }
                  />
                  <StatCell
                    label="Churn Rate"
                    value={pct(churnRatePercentage)}
                    sub={
                      churnRatePercentage === null
                        ? "nobody bought in the prior 30-day window"
                        : "lost ÷ prior 30-day cohort"
                    }
                    tone={churnRatePercentage === null ? "text-gray-400" : "text-red-700"}
                  />
                  <StatCell
                    label="Repeat Rate"
                    value={pct(repeatCustomerRatePercentage)}
                    sub={
                      repeatCustomerRatePercentage === null
                        ? "no customers on file yet"
                        : "customers with 2+ visits"
                    }
                    tone={
                      repeatCustomerRatePercentage === null
                        ? "text-gray-400"
                        : "text-emerald-700"
                    }
                  />
                  <StatCell
                    label="CAC"
                    value={money(cac)}
                    // Customer records aren't tied to a single branch (a
                    // customer can visit any branch), so "new customers" here
                    // is always restaurant-wide, even while every other figure
                    // on this page is scoped to the selected branch.
                    // `mtdAnalytics` is null both before the overview arrives
                    // and when it fails, and either way the count is unknown
                    // rather than zero — worth saying, because "no new
                    // customers" is a claim about the business and this isn't.
                    sub={
                      marketingSpend === null
                        ? "no marketing spend recorded in Insights"
                        : mtdAnalytics === null
                          ? "this month's acquisition count has not loaded"
                          : newCustomersThisMonth === 0
                            ? "no new customers this month to divide by"
                            : "marketing spend ÷ new customers (restaurant-wide, MTD)"
                    }
                  />
                  <StatCell
                    label="LTV : CAC"
                    value={ltvCacRatio !== null ? `${ltvCacRatio.toFixed(1)}x` : NOT_MEASURABLE}
                    sub={
                      ltvCacRatio === null
                        ? "needs both an LTV and a CAC"
                        : ltvCacRatio < 3
                          ? "below healthy 3x benchmark · LTV is branch-scoped, CAC is restaurant-wide"
                          : "branch-scoped LTV vs. restaurant-wide CAC"
                    }
                    tone={
                      ltvCacRatio === null
                        ? "text-gray-400"
                        : ltvCacRatio < 3
                          ? "text-red-700"
                          : "text-emerald-700"
                    }
                  />
                </div>
              </Panel>

              <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
                <Panel
                  title="Top 10 Customers by Spend"
                  icon={ChartBarIcon}
                  trailing={<Tally>{topCustomers.length}</Tally>}
                >
                  {topCustomers.length === 0 ? (
                    <EmptyState title="No customers yet" />
                  ) : (
                    <div className="divide-y divide-gray-100">
                      {topCustomers.map((c: any, i: number) => (
                        <div key={c.id} className="flex items-center gap-2 px-3 py-1.5">
                          <span className="w-5 shrink-0 text-[10px] font-bold tabular-nums text-gray-400">
                            {i + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[12px] font-semibold text-gray-900">
                              {c.name}
                            </p>
                            <p className="text-[10px] tabular-nums text-gray-400">
                              {c.phone} · {c.visits} visits
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-[12px] font-semibold tabular-nums text-gray-900">
                              ₹{Number(c.spend || 0).toLocaleString("en-IN")}
                            </p>
                            <p className="text-[10px] tabular-nums text-gray-400">
                              ₹{avgBillOf(c)} avg
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Panel>

                <Panel
                  title="At-Risk Customers"
                  icon={ExclamationTriangleIcon}
                  iconClass="text-amber-500"
                  trailing={<Tally>{atRisk.length}</Tally>}
                >
                  {atRisk.length === 0 ? (
                    <EmptyState title="No at-risk customers — great retention." />
                  ) : (
                    <>
                      <div className="divide-y divide-gray-100">
                        {atRiskPager.pageRows.map((c: any) => {
                          const days = daysSince(c.lastVisit);
                          return (
                            <div key={c.id} className="flex items-center gap-2 px-3 py-1.5">
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[12px] font-semibold text-gray-900">
                                  {c.name}
                                </p>
                                <p className="text-[10px] tabular-nums text-gray-400">
                                  {c.phone} · {c.visits} visits · ₹
                                  {Number(c.spend || 0).toLocaleString("en-IN")} total
                                </p>
                              </div>
                              <span className="shrink-0 text-[11px] font-bold tabular-nums whitespace-nowrap text-amber-700">
                                {days === null ? NOT_MEASURABLE : `${days}d ago`}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                      <Pagination
                        page={atRiskPager.page}
                        totalPages={atRiskPager.totalPages}
                        onPageChange={atRiskPager.setPage}
                        pageSize={atRiskPager.pageSize}
                        onPageSizeChange={atRiskPager.setPageSize}
                        range={{ from: atRiskPager.from, to: atRiskPager.to, total: atRiskPager.total, noun: "at-risk customers" }}
                      />
                    </>
                  )}
                </Panel>
              </div>

              <Panel
                title="Churned Customers"
                icon={ArrowTrendingDownIcon}
                iconClass="text-red-500"
                trailing={<Tally>{churned.length}</Tally>}
              >
                <ResponsiveTable
                  columns={churnedColumns}
                  data={churnedPager.pageRows}
                  rowKey={(c) => c.id}
                  minWidth="44rem"
                  emptyMessage="No churned customers — excellent retention."
                />
                <Pagination
                  page={churnedPager.page}
                  totalPages={churnedPager.totalPages}
                  onPageChange={churnedPager.setPage}
                  pageSize={churnedPager.pageSize}
                  onPageSizeChange={churnedPager.setPageSize}
                  range={{ from: churnedPager.from, to: churnedPager.to, total: churnedPager.total, noun: "churned customers" }}
                />
              </Panel>
            </>
          )}

          {activeTab === "rfm" && (
            <>
              {rfmLoading ? (
                <Panel title="RFM Score" icon={ChartBarIcon}>
                  <SkeletonRows count={6} />
                </Panel>
              ) : (
                <>
                  <Panel title="RFM Segments" icon={ChartBarIcon}>
                    <div className="grid grid-cols-2 divide-x divide-y divide-gray-100 xl:grid-cols-5 xl:divide-y-0">
                      {[
                        { label: "Champion", sub: "high R·F·M — best customers" },
                        { label: "Loyal", sub: "regular buyers, good spend" },
                        { label: "Potential", sub: "occasional, growing" },
                        { label: "At Risk", sub: "haven't visited recently" },
                        { label: "Lost", sub: "no visits in 90+ days" },
                      ].map((s) => {
                        const tone = RFM_SEGMENT_TONE[s.label] ?? NEUTRAL_TONE;
                        const rev = Number(rfmData?.segmentRevenue?.[s.label] || 0);
                        return (
                          <StatCell
                            key={s.label}
                            label={s.label}
                            value={rfmData?.segmentCounts?.[s.label] || 0}
                            sub={`₹${rev.toLocaleString("en-IN")} revenue · ${s.sub}`}
                            tone={tone.text}
                            dot={tone.dot}
                          />
                        );
                      })}
                    </div>
                  </Panel>

                  <Panel title="How RFM Scoring Works">
                    <p className="px-3 py-2 text-[11px] leading-relaxed text-gray-600">
                      Each customer is scored 1–5 on three dimensions:{" "}
                      <strong>R</strong>ecency (days since last visit),{" "}
                      <strong>F</strong>requency (total visits),{" "}
                      <strong>M</strong>onetary (total spend). Higher score =
                      better customer. Total 13–15 = Champion · 10–12 = Loyal ·
                      7–9 = Potential · 5–6 = At Risk · 3–4 = Lost.
                    </p>
                  </Panel>

                  <Panel
                    title="All Customers — RFM Scores"
                    icon={UsersIcon}
                    trailing={<Tally>{rfmData?.total || 0}</Tally>}
                  >
                    <ResponsiveTable
                      columns={rfmColumns}
                      data={rfmPager.pageRows}
                      rowKey={(c) => c.id}
                      minWidth="52rem"
                      emptyMessage="No customer data available for RFM scoring"
                    />
                    <Pagination
                      page={rfmPager.page}
                      totalPages={rfmPager.totalPages}
                      onPageChange={rfmPager.setPage}
                      pageSize={rfmPager.pageSize}
                      onPageSizeChange={rfmPager.setPageSize}
                      range={{ from: rfmPager.from, to: rfmPager.to, total: rfmPager.total, noun: "customers" }}
                    />
                  </Panel>
                </>
              )}
            </>
          )}
        </div>
      </div>

      <SendWhatsAppDialog
        open={!!messageCustomer}
        onClose={() => setMessageCustomer(null)}
        defaultPhone={messageCustomer?.phone}
        templateType="CUSTOMER_MARKETING"
        relatedEntityType="Customer"
        relatedEntityId={messageCustomer?.id}
      />
    </main>
  );
}
