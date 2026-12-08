import { useEffect, useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import { ArrowDownTrayIcon, PrinterIcon } from "@heroicons/react/24/outline";
import { useAppSelector } from "@/store";
import { fmtCategoryValue } from "./investmentCategories";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, SkeletonRows, Tally } from "@/components/common/dashboardUi";
import { useGetInvestmentsWithMetricsQuery } from "@/store/api/investmentApi";

const REPORT_TYPES = [
  { key: "summary", label: "Investment Summary Report" },
  { key: "roi", label: "ROI Report" },
  { key: "npv", label: "NPV Report" },
  { key: "irr", label: "IRR Report" },
  { key: "payback", label: "Payback Report" },
  { key: "cashflow", label: "Cash Flow Report" },
  { key: "comparison", label: "Investment Comparison Report" },
];

export default function ReportsTab() {
  const { user } = useAppSelector((s) => s.auth);

  const [reportType, setReportType] = useState("summary");
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [columns, setColumns] = useState<string[]>([]);
  const [rows, setRows] = useState<any[]>([]);

  const { data: withMetrics = [], isFetching: loading } =
    useGetInvestmentsWithMetricsQuery(user?.restaurantId as number, {
      skip: !user?.restaurantId,
    });

  // The first project is the default selection, and `?? prev` keeps it once the
  // reader has chosen another — exactly as the old fetch did inline.
  const firstProjectId = withMetrics[0]?.project.id ?? null;
  useEffect(() => {
    setSelectedProjectId((prev) => prev ?? firstProjectId);
  }, [firstProjectId]);

  useEffect(() => {
    if (withMetrics.length === 0) return;

    if (reportType === "cashflow") {
      const item = withMetrics.find((w) => w.project.id === selectedProjectId) || withMetrics[0];
      const n = item.metrics.projection.annualCashFlows.length;
      setColumns(["Start", ...Array.from({ length: n }, (_, i) => `Year ${i + 1}`)]);
      setRows([
        { label: "Annual Cash Flow", unit: "currency", values: [null, ...item.metrics.projection.annualCashFlows] },
        { label: "Cumulative Cash Flow", unit: "currency", values: item.metrics.projection.cumulativeCashFlows },
        { label: "Discounted Cash Flow", unit: "currency", values: item.metrics.projection.discountedCashFlows },
      ]);
      return;
    }

    const columnsByType: Record<string, string[]> = {
      summary: ["Branch", "Initial Investment", "ROI %", "NPV", "IRR %", "Payback (Years)", "Status"],
      comparison: ["Branch", "Initial Investment", "ROI %", "NPV", "IRR %", "Payback (Years)"],
      roi: ["ROI %", "Annualized ROI %"],
      npv: ["NPV", "Profitability Index"],
      irr: ["IRR %"],
      payback: ["Payback (Years)", "Discounted Payback (Years)"],
    };
    setColumns(columnsByType[reportType] || []);

    setRows(withMetrics.map(({ project, metrics }) => {
      const valuesByType: Record<string, (string | number)[]> = {
        summary: [
          project.branch?.name || "Restaurant-wide", fmtCategoryValue(project.initialInvestment, "currency"),
          metrics.roiPercentage != null ? `${metrics.roiPercentage.toFixed(1)}%` : "—", fmtCategoryValue(metrics.npv, "currency"),
          metrics.irrPercentage != null ? `${metrics.irrPercentage.toFixed(1)}%` : "—",
          metrics.paybackPeriodYears != null ? metrics.paybackPeriodYears.toFixed(2) : "Never", project.status,
        ],
        comparison: [
          project.branch?.name || "Restaurant-wide", fmtCategoryValue(project.initialInvestment, "currency"),
          metrics.roiPercentage != null ? `${metrics.roiPercentage.toFixed(1)}%` : "—", fmtCategoryValue(metrics.npv, "currency"),
          metrics.irrPercentage != null ? `${metrics.irrPercentage.toFixed(1)}%` : "—",
          metrics.paybackPeriodYears != null ? metrics.paybackPeriodYears.toFixed(2) : "Never",
        ],
        roi: [metrics.roiPercentage != null ? `${metrics.roiPercentage.toFixed(1)}%` : "—", metrics.annualizedRoiPercentage != null ? `${metrics.annualizedRoiPercentage.toFixed(1)}%` : "—"],
        npv: [fmtCategoryValue(metrics.npv, "currency"), metrics.profitabilityIndex != null ? metrics.profitabilityIndex.toFixed(3) : "—"],
        irr: [metrics.irrPercentage != null ? `${metrics.irrPercentage.toFixed(1)}%` : "No real root"],
        payback: [metrics.paybackPeriodYears != null ? metrics.paybackPeriodYears.toFixed(2) : "Never", metrics.discountedPaybackPeriodYears != null ? metrics.discountedPaybackPeriodYears.toFixed(2) : "Never"],
      };
      return { label: project.name, values: valuesByType[reportType] || [] };
    }));
  }, [reportType, withMetrics, selectedProjectId]);

  const reportTitle = REPORT_TYPES.find((r) => r.key === reportType)?.label || "Investment Report";
  const rowLabel = reportType === "cashflow" ? "Metric" : "Project";

  const cellValue = (v: any, unit?: string) => (v === null ? "—" : typeof v === "number" ? fmtCategoryValue(v, (unit as any) || "currency") : v);

  const handleExportPDF = () => {
    if (rows.length === 0) return;
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    doc.setFontSize(16); doc.setTextColor(177, 0, 0); doc.text(reportTitle, 14, 16);
    autoTable(doc, {
      startY: 24,
      head: [[rowLabel, ...columns]],
      body: rows.map((r) => [r.label, ...r.values.map((v: any) => cellValue(v, r.unit))]),
      theme: "grid", headStyles: { fillColor: [177, 0, 0] }, styles: { fontSize: 9 }, margin: { left: 14, right: 14 },
    });
    doc.save(`investment-${reportType}-report.pdf`);
  };

  const handleExportExcel = async () => {
    if (rows.length === 0) return;
    const workbook = new ExcelJS.Workbook();
    const ws = workbook.addWorksheet("Investment Report");
    ws.columns = [{ width: 28 }, ...columns.map(() => ({ width: 18 }))];
    ws.addRow([reportTitle]).font = { bold: true, size: 14 };
    ws.addRow([]);
    ws.addRow([rowLabel, ...columns]).font = { bold: true };
    rows.forEach((r) => ws.addRow([r.label, ...r.values.map((v: any) => cellValue(v, r.unit))]));
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    saveAs(blob, `investment-${reportType}-report.xlsx`);
  };

  const handleExportCSV = () => {
    if (rows.length === 0) return;
    const lines: string[] = [reportTitle, "", [rowLabel, ...columns].join(",")];
    rows.forEach((r) => lines.push([`"${r.label}"`, ...r.values.map((v: any) => cellValue(v, r.unit))].join(",")));
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    saveAs(blob, `investment-${reportType}-report.csv`);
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
        trailing={
          <div className="flex items-center gap-2">
            {reportType === "cashflow" && withMetrics.length > 0 && (
              <select
                value={selectedProjectId ?? ""}
                onChange={(e) => setSelectedProjectId(Number(e.target.value))}
                aria-label="Project"
                className="rounded-md border border-gray-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-gray-700 outline-none focus:border-[#b10000] print:hidden"
              >
                {withMetrics.map((w) => <option key={w.project.id} value={w.project.id}>{w.project.name}</option>)}
              </select>
            )}
            {!loading && rows.length > 0 && <Tally>{rows.length} rows</Tally>}
          </div>
        }
      >
        {loading && <SkeletonRows count={6} />}

        {!loading && rows.length === 0 && (
          <EmptyState title="No investment projects to report on yet." />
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
                  {rows.map((r) => (
                    <tr key={r.label} className="border-t border-gray-100 transition-colors hover:bg-gray-50/70">
                      <td className="px-3 py-1.5 font-semibold text-gray-800">{r.label}</td>
                      {r.values.map((v: any, i: number) => (
                        <td key={i} className="px-3 py-1.5 text-right tabular-nums text-gray-600">{cellValue(v, r.unit)}</td>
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
