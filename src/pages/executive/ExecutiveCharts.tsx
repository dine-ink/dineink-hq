import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar, AreaChart, Area,
  CartesianGrid, XAxis, YAxis, Tooltip, Legend, Cell, ReferenceLine,
} from "recharts";
import { tooltipFormatter } from "@/utils/chartFormatters";
import { fmtCategoryValue } from "./executiveCategories";
import { Panel } from "@/components/common/dashboardUi";
import { CategoryTick } from "@/components/common/chartAxis";
import { compactNumber } from "@/utils/chartFormatters";

/** Width reserved for a wrapped branch or project name on a horizontal chart. */
const NAME_WIDTH = 150;

const TICK = { fontSize: 10, fill: "#6b7280" };

/** Revenue/Profit/EBITDA Trend — spec section 10's core executive trend lines, driven by the Executive Timeline's own points. */
export function TrendChart({ points }: { points: { label: string; revenue: number; netProfit: number; ebitda: number }[] }) {
  return (
    <Panel title="Revenue / Profit / EBITDA Trend" bodyClass="p-2">
      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={points} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
          <XAxis dataKey="label" tick={TICK} axisLine={false} tickLine={false} />
          <YAxis tick={TICK} axisLine={false} tickLine={false} tickFormatter={compactNumber} />
          <Tooltip formatter={tooltipFormatter((v) => fmtCategoryValue(v, "currency"))} />
          <Legend wrapperStyle={{ fontSize: 10 }} />
          <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#b10000" strokeWidth={2} dot={false} />
          <Line type="monotone" dataKey="netProfit" name="Net Profit" stroke="#2563eb" strokeWidth={2} dot={false} />
          <Line type="monotone" dataKey="ebitda" name="EBITDA" stroke="#10b981" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </Panel>
  );
}

/** Budget Achievement Trend. */
export function BudgetAchievementChart({ data }: { data: { label: string; achievementPercentage: number | null }[] }) {
  if (data.length === 0) return null;
  return (
    <Panel title="Budget Achievement Trend" bodyClass="p-2">
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
          <XAxis dataKey="label" tick={TICK} axisLine={false} tickLine={false} />
          <YAxis tick={TICK} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
          <Tooltip formatter={tooltipFormatter((v) => (v != null ? `${v.toFixed(0)}%` : "—"))} />
          <Bar dataKey="achievementPercentage" name="Achievement %" >
            {data.map((d, i) => <Cell key={i} fill={(d.achievementPercentage ?? 0) >= 100 ? "#10b981" : (d.achievementPercentage ?? 0) >= 90 ? "#f59e0b" : "#ef4444"} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </Panel>
  );
}

/** Branch Performance Ranking chart. */
export function BranchRankingChart({ branches }: { branches: { branch: { name: string }; healthScore: number }[] }) {
  return (
    <Panel title="Branch Performance Ranking (Health Score)" bodyClass="p-2">
      <ResponsiveContainer width="100%" height={Math.max(170, branches.length * 34 + 46)}>
        <BarChart data={branches.map((b) => ({ name: b.branch.name, score: b.healthScore }))} layout="vertical" margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
          <XAxis type="number" domain={[0, 100]} tick={TICK} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="name" tick={<CategoryTick />} axisLine={false} tickLine={false} width={NAME_WIDTH} />
          <Tooltip />
          <Bar dataKey="score" name="Health Score" barSize={14}>
            {branches.map((b, i) => <Cell key={i} fill={b.healthScore >= 70 ? "#10b981" : b.healthScore >= 50 ? "#f59e0b" : "#ef4444"} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </Panel>
  );
}

/** Investment Portfolio Performance — NPV per project, reusing the same visual language as Investment Analysis's own NPV Comparison chart. */
export function InvestmentPerformanceChart({ projects }: { projects: { project: { name: string }; metrics: { npv: number } }[] }) {
  if (projects.length === 0) return null;
  const data = projects.map((p) => ({ name: p.project.name, npv: p.metrics.npv }));
  return (
    <Panel title="Investment Portfolio Performance (NPV)" bodyClass="p-2">
      {/* Horizontal: project names are user-entered and were cut to a stub as angled X labels. */}
      <ResponsiveContainer width="100%" height={Math.max(170, data.length * 34 + 46)}>
        <BarChart data={data} layout="vertical" margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
          <XAxis type="number" tick={TICK} axisLine={false} tickLine={false} tickFormatter={compactNumber} />
          <YAxis type="category" dataKey="name" tick={<CategoryTick />} axisLine={false} tickLine={false} width={NAME_WIDTH} />
          <Tooltip formatter={tooltipFormatter((v) => fmtCategoryValue(v, "currency"))} />
          <ReferenceLine x={0} stroke="#d1d5db" />
          <Bar dataKey="npv" name="NPV" barSize={14}>
            {data.map((d, i) => <Cell key={i} fill={d.npv >= 0 ? "#10b981" : "#ef4444"} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </Panel>
  );
}

/** Forecast vs Actual — from the persisted Forecast snapshots list. */
export function ForecastVsActualChart({ snapshots }: { snapshots: any[] }) {
  if (snapshots.length === 0) return null;
  const data = [...snapshots].reverse().map((s) => {
    const revenueKpi = (s.predictions?.kpis || []).find((k: any) => k.key === "revenue");
    return { label: new Date(s.targetStartDate).toLocaleDateString("en-IN", { month: "short", year: "2-digit" }), forecast: revenueKpi?.predicted ?? 0 };
  });
  return (
    <Panel title="Forecast Trend (Revenue)" bodyClass="p-2">
      <ResponsiveContainer width="100%" height={220}>
        <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
          <XAxis dataKey="label" tick={TICK} axisLine={false} tickLine={false} />
          <YAxis tick={TICK} axisLine={false} tickLine={false} tickFormatter={compactNumber} />
          <Tooltip formatter={tooltipFormatter((v) => fmtCategoryValue(v, "currency"))} />
          <Area type="monotone" dataKey="forecast" name="Forecasted Revenue" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.2} />
        </AreaChart>
      </ResponsiveContainer>
    </Panel>
  );
}

/** A simple day-by-day revenue heat map (only meaningful at daily granularity) — recharts has no native heat map, so this is a colored CSS grid, the practical interpretation used elsewhere in this app (Investment's cash-flow "waterfall"). */
export function RevenueHeatMap({ points }: { points: { label: string; revenue: number }[] }) {
  const max = Math.max(...points.map((p) => p.revenue), 1);
  return (
    <Panel title="Revenue Heat Map" bodyClass="p-2">
      <div className="grid grid-cols-7 gap-1.5">
        {points.map((p) => {
          const intensity = Math.min(1, p.revenue / max);
          return (
            <div key={p.label} title={`${p.label}: ${fmtCategoryValue(p.revenue, "currency")}`} className="flex aspect-square items-center justify-center rounded-md text-[9px] font-semibold text-white" style={{ backgroundColor: `rgba(177,0,0,${0.15 + intensity * 0.75})` }}>
              {p.label.split("-").slice(2).join("")}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
