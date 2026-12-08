import { useMemo, useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import { ArrowDownTrayIcon, PrinterIcon } from "@heroicons/react/24/outline";
import { useAppSelector } from "@/store";
import {
  useGetAiExecutiveBriefQuery,
  useGetAiInsightsQuery,
  useGetAiRisksQuery,
  useGetAiOpportunitiesQuery,
  useGetAiBranchNarrativesQuery,
} from "@/store/api/aiApi";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, SkeletonRows, Tally } from "@/components/common/dashboardUi";

const REPORT_TYPES = [
  { key: "executive", label: "AI Executive Report" },
  { key: "insights", label: "Business Insight Report" },
  { key: "risk", label: "Risk Assessment Report" },
  { key: "opportunity", label: "Opportunity Report" },
  { key: "branch", label: "Branch AI Report" },
  { key: "weekly", label: "Weekly Executive Summary" },
];

export default function ReportsTab({ period }: { period: string }) {
  const { user } = useAppSelector((s) => s.auth);

  const [reportType, setReportType] = useState("executive");

  /**
   * Five report shapes over five model calls. Each query is skipped unless its
   * report type is selected, so only one ever runs — the same as the
   * if/else-if chain this replaces.
   *
   * All five are the same endpoints the individual tabs use, so switching
   * between a tab and its report no longer re-runs the model. That is the whole
   * reason this module was worth migrating: these are not cheap reads.
   *
   * Note the missing branchId. This tab deliberately reports restaurant-wide
   * while the single tabs scope to a branch, so they are separate cache
   * entries — a different question, not a duplicate.
   */
  const restaurantId = user?.restaurantId as number;
  const off = !user?.restaurantId;
  const only = (...types: string[]) => ({
    skip: off || !types.includes(reportType),
  });

  const briefQ = useGetAiExecutiveBriefQuery(
    { restaurantId, period },
    only("executive", "weekly"),
  );
  const insightsQ = useGetAiInsightsQuery({ restaurantId, period }, only("insights"));
  const risksQ = useGetAiRisksQuery({ restaurantId, period }, only("risk"));
  const oppsQ = useGetAiOpportunitiesQuery(
    { restaurantId, period },
    only("opportunity"),
  );
  const narrativesQ = useGetAiBranchNarrativesQuery(
    { restaurantId, period },
    only("branch"),
  );

  const loading =
    briefQ.isFetching ||
    insightsQ.isFetching ||
    risksQ.isFetching ||
    oppsQ.isFetching ||
    narrativesQ.isFetching;

  const { summaryLines, columns, rows } = useMemo((): {
    summaryLines: string[];
    columns: string[];
    // The row shape the table renders, kept explicit so the render
    // callbacks below still infer their parameters.
    rows: { label: string; values: string[] }[];
  } => {
    if (reportType === "executive" || reportType === "weekly") {
      const brief = briefQ.data;
      return {
        summaryLines: brief
          ? [
              `Business Health: ${brief.businessHealth.overall}/100 (${brief.businessHealth.status})`,
              `Budget Performance: ${brief.budgetPerformance}`,
              `Forecast Summary: ${brief.forecastSummary}`,
              `Investment Updates: ${brief.investmentUpdates}`,
            ]
          : [],
        columns: ["Category", "Severity", "Summary"],
        rows: brief
          ? [
              ...brief.biggestWins.map((w: any) => ({ label: w.title, values: ["Opportunity", w.severity, w.summary] })),
              ...brief.biggestRisks.map((r: any) => ({ label: r.title, values: ["Risk", r.severity, r.summary] })),
              ...brief.immediatePriorities.map((p: string) => ({ label: p, values: ["Priority", "\u2014", "Immediate priority flagged by the AI Advisor"] })),
            ]
          : [],
      };
    }
    if (reportType === "insights") {
      return {
        summaryLines: [],
        columns: ["Category", "Severity", "Confidence", "Summary"],
        rows: (insightsQ.data || []).map((i: any) => ({ label: i.title, values: [i.category, i.severity, i.confidence, i.summary] })),
      };
    }
    if (reportType === "risk") {
      return {
        summaryLines: [],
        columns: ["Severity", "Confidence", "Summary", "Recommended Action"],
        rows: (risksQ.data || []).map((r: any) => ({ label: r.title, values: [r.severity, r.confidence, r.summary, r.recommendedActions[0] || "\u2014"] })),
      };
    }
    if (reportType === "opportunity") {
      return {
        summaryLines: [],
        columns: ["Confidence", "Summary", "Recommended Action"],
        rows: (oppsQ.data || []).map((o: any) => ({ label: o.title, values: [o.confidence, o.summary, o.recommendedActions[0] || "\u2014"] })),
      };
    }
    if (reportType === "branch") {
      return {
        summaryLines: [],
        columns: ["Health Score", "Narrative"],
        rows: (narrativesQ.data || []).map((n: any) => ({ label: n.branchName, values: [String(n.healthScore), n.narrative] })),
      };
    }
    return { summaryLines: [], columns: [], rows: [] };
  }, [
    reportType,
    briefQ.data,
    insightsQ.data,
    risksQ.data,
    oppsQ.data,
    narrativesQ.data,
  ]);

  const reportTitle = REPORT_TYPES.find((r) => r.key === reportType)?.label || "AI Report";
  const rowLabel = reportType === "branch" ? "Branch" : reportType === "risk" || reportType === "opportunity" ? "Title" : "Item";

  const handleExportPDF = () => {
    if (rows.length === 0 && summaryLines.length === 0) return;
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    doc.setFontSize(16); doc.setTextColor(177, 0, 0); doc.text(reportTitle, 14, 16);
    let startY = 24;
    if (summaryLines.length > 0) {
      doc.setFontSize(10); doc.setTextColor(60, 60, 60);
      summaryLines.forEach((line, i) => doc.text(line, 14, startY + i * 6));
      startY += summaryLines.length * 6 + 6;
    }
    if (rows.length > 0) {
      autoTable(doc, { startY, head: [[rowLabel, ...columns]], body: rows.map((r) => [r.label, ...r.values]), theme: "grid", headStyles: { fillColor: [177, 0, 0] }, styles: { fontSize: 9 }, margin: { left: 14, right: 14 } });
    }
    doc.save(`ai-${reportType}-report.pdf`);
  };

  const handleExportExcel = async () => {
    if (rows.length === 0 && summaryLines.length === 0) return;
    const workbook = new ExcelJS.Workbook();
    const ws = workbook.addWorksheet("AI Report");
    ws.columns = [{ width: 32 }, ...columns.map(() => ({ width: 30 }))];
    ws.addRow([reportTitle]).font = { bold: true, size: 14 };
    ws.addRow([]);
    summaryLines.forEach((line) => ws.addRow([line]));
    if (summaryLines.length > 0) ws.addRow([]);
    ws.addRow([rowLabel, ...columns]).font = { bold: true };
    rows.forEach((r) => ws.addRow([r.label, ...r.values]));
    const buffer = await workbook.xlsx.writeBuffer();
    saveAs(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `ai-${reportType}-report.xlsx`);
  };

  const handleExportCSV = () => {
    if (rows.length === 0 && summaryLines.length === 0) return;
    const lines: string[] = [reportTitle, "", ...summaryLines, "", [rowLabel, ...columns].join(",")];
    rows.forEach((r) => lines.push([`"${r.label}"`, ...r.values.map((v) => `"${v.replace(/"/g, '""')}"`)].join(",")));
    saveAs(new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" }), `ai-${reportType}-report.csv`);
  };

  const handlePrint = () => window.print();

  return (
    <div className="space-y-2">
      {/* REPORT PICKER — the type is the main choice here, so it reads as a list, not a dropdown. */}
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
        trailing={rows.length > 0 ? <Tally>{rows.length} rows</Tally> : undefined}
      >
        {loading && <SkeletonRows count={6} />}

        {!loading && rows.length === 0 && summaryLines.length === 0 && (
          <EmptyState title="Nothing to report for this type and period." />
        )}

        {!loading && summaryLines.length > 0 && (
          <div className="grid grid-cols-1 divide-y divide-gray-100 border-b border-gray-200 sm:grid-cols-2 sm:divide-x">
            {summaryLines.map((line, i) => {
              const [label, ...rest] = line.split(": ");
              const value = rest.join(": ");
              return (
                <div key={i} className="px-3 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">{label}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-gray-800">{value || label}</p>
                </div>
              );
            })}
          </div>
        )}

        {!loading && rows.length > 0 && (
            <div className="overflow-x-auto">
              <MobileTableCards>
              <table className="w-full text-[11px]">
                <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  <tr><th className="px-3 py-1.5 text-left">{rowLabel}</th>{columns.map((c) => <th key={c} className="px-3 py-1.5 text-left">{c}</th>)}</tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className="border-t border-gray-100 transition-colors hover:bg-gray-50/70">
                      <td className="px-3 py-1.5 font-semibold text-gray-800">{r.label}</td>
                      {r.values.map((v, j) => <td key={j} className="px-3 py-1.5 text-gray-600">{v}</td>)}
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
