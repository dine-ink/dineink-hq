import { useMemo, useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import { ArrowDownTrayIcon, PrinterIcon } from "@heroicons/react/24/outline";
import { useAppSelector } from "@/store";
import { fmtCategoryValue, MODEL_OPTIONS, PERIOD_OPTIONS } from "./forecastCategories";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, SkeletonRows, Tally } from "@/components/common/dashboardUi";
import {
  useGetBranchRankingQuery,
  useGetForecastAccuracyQuery,
  useGenerateForecastQuery,
} from "@/store/api/forecastApi";

const REPORT_TYPES = [
  { key: "summary", label: "Forecast Summary Report" },
  { key: "revenue", label: "Revenue Forecast Report" },
  { key: "profit", label: "Profit Forecast Report" },
  { key: "branch", label: "Branch Forecast Report" },
  { key: "accuracy", label: "Forecast Accuracy Report" },
];

const REVENUE_KEYS = ["revenue", "orders", "avgOrderValue"];
const PROFIT_KEYS = ["grossProfit", "grossProfitMarginPercentage", "ebitda", "ebitdaPercentage", "netProfit", "contributionMargin", "marginOfSafety"];

const localDateStr = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function ReportsTab({
  scope,
  period,
  model,
}: {
  scope: "branch" | "restaurant";
  period: string;
  model: string;
}) {
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);

  const [reportType, setReportType] = useState("summary");

  /**
   * Three report shapes over three endpoints. Each query is skipped unless its
   * report type is selected, so only one is ever in flight — the same as the
   * `if/else if/else` this replaced.
   *
   * Two of the three are shared with other tabs (Branch Comparison runs the
   * ranking, Overview runs the forecast), and the cache means switching between
   * them no longer re-runs work the app has already done.
   */
  const restaurantId = user?.restaurantId as number;
  const branchId = scope === "branch" ? selectedBranch?.id : undefined;
  const scopeLabel = scope === "branch" ? (selectedBranch?.name ?? "This branch") : "Restaurant-wide";
  const off = !restaurantId;

  const ranking = useGetBranchRankingQuery(
    { restaurantId, period, model },
    { skip: off || reportType !== "branch" },
  );
  const accuracy = useGetForecastAccuracyQuery(
    { restaurantId, branchId },
    { skip: off || reportType !== "accuracy" },
  );
  const forecast = useGenerateForecastQuery(
    { restaurantId, branchId, period, model },
    { skip: off || reportType === "branch" || reportType === "accuracy" },
  );

  const loading = ranking.isFetching || accuracy.isFetching || forecast.isFetching;

  const { columns, rows, subtitle } = useMemo((): {
    columns: string[];
    rows: any[];
    subtitle: string;
  } => {
    if (reportType === "branch") {
      return {
        columns: ["Expected Revenue", "Expected Profit", "Expected EBITDA", "Growth %", "Confidence"],
        rows: (ranking.data || []).map((r: any) => ({
          label: r.branch.name, unit: "currency",
          values: [fmtCategoryValue(r.revenue, "currency"), fmtCategoryValue(r.netProfit, "currency"), fmtCategoryValue(r.ebitda, "currency"), r.growthPercentage != null ? `${r.growthPercentage.toFixed(1)}%` : "—", r.confidence],
        })),
        subtitle: `${PERIOD_OPTIONS.find((p) => p.key === period)?.label} · ${MODEL_OPTIONS.find((m) => m.key === model)?.label}`,
      };
    }
    if (reportType === "accuracy") {
      return {
        columns: ["Average Accuracy %", "Sample Size"],
        rows: (accuracy.data?.kpiAccuracy || []).map((k: any) => ({ label: k.label, unit: "percentage", values: [`${k.averageAccuracyPercentage.toFixed(1)}%`, String(k.sampleSize)] })),
        subtitle: `${scopeLabel} · ${accuracy.data?.completedForecastCount ?? 0} completed forecast(s)`,
      };
    }
    const keyFilter = reportType === "revenue" ? REVENUE_KEYS : reportType === "profit" ? PROFIT_KEYS : null;
    const kpis = keyFilter ? (forecast.data?.kpis || []).filter((k: any) => keyFilter.includes(k.key)) : forecast.data?.kpis || [];
    return {
      columns: ["Last Period", "Forecast", "Variance %", "Achievement %"],
      rows: kpis.map((k: any) => ({
        label: k.label, unit: k.unit,
        values: [fmtCategoryValue(k.baseline, k.unit), fmtCategoryValue(k.predicted, k.unit), k.variancePercentage != null ? `${k.variancePercentage.toFixed(1)}%` : "—", k.achievementPercentage != null ? `${k.achievementPercentage.toFixed(0)}%` : "—"],
      })),
      subtitle: `${scopeLabel} · ${PERIOD_OPTIONS.find((p) => p.key === period)?.label} · ${forecast.data ? `${localDateStr(forecast.data.targetStartDate)} to ${localDateStr(forecast.data.targetEndDate)}` : ""} · ${MODEL_OPTIONS.find((m) => m.key === (forecast.data?.modelUsed || model))?.label}`,
    };
  }, [reportType, period, model, scopeLabel, ranking.data, accuracy.data, forecast.data]);

  const reportTitle = REPORT_TYPES.find((r) => r.key === reportType)?.label || "Forecast Report";

  const handleExportPDF = () => {
    if (rows.length === 0) return;
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    doc.setFontSize(16); doc.setTextColor(177, 0, 0); doc.text(reportTitle, 14, 16);
    doc.setFontSize(10); doc.setTextColor(100, 100, 100); doc.text(subtitle, 14, 22);
    autoTable(doc, {
      startY: 28,
      head: [["KPI", ...columns]],
      body: rows.map((r) => [r.label, ...r.values]),
      theme: "grid", headStyles: { fillColor: [177, 0, 0] }, styles: { fontSize: 9 }, margin: { left: 14, right: 14 },
    });
    doc.save(`forecast-${reportType}-report.pdf`);
  };

  const handleExportExcel = async () => {
    if (rows.length === 0) return;
    const workbook = new ExcelJS.Workbook();
    const ws = workbook.addWorksheet("Forecast Report");
    ws.columns = [{ width: 28 }, ...columns.map(() => ({ width: 18 }))];
    ws.addRow([reportTitle]).font = { bold: true, size: 14 };
    ws.addRow([subtitle]);
    ws.addRow([]);
    ws.addRow(["KPI", ...columns]).font = { bold: true };
    rows.forEach((r) => ws.addRow([r.label, ...r.values]));
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    saveAs(blob, `forecast-${reportType}-report.xlsx`);
  };

  const handleExportCSV = () => {
    if (rows.length === 0) return;
    const lines: string[] = [reportTitle, subtitle, "", ["KPI", ...columns].join(",")];
    rows.forEach((r) => lines.push([`"${r.label}"`, ...r.values].join(",")));
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    saveAs(blob, `forecast-${reportType}-report.csv`);
  };

  const handlePrint = () => window.print();

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 print:hidden">
        <div className="flex flex-wrap items-center gap-1">
          {REPORT_TYPES.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => setReportType(r.key)}
              className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                reportType === r.key
                  ? "border-[#b10000] bg-[#b10000] text-white"
                  : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button type="button" onClick={handleExportPDF} className="flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-600 transition hover:bg-gray-50"><ArrowDownTrayIcon className="h-3 w-3" /> PDF</button>
          <button type="button" onClick={handleExportExcel} className="flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-600 transition hover:bg-gray-50"><ArrowDownTrayIcon className="h-3 w-3" /> Excel</button>
          <button type="button" onClick={handleExportCSV} className="flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-600 transition hover:bg-gray-50"><ArrowDownTrayIcon className="h-3 w-3" /> CSV</button>
          <button type="button" onClick={handlePrint} className="flex items-center gap-1 rounded-md bg-[#b10000] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000]"><PrinterIcon className="h-3 w-3" /> Print</button>
        </div>
      </div>

      <Panel
        title={reportTitle}
        trailing={!loading && rows.length > 0 ? <Tally>{rows.length} rows</Tally> : undefined}
      >
        <p className="border-b border-gray-100 px-3 py-1.5 text-[10px] text-gray-500">{subtitle}</p>

        {loading && <SkeletonRows count={6} />}

        {!loading && rows.length === 0 && (
          <EmptyState title="Nothing to report for this type, scope and period." />
        )}

        {!loading && rows.length > 0 && (
          <div className="overflow-x-auto">
            <MobileTableCards>
              <table className="w-full text-[11px]">
                <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-3 py-1.5 text-left">KPI</th>
                    {columns.map((c) => <th key={c} className="px-3 py-1.5 text-right">{c}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.label} className="border-t border-gray-100 transition-colors hover:bg-gray-50/70">
                      <td className="px-3 py-1.5 font-semibold text-gray-800">{r.label}</td>
                      {r.values.map((v: string, i: number) => (
                        <td key={i} className="px-3 py-1.5 text-right tabular-nums text-gray-600">{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </MobileTableCards>
          </div>
        )}
      </Panel>
    </div>
  );
}
