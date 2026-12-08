import {
  ResponsiveContainer,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  ReferenceLine,
} from "recharts";
import { tooltipFormatter } from "@/utils/chartFormatters";
import { fmtCategoryValue, fmtSignedPercentage, signedText } from "./scenarioCategories";
import { VarianceBar } from "./scenarioUi";
import { Panel } from "@/components/common/dashboardUi";
import { CategoryTick } from "@/components/common/chartAxis";
import MobileTableCards from "@/components/common/MobileTableCards";

const TICK = { fontSize: 10, fill: "#6b7280" };

// Revenue/Expense/Profit/EBITDA/Food Cost/Labour/Cash Flow/Break-even
// Comparison — spec section 9's exact list. Rows for KPIs the backend
// returned as null (e.g. Cash Flow, not yet available) are simply skipped.
const CHART_KPIS = [
  { key: "revenue", label: "Revenue" },
  { key: "operatingExpenses", label: "Operating Expenses" },
  { key: "netProfit", label: "Net Profit" },
  { key: "ebitda", label: "EBITDA" },
  { key: "foodCost", label: "Food Cost" },
  { key: "labour", label: "Labour" },
  { key: "cashFlow", label: "Cash Flow" },
  { key: "breakEvenRevenue", label: "Break-even Sales" },
];

/**
 * Baseline against the projection, for the eight headline KPIs.
 *
 * This was eight separate 180px charts, one per KPI, each plotting exactly two
 * values — roughly 1,600px of chart to show sixteen numbers, with a
 * line/bar/area/stacked toggle that only changed how a two-point series was
 * drawn. A two-point chart carries no more information than the two numbers do,
 * so the comparison is a table now: the same figures in a fraction of the
 * height, and readable down a column rather than across eight cards. The
 * variance bar keeps the one thing the charts did offer — seeing at a glance
 * which way each KPI moved, and by how much relative to the others.
 */
export default function ScenarioCharts({ kpis }: { kpis: any[] }) {
  const byKey = Object.fromEntries((kpis || []).map((k) => [k.key, k]));

  const rows = CHART_KPIS.map((c) => ({ ...c, row: byKey[c.key] })).filter(
    ({ row }) => row && row.baseline !== null && row.projected !== null,
  );

  const varianceData = rows
    .filter(({ row }) => row.variancePercentage != null)
    .map(({ label, row }) => ({ name: label, variancePercentage: row.variancePercentage }));

  if (rows.length === 0) return null;

  return (
    <div className="space-y-2">
      <Panel title="Baseline vs Projected">
        <div className="overflow-x-auto">
          <MobileTableCards>
            <table className="w-full min-w-[30rem] text-[11px]">
              <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-3 py-1.5 text-left">KPI</th>
                  <th className="px-3 py-1.5 text-right">Actual</th>
                  <th className="px-3 py-1.5 text-right">Projected</th>
                  <th className="px-3 py-1.5 text-right">Change</th>
                  <th className="w-28 px-3 py-1.5 text-left" />
                </tr>
              </thead>
              <tbody>
                {rows.map(({ key, label, row }) => (
                  <tr
                    key={key}
                    className="border-t border-gray-100 transition-colors hover:bg-gray-50/70"
                  >
                    <td className="px-3 py-1.5 font-semibold text-gray-800">{label}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-gray-500">
                      {fmtCategoryValue(row.baseline, row.unit)}
                    </td>
                    <td className="px-3 py-1.5 text-right font-bold tabular-nums text-gray-900">
                      {fmtCategoryValue(row.projected, row.unit)}
                    </td>
                    <td
                      className={`px-3 py-1.5 text-right font-semibold tabular-nums ${signedText(row.variancePercentage)}`}
                    >
                      {fmtSignedPercentage(row.variancePercentage)}
                    </td>
                    <td className="px-3 py-1.5">
                      <VarianceBar variancePercentage={row.variancePercentage} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </MobileTableCards>
        </div>
      </Panel>

      {varianceData.length > 0 && (
        <Panel title="Variance % by KPI (Projected vs Actual)" bodyClass="p-2">
          {/* Horizontal so the KPI names read straight, rather than angled and clipped. */}
          <ResponsiveContainer width="100%" height={Math.max(170, varianceData.length * 30 + 46)}>
            <BarChart
              data={varianceData}
              layout="vertical"
              margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis
                type="number"
                tick={TICK}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${v}%`}
              />
              <YAxis
                type="category"
                dataKey="name"
                tick={<CategoryTick maxChars={18} />}
                axisLine={false}
                tickLine={false}
                width={130}
              />
              <Tooltip formatter={tooltipFormatter((v) => `${v.toFixed(1)}%`)} />
              <ReferenceLine x={0} stroke="#d1d5db" />
              <Bar dataKey="variancePercentage" name="Variance %" barSize={14}>
                {varianceData.map((d, i) => (
                  <Cell key={i} fill={d.variancePercentage >= 0 ? "#10b981" : "#ef4444"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Panel>
      )}
    </div>
  );
}
