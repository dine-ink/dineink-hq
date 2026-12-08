import { useState } from "react";
import { ArrowsRightLeftIcon } from "@heroicons/react/24/outline";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { tooltipFormatter } from "@/utils/chartFormatters";
import { useAppSelector } from "@/store";
import {
  useGetCashProjectionQuery,
  useGetCashInflowDailyQuery,
} from "@/store/api/operationsApi";
import { SegmentButton, Segmented } from "@/components/common/dashboardUi";
import {
  PageContainer,
  PageHeader,
  MetricCard,
  LoadingOverlay,
  Alert,
  DataTable,
  ChartCard,
  colors,
  type DataTableColumn,
  type MetricStatus,
} from "@/design";
import { compactNumber } from "@/utils/chartFormatters";

type Horizon = "week" | "month" | "quarter";

const HORIZONS: { key: Horizon; label: string }[] = [
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "quarter", label: "Quarter" },
];

interface ProjectedOutflow {
  vendorDues: number;
  emiDues: number;
  payroll: number;
  gst: number;
  total: number;
}

interface CashFlowProjection {
  horizon: string;
  fromDate: string;
  toDate: string;
  projectedInflow: number;
  projectedOutflow: ProjectedOutflow;
  netCashFlow: number;
  breakdown: {
    vendorInvoicesDue: unknown[];
    emiSchedulesDue: unknown[];
  };
}

interface DailyInflowPoint {
  date: string;
  revenue: number;
  billCount: number;
}

// Rows in "Upcoming Vendor/EMI Payments Due" tables — the backend's exact
// item shape isn't guaranteed, so every field is read defensively with
// fallbacks (see normalizeDueItem below).
interface DueRow {
  id: string | number;
  label: string;
  amount: number;
  dueDate: string | null;
}

const TICK = { fontSize: 10, fill: colors.neutral[500] };

// Matches the ₹{value.toLocaleString("en-IN")} convention already used
// across the app's finance pages (Dues Tracker, Insights, Report).
const formatCurrency = (value: number | null | undefined): string =>
  `₹${Math.round(value || 0).toLocaleString("en-IN")}`;

const formatDate = (value: string | null | undefined): string => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};


// The breakdown arrays' item shape isn't documented precisely — normalize
// whatever comes back (id/label/amount/dueDate under any of several likely
/** Date axis ticks: "4 Sep". An unparseable value is passed through as-is. */
const shortDate = (value: string): string => {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

// key names) into one consistent row shape for the tables below.
function normalizeDueItem(item: unknown, idx: number, kind: "vendor" | "emi"): DueRow {
  const o = (item ?? {}) as Record<string, unknown>;
  const pick = (...keys: string[]): unknown => {
    for (const k of keys) {
      if (o[k] !== undefined && o[k] !== null) return o[k];
    }
    return undefined;
  };
  const label =
    (pick("label", "invoiceNumber", "loanName", "vendorName", "name", "title", "lender") as string | undefined) ??
    (kind === "vendor" ? `Invoice ${idx + 1}` : `EMI ${idx + 1}`);
  const amount = Number(pick("amount", "amountDue", "pendingAmount", "dueAmount", "emiAmount", "installmentAmount") ?? 0);
  const dueDate = (pick("dueDate", "date", "due_date", "paymentDate") as string | undefined) ?? null;
  const id = (pick("id", "_id") as string | number | undefined) ?? idx;
  return { id, label, amount: Number.isFinite(amount) ? amount : 0, dueDate };
}

const isoDate = (d: Date): string => d.toISOString().split("T")[0];

export default function CashFlowPredictor() {
  const { user } = useAppSelector((s) => s.auth);
  const { selectedBranch } = useAppSelector((s) => s.branch);

  const [horizon, setHorizon] = useState<Horizon>("month");


  /**
   * The daily-inflow window is the last 30 days, computed here rather than in
   * the effect it used to live in — it is part of the cache key, so it has to
   * be stable across renders on the same day.
   */
  const inflowWindow = (() => {
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - 29);
    return { from: isoDate(start), to: isoDate(end) };
  })();

  const scope = {
    restaurantId: user?.restaurantId as number,
    branchId: selectedBranch?.id as number,
  };
  const skip = { skip: !user?.restaurantId || !selectedBranch?.id };

  // The slice types these payloads `any`; the shapes are named here so the
  // nested breakdown lists below keep their inference.
  const { data: projectionData, isFetching: projectionLoading } =
    useGetCashProjectionQuery({ ...scope, horizon }, skip);
  const projection: CashFlowProjection | null = projectionData ?? null;

  const { data: inflowData, isFetching: dailyLoading } =
    useGetCashInflowDailyQuery({ ...scope, ...inflowWindow }, skip);
  const dailyInflow: DailyInflowPoint[] = inflowData ?? [];

  if (projectionLoading && !projection) {
    return <LoadingOverlay label="Loading cash flow projection..." />;
  }

  const outflow: ProjectedOutflow = projection?.projectedOutflow ?? {
    vendorDues: 0,
    emiDues: 0,
    payroll: 0,
    gst: 0,
    total: 0,
  };
  const inflow = projection?.projectedInflow ?? 0;
  const netCashFlow = projection?.netCashFlow ?? inflow - outflow.total;
  const netStatus: MetricStatus = netCashFlow >= 0 ? "success" : "danger";

  const vendorRows: DueRow[] = (projection?.breakdown?.vendorInvoicesDue ?? []).map((item, idx) =>
    normalizeDueItem(item, idx, "vendor"),
  );
  const emiRows: DueRow[] = (projection?.breakdown?.emiSchedulesDue ?? []).map((item, idx) =>
    normalizeDueItem(item, idx, "emi"),
  );

  const comparisonData = [
    { name: "Projected Inflow", value: inflow, fill: colors.success[500] },
    { name: "Projected Outflow", value: outflow.total, fill: colors.danger[500] },
  ];

  const dueColumns: DataTableColumn<DueRow>[] = [
    { key: "label", header: "Description", render: (r) => <span className="font-semibold text-gray-900">{r.label}</span> },
    {
      key: "amount",
      header: "Amount",
      // Money reads down a right-aligned column with fixed-width digits. It was
      // left-aligned, which made a list of dues impossible to scan or total.
      headerClassName: "text-right",
      className: "text-right",
      render: (r) => <span className="font-bold tabular-nums text-gray-900">{formatCurrency(r.amount)}</span>,
    },
    {
      key: "dueDate",
      header: "Due Date",
      className: "text-right",
      headerClassName: "text-right",
      render: (r) => <span className="tabular-nums text-gray-500">{formatDate(r.dueDate)}</span>,
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        icon={<ArrowsRightLeftIcon className="h-5 w-5 text-white" />}
        title="Cash Flow Predictor"
        subtitle="Projects upcoming cash inflow against outflow — vendor dues, payroll, GST, and EMI — for the selected horizon"
        actions={
          <Segmented>
            {HORIZONS.map((h) => (
              <SegmentButton
                key={h.key}
                active={horizon === h.key}
                onClick={() => setHorizon(h.key)}
              >
                {h.label}
              </SegmentButton>
            ))}
          </Segmented>
        }
      />

      {projection && (
        <p className="text-[11px] tabular-nums text-gray-500">
          {formatDate(projection.fromDate)} → {formatDate(projection.toDate)}
          {projectionLoading && " · updating…"}
        </p>
      )}

      {netCashFlow < 0 && (
        <Alert variant="danger" title="Projected shortfall ahead">
          Outflow is projected to exceed inflow by {formatCurrency(Math.abs(netCashFlow))} over this{" "}
          {horizon}. Review vendor and EMI dues below and plan liquidity accordingly.
        </Alert>
      )}

      {/* TOP KPIs */}
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <MetricCard label="Projected Inflow" value={formatCurrency(inflow)} sub={`over the next ${horizon}`} status="success" />
        <MetricCard label="Total Projected Outflow" value={formatCurrency(outflow.total)} sub="vendor dues + payroll + GST + EMI" status="warning" />
        <MetricCard
          label="Net Cash Flow"
          value={formatCurrency(netCashFlow)}
          sub={netCashFlow >= 0 ? "projected surplus" : "projected shortfall"}
          status={netStatus}
        />
      </div>

      {/* OUTFLOW BREAKDOWN */}
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <MetricCard label="Vendor Dues" value={formatCurrency(outflow.vendorDues)} sub="pending vendor invoices" status="neutral" />
        <MetricCard label="Payroll" value={formatCurrency(outflow.payroll)} sub="staff salaries due" status="neutral" />
        <MetricCard label="GST" value={formatCurrency(outflow.gst)} sub="tax liability due" status="neutral" />
        <MetricCard label="EMI" value={formatCurrency(outflow.emiDues)} sub="loan installments due" status="neutral" />
      </div>

      {/* CHARTS */}
      <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
        <ChartCard title="Inflow vs Outflow" subtitle={`Projected totals for the selected ${horizon}`}>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={comparisonData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={colors.neutral[100]} />
              <XAxis dataKey="name" tick={TICK} axisLine={false} tickLine={false} />
              <YAxis tick={TICK} axisLine={false} tickLine={false} tickFormatter={compactNumber} />
              <Tooltip formatter={tooltipFormatter((v) => formatCurrency(v))} />
              <Bar dataKey="value" name="Amount" >
                {comparisonData.map((entry) => (
                  <Cell key={entry.name} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Recent Daily Cash Inflow" subtitle="Trailing 30 days of billed revenue by day">
          {dailyLoading && dailyInflow.length === 0 ? (
            <div className="flex h-[220px] items-center justify-center text-[12px] text-gray-400">Loading…</div>
          ) : dailyInflow.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={dailyInflow}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={colors.neutral[100]} />
                <XAxis dataKey="date" tick={TICK} axisLine={false} tickLine={false} interval={4} tickFormatter={shortDate} />
                <YAxis tick={TICK} axisLine={false} tickLine={false} tickFormatter={compactNumber} />
                <Tooltip
                  formatter={tooltipFormatter((v, name) => (name === "Revenue" ? formatCurrency(v) : v))}
                  labelFormatter={(v) => formatDate(v as string)}
                />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  name="Revenue"
                  stroke={colors.info[500]}
                  strokeWidth={2}
                  dot={{ fill: colors.info[500], r: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-[220px] items-center justify-center text-[12px] text-gray-400">
              No billing data yet for this branch
            </div>
          )}
        </ChartCard>
      </div>

      {/* DUE TABLES */}
      <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
        <ChartCard title="Upcoming Vendor Payments Due" subtitle="Vendor invoices due within the selected horizon" bodyClassName="p-0">
          <DataTable
            columns={dueColumns}
            rows={vendorRows}
            rowKey={(r) => r.id}
            loading={projectionLoading && !projection}
            emptyTitle="No vendor payments due"
            emptyDescription="No vendor invoices are due within this period."
          />
        </ChartCard>

        <ChartCard title="Upcoming EMI Payments Due" subtitle="Loan installments due within the selected horizon" bodyClassName="p-0">
          <DataTable
            columns={dueColumns}
            rows={emiRows}
            rowKey={(r) => r.id}
            loading={projectionLoading && !projection}
            emptyTitle="No EMI payments due"
            emptyDescription="No loan installments are due within this period."
          />
        </ChartCard>
      </div>
    </PageContainer>
  );
}
