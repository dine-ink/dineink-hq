import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  Cell,
  ReferenceLine,
} from "recharts";
import { tooltipFormatter } from "@/utils/chartFormatters";
import { fmtCategoryValue } from "./investmentCategories";
import { Panel } from "@/components/common/dashboardUi";
import { CategoryTick } from "@/components/common/chartAxis";

const TICK = { fontSize: 10, fill: "#6b7280" };
const PALETTE = ["#b10000", "#2563eb", "#10b981", "#f59e0b", "#8b5cf6", "#0891b2"];
const POSITIVE = "#10b981";
const NEGATIVE = "#ef4444";

/** Width reserved for the wrapped project name on every horizontal chart. */
const NAME_WIDTH = 150;

/** One ~30px band per project, so eight projects read as comfortably as three. */
const rowHeight = (count: number, band = 30, min = 170) => Math.max(min, count * band + 46);

const tickFormatter = (v: number) =>
  Math.abs(v) >= 100000
    ? `${(v / 100000).toFixed(1)}L`
    : Math.abs(v) >= 1000
      ? `${(v / 1000).toFixed(0)}k`
      : String(v);

/**
 * Portfolio-wide comparison charts — spec section 8's first 5 items (Cash Flow
 * Timeline, ROI/NPV Comparison, Investment vs Return, Payback Timeline).
 * Scenario Comparison and Forecast-With-vs-Without live in the per-project
 * detail view instead, since both need one specific project selected.
 *
 * Every per-project chart is horizontal. These categories are user-entered
 * project names, and along the X axis they could only be shown angled and cut
 * to ~16 characters — which made the charts unreadable once names got specific
 * ("New Franchise Outlet — Chennai Suburb"). On the Y axis they get real width
 * and wrap over two lines. It also puts the projects in the same order down the
 * same axis on all four charts, so one project can be tracked across them.
 */
export default function InvestmentCharts({ projects }: { projects: { project: any; metrics: any }[] }) {
  if (projects.length === 0) return null;

  const roiData = projects.map((p) => ({ name: p.project.name, roi: p.metrics.roiPercentage ?? 0 }));
  const npvData = projects.map((p) => ({ name: p.project.name, npv: p.metrics.npv ?? 0 }));
  const investmentVsReturnData = projects.map((p) => ({
    name: p.project.name,
    investment: p.project.initialInvestment,
    totalReturn: p.metrics.projection.annualCashFlows.reduce((s: number, v: number) => s + v, 0),
  }));
  const paybackData = projects
    .filter((p) => p.metrics.paybackPeriodYears !== null)
    .map((p) => ({ name: p.project.name, years: p.metrics.paybackPeriodYears }));

  // Cash flow timeline — cumulative cash flow per year, one line per project (top 6 to keep it legible).
  const timelineProjects = projects.slice(0, 6);
  const maxYears = Math.max(...timelineProjects.map((p) => p.metrics.projection.cumulativeCashFlows.length), 0);
  const timelineData = Array.from({ length: maxYears }, (_, year) => {
    const row: Record<string, any> = { year: `Year ${year}` };
    timelineProjects.forEach((p) => { row[p.project.name] = p.metrics.projection.cumulativeCashFlows[year] ?? null; });
    return row;
  });

  return (
    <div className="space-y-2">
      <Panel title="Cash Flow Timeline — Cumulative Cash Flow by Year" bodyClass="p-2">
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={timelineData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey="year" tick={TICK} axisLine={false} tickLine={false} />
            <YAxis tick={TICK} axisLine={false} tickLine={false} tickFormatter={tickFormatter} />
            <Tooltip formatter={tooltipFormatter((v) => fmtCategoryValue(v, "currency"))} />
            <Legend wrapperStyle={{ fontSize: 10 }} />
            {timelineProjects.map((p, i) => (
              <Line key={p.project.id} type="monotone" dataKey={p.project.name} stroke={PALETTE[i % PALETTE.length]} strokeWidth={2} dot={{ r: 3 }} connectNulls />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </Panel>

      <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
        <Panel title="ROI Comparison" bodyClass="p-2">
          <ResponsiveContainer width="100%" height={rowHeight(roiData.length)}>
            <BarChart data={roiData} layout="vertical" margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis type="number" tick={TICK} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
              <YAxis type="category" dataKey="name" tick={<CategoryTick />} axisLine={false} tickLine={false} width={NAME_WIDTH} />
              <Tooltip formatter={tooltipFormatter((v) => `${v.toFixed(1)}%`)} />
              <ReferenceLine x={0} stroke="#d1d5db" />
              <Bar dataKey="roi" name="ROI %" barSize={14}>
                {roiData.map((d, i) => <Cell key={i} fill={d.roi >= 0 ? POSITIVE : NEGATIVE} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="NPV Comparison" bodyClass="p-2">
          <ResponsiveContainer width="100%" height={rowHeight(npvData.length)}>
            <BarChart data={npvData} layout="vertical" margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis type="number" tick={TICK} axisLine={false} tickLine={false} tickFormatter={tickFormatter} />
              <YAxis type="category" dataKey="name" tick={<CategoryTick />} axisLine={false} tickLine={false} width={NAME_WIDTH} />
              <Tooltip formatter={tooltipFormatter((v) => fmtCategoryValue(v, "currency"))} />
              <ReferenceLine x={0} stroke="#d1d5db" />
              <Bar dataKey="npv" name="NPV" barSize={14}>
                {npvData.map((d, i) => <Cell key={i} fill={d.npv >= 0 ? POSITIVE : NEGATIVE} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="Investment vs Return" bodyClass="p-2">
          {/* Two bars per project, so each band needs roughly twice the height. */}
          <ResponsiveContainer width="100%" height={rowHeight(investmentVsReturnData.length, 46, 190)}>
            <BarChart data={investmentVsReturnData} layout="vertical" margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis type="number" tick={TICK} axisLine={false} tickLine={false} tickFormatter={tickFormatter} />
              <YAxis type="category" dataKey="name" tick={<CategoryTick />} axisLine={false} tickLine={false} width={NAME_WIDTH} />
              <Tooltip formatter={tooltipFormatter((v) => fmtCategoryValue(v, "currency"))} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              <ReferenceLine x={0} stroke="#d1d5db" />
              <Bar dataKey="investment" name="Initial Investment" fill="#9ca3af" barSize={12} />
              <Bar dataKey="totalReturn" name="Total Cash Flow" fill="#b10000" barSize={12} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="Payback Timeline (Years)" bodyClass="p-2">
          {paybackData.length === 0 ? (
            <p className="px-1 py-6 text-center text-[11px] text-gray-400">
              No project reaches payback within its life.
            </p>
          ) : (
            <ResponsiveContainer width="100%" height={rowHeight(paybackData.length)}>
              <BarChart data={paybackData} layout="vertical" margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis type="number" tick={TICK} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}y`} />
                <YAxis type="category" dataKey="name" tick={<CategoryTick />} axisLine={false} tickLine={false} width={NAME_WIDTH} />
                <Tooltip formatter={tooltipFormatter((v) => `${v.toFixed(2)} years`)} />
                <Bar dataKey="years" name="Payback" fill="#2563eb" barSize={14} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Panel>
      </div>
    </div>
  );
}
