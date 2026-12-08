import { useEffect, useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import { ArrowDownTrayIcon, PrinterIcon } from "@heroicons/react/24/outline";
import { useAppDispatch, useAppSelector } from "@/store";
import { errorMessage } from "@/utils/apiRequest";
import { executiveApi } from "@/store/api/executiveApi";
import { fmtCategoryValue } from "./executiveCategories";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, SkeletonRows, Tally } from "@/components/common/dashboardUi";

const REPORT_TYPES = [
  { key: "summary", label: "Executive Summary Report" },
  { key: "ceo", label: "CEO Dashboard Report" },
  { key: "branch", label: "Multi-Branch Performance Report" },
  { key: "scorecard", label: "KPI Scorecard Report" },
  { key: "trend", label: "Executive Trend Report" },
  { key: "health", label: "Business Health Report" },
  { key: "risk", label: "Executive Risk Report" },
];

export default function ReportsTab({
  scope,
  period,
}: {
  scope: "branch" | "restaurant";
  period: string;
}) {
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);
  const dispatch = useAppDispatch();
  const restaurantId = user?.restaurantId as number;

  const [reportType, setReportType] = useState("summary");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [columns, setColumns] = useState<string[]>([]);
  const [rows, setRows] = useState<any[]>([]);

  useEffect(() => {
    const run = async () => {
      if (!restaurantId) return;
      setLoading(true);
      setError("");
      try {
        // Through the executive endpoints so this report reuses whatever the
        // dashboard tabs have already computed for the same scope and period.
        const branchId = scope === "branch" ? (selectedBranch?.id ?? null) : null;
        const execScope = { restaurantId, branchId, period };
        const run = <T,>(endpoint: any, args: unknown): Promise<T> =>
          dispatch(endpoint.initiate(args)).unwrap();
        if (reportType === "summary" || reportType === "ceo") {
          const json = { data: await run<any>(executiveApi.endpoints.getExecutiveOverview, execScope) };
          setColumns(["Current", "Target", "Previous Period", "Achievement %", "Status"]);
          setRows((json.data?.kpis || []).map((k: any) => ({
            label: k.label, unit: k.unit,
            values: [fmtCategoryValue(k.current, k.unit), k.target != null ? fmtCategoryValue(k.target, k.unit) : "—", k.previousPeriod != null ? fmtCategoryValue(k.previousPeriod, k.unit) : "—", k.achievementPercentage != null ? `${k.achievementPercentage.toFixed(0)}%` : "—", k.status],
          })));
          if (reportType === "ceo") {
            const healthJson = { data: await run<any>(executiveApi.endpoints.getHealthScore, execScope) };
            setRows((prev) => [
              { label: "Business Health Score", unit: "count", values: [String(healthJson.data?.overall ?? "—"), "—", "—", "—", healthJson.data?.status ?? "—"] },
              ...prev,
            ]);
          }
        } else if (reportType === "branch") {
          const json = { data: await run<any>(executiveApi.endpoints.getMultiBranch, { restaurantId, period }) };
          setColumns(["Revenue", "Profit", "EBITDA", "Food Cost %", "Labour %", "ROI", "Health Score"]);
          setRows((json.data?.branches || []).map((b: any) => ({
            label: b.branch.name, unit: "currency",
            values: [fmtCategoryValue(b.revenue, "currency"), fmtCategoryValue(b.netProfit, "currency"), fmtCategoryValue(b.ebitda, "currency"), b.foodCostPercentage != null ? `${b.foodCostPercentage.toFixed(1)}%` : "—", b.labourCostPercentage != null ? `${b.labourCostPercentage.toFixed(1)}%` : "—", b.roi != null ? `${b.roi.toFixed(1)}%` : "—", String(b.healthScore)],
          })));
        } else if (reportType === "scorecard") {
          const json = { data: await run<any>(executiveApi.endpoints.getScorecards, execScope) };
          setColumns(["Current", "Target", "Budget", "Forecast", "Achievement %", "Status"]);
          setRows((json.data || []).map((r: any) => ({
            label: r.label, unit: r.unit,
            values: [fmtCategoryValue(r.current, r.unit), r.target != null ? fmtCategoryValue(r.target, r.unit) : "—", r.budget != null ? fmtCategoryValue(r.budget, r.unit) : "—", r.forecast != null ? fmtCategoryValue(r.forecast, r.unit) : "—", r.achievementPercentage != null ? `${r.achievementPercentage.toFixed(0)}%` : "—", r.status],
          })));
        } else if (reportType === "trend") {
          const json = { data: await run<any>(executiveApi.endpoints.getExecutiveTimeline, { restaurantId, branchId, granularity: "monthly" }) };
          setColumns(["Revenue", "Net Profit", "EBITDA"]);
          setRows((json.data?.points || []).map((p: any) => ({ label: p.label, unit: "currency", values: [fmtCategoryValue(p.revenue, "currency"), fmtCategoryValue(p.netProfit, "currency"), fmtCategoryValue(p.ebitda, "currency")] })));
        } else if (reportType === "health") {
          const json = { data: await run<any>(executiveApi.endpoints.getHealthScore, execScope) };
          setColumns(["Score", "Weight", "Contribution", "Status"]);
          setRows((json.data?.categories || []).map((c: any) => ({ label: c.label, unit: "count", values: [c.clampedScore != null ? c.clampedScore.toFixed(0) : "—", `${(c.weight * 100).toFixed(0)}%`, c.contribution.toFixed(1), c.status] })));
        } else if (reportType === "risk") {
          const json = { data: await run<any>(executiveApi.endpoints.getExecutiveAlerts, execScope) };
          setColumns(["Severity", "Impact", "Recommended Action"]);
          setRows((json.data || []).map((a: any) => ({ label: a.message, unit: "count", values: [a.severity, a.impact, a.recommendedAction] })));
        }
      } catch (err) {
        // Previously silent: a failed report left the previous table on screen,
        // so it read as current data for a report that never loaded.
        setError(errorMessage(err, "Couldn't build this report"));
        setRows([]);
      } finally {
        setLoading(false);
      }
    };
    run();
  }, [reportType, period, scope, restaurantId, selectedBranch?.id, dispatch]);

  const reportTitle = REPORT_TYPES.find((r) => r.key === reportType)?.label || "Executive Report";
  const rowLabel = reportType === "risk" ? "Alert" : reportType === "branch" ? "Branch" : reportType === "trend" ? "Period" : "KPI";

  const handleExportPDF = () => {
    if (rows.length === 0) return;
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    doc.setFontSize(16); doc.setTextColor(177, 0, 0); doc.text(reportTitle, 14, 16);
    autoTable(doc, { startY: 24, head: [[rowLabel, ...columns]], body: rows.map((r) => [r.label, ...r.values]), theme: "grid", headStyles: { fillColor: [177, 0, 0] }, styles: { fontSize: 9 }, margin: { left: 14, right: 14 } });
    doc.save(`executive-${reportType}-report.pdf`);
  };

  const handleExportExcel = async () => {
    if (rows.length === 0) return;
    const workbook = new ExcelJS.Workbook();
    const ws = workbook.addWorksheet("Executive Report");
    ws.columns = [{ width: 32 }, ...columns.map(() => ({ width: 20 }))];
    ws.addRow([reportTitle]).font = { bold: true, size: 14 };
    ws.addRow([]);
    ws.addRow([rowLabel, ...columns]).font = { bold: true };
    rows.forEach((r) => ws.addRow([r.label, ...r.values]));
    const buffer = await workbook.xlsx.writeBuffer();
    saveAs(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `executive-${reportType}-report.xlsx`);
  };

  const handleExportCSV = () => {
    if (rows.length === 0) return;
    const lines: string[] = [reportTitle, "", [rowLabel, ...columns].join(",")];
    rows.forEach((r) => lines.push([`"${r.label}"`, ...r.values.map((v: string) => `"${v}"`)].join(",")));
    saveAs(new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" }), `executive-${reportType}-report.csv`);
  };

  const handlePrint = () => window.print();

  return (
    <div className="space-y-2">
      {error && (
        <p role="alert" className="border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700 print:hidden">
          {error}
        </p>
      )}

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
                    <th className="px-3 py-1.5 text-left">{rowLabel}</th>
                    {columns.map((c) => <th key={c} className="px-3 py-1.5 text-right">{c}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className="border-t border-gray-100 transition-colors hover:bg-gray-50/70">
                      <td className="px-3 py-1.5 font-semibold text-gray-800">{r.label}</td>
                      {r.values.map((v: string, j: number) => (
                        <td key={j} className="px-3 py-1.5 text-right tabular-nums text-gray-600">{v}</td>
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
