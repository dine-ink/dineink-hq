import { useEffect, useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import { ArrowDownTrayIcon, PrinterIcon } from "@heroicons/react/24/outline";
import { useAppSelector } from "@/store";
import { useGetBudgetsQuery, useGetBudgetVarianceQuery } from "@/store/api/budgetsApi";
import { fmtCategoryValue, fmtSignedPercentage, signedText } from "./budgetCategories";
import { AchievementBar, VarianceStatusLabel } from "./budgetUi";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, SkeletonRows, Tally } from "@/components/common/dashboardUi";

// Monthly/Quarterly/Yearly/Variance Report are all the same underlying
// Budget vs Actual data at a different period granularity — one flexible
// generator instead of four near-duplicate ones. Branch vs Restaurant
// report is just a matter of which budget (branch-scoped or
// restaurant-wide) is selected below, not a different data shape.
/**
 * The report is named after the period it covers. These were a separate
 * "report type" dropdown whose four values were the four period keys verbatim,
 * so picking a period and picking a report type were the same choice offered
 * twice — the page's period control is now the only one.
 */
const REPORT_TITLES: Record<string, string> = {
  currentMonth: "Monthly Budget Report",
  currentQuarter: "Quarterly Budget Report",
  currentYear: "Yearly Budget Report",
  custom: "Variance Report (Custom Range)",
};

// Same local-date helper as FinancialStatements.tsx — avoids the UTC-slice
// off-by-one when the browser is ahead of UTC (IST).
const localDateStr = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function ReportsTab({
  period,
  customFrom,
  customTo,
}: {
  period: string;
  customFrom: string;
  customTo: string;
}) {
  const { user } = useAppSelector((s) => s.auth);
  const restaurantId = user?.restaurantId as number;

  const [selectedBudgetId, setSelectedBudgetId] = useState<number | null>(null);

  const { data: budgets = [] } = useGetBudgetsQuery(
    { restaurantId },
    { skip: !user?.restaurantId },
  );

  const rangeReady = period !== "custom" || Boolean(customFrom && customTo);
  const { data: variance, isFetching: loading } = useGetBudgetVarianceQuery(
    { restaurantId, budgetId: selectedBudgetId as number, period, from: customFrom, to: customTo },
    { skip: !selectedBudgetId || !user?.restaurantId || !rangeReady },
  );

  useEffect(() => {
    setSelectedBudgetId(budgets[0]?.id ?? null);
  }, [budgets]);

  const selectedBudget = budgets.find((b) => b.id === selectedBudgetId);
  const reportTitle = REPORT_TITLES[period] || "Budget Report";
  const reportSubtitle = selectedBudget
    ? `${selectedBudget.name} · ${selectedBudget.branch?.name || "Restaurant-wide"} · ${variance ? `${localDateStr(variance.startDate ?? "")} to ${localDateStr(variance.endDate ?? "")}` : ""}`
    : "";

  const handleExportPDF = () => {
    if (!variance) return;
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    doc.setFontSize(16);
    doc.setTextColor(177, 0, 0);
    doc.text(reportTitle, 14, 16);
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text(reportSubtitle, 14, 22);

    autoTable(doc, {
      startY: 28,
      head: [["Category", "Budget", "Actual", "Variance", "Variance %", "Achievement %", "Status"]],
      body: (variance.rows ?? []).map((r: any) => [
        r.label,
        fmtCategoryValue(r.budget, r.unit),
        fmtCategoryValue(r.actual, r.unit),
        r.variance != null ? fmtCategoryValue(r.variance, r.unit) : "—",
        r.variancePercentage != null ? `${r.variancePercentage.toFixed(1)}%` : "—",
        r.achievementPercentage != null ? `${r.achievementPercentage.toFixed(0)}%` : "—",
        r.status,
      ]),
      theme: "grid",
      headStyles: { fillColor: [177, 0, 0] },
      styles: { fontSize: 9 },
      margin: { left: 14, right: 14 },
    });

    doc.save(`budget-report-${selectedBudgetId}-${localDateStr(variance.startDate ?? "")}.pdf`);
  };

  const handleExportExcel = async () => {
    if (!variance) return;
    const workbook = new ExcelJS.Workbook();
    const ws = workbook.addWorksheet("Budget Report");
    ws.columns = [{ width: 28 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 14 }, { width: 16 }, { width: 14 }];
    ws.addRow([reportTitle]).font = { bold: true, size: 14 };
    ws.addRow([reportSubtitle]);
    ws.addRow([]);
    const header = ws.addRow(["Category", "Budget", "Actual", "Variance", "Variance %", "Achievement %", "Status"]);
    header.font = { bold: true };
    (variance.rows ?? []).forEach((r: any) => {
      ws.addRow([
        r.label,
        fmtCategoryValue(r.budget, r.unit),
        fmtCategoryValue(r.actual, r.unit),
        r.variance != null ? fmtCategoryValue(r.variance, r.unit) : "—",
        r.variancePercentage != null ? `${r.variancePercentage.toFixed(1)}%` : "—",
        r.achievementPercentage != null ? `${r.achievementPercentage.toFixed(0)}%` : "—",
        r.status,
      ]);
    });
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    saveAs(blob, `budget-report-${selectedBudgetId}-${localDateStr(variance.startDate ?? "")}.xlsx`);
  };

  const handleExportCSV = () => {
    if (!variance) return;
    const lines: string[] = [reportTitle, reportSubtitle, "", "Category,Budget,Actual,Variance,Variance %,Achievement %,Status"];
    (variance.rows ?? []).forEach((r: any) => {
      lines.push(
        [
          `"${r.label}"`,
          fmtCategoryValue(r.budget, r.unit),
          fmtCategoryValue(r.actual, r.unit),
          r.variance != null ? fmtCategoryValue(r.variance, r.unit) : "—",
          r.variancePercentage != null ? `${r.variancePercentage.toFixed(1)}%` : "—",
          r.achievementPercentage != null ? `${r.achievementPercentage.toFixed(0)}%` : "—",
          r.status,
        ].join(","),
      );
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    saveAs(blob, `budget-report-${selectedBudgetId}-${localDateStr(variance.startDate ?? "")}.csv`);
  };

  const handlePrint = () => window.print();

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Budget</label>
          <select
            value={selectedBudgetId ?? ""}
            onChange={(e) => setSelectedBudgetId(Number(e.target.value))}
            aria-label="Budget"
            className="rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-700 outline-none focus:border-[#b10000]"
          >
            {budgets.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.branch?.name || "Restaurant-wide"})
              </option>
            ))}
          </select>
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
          !loading && variance ? <Tally>{(variance.rows ?? []).length} rows</Tally> : undefined
        }
      >
        {reportSubtitle && (
          <p className="border-b border-gray-100 px-3 py-1.5 text-[10px] text-gray-500">
            {reportSubtitle}
          </p>
        )}

        {loading && <SkeletonRows count={6} />}

        {!loading && !variance && (
          <EmptyState title="Pick a budget to build this report." />
        )}

        {!loading && variance && (
          <div className="overflow-x-auto">
            <MobileTableCards>
              <table className="w-full min-w-[34rem] text-[11px]">
                <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-3 py-1.5 text-left">Category</th>
                    <th className="px-3 py-1.5 text-right">Budget</th>
                    <th className="px-3 py-1.5 text-right">Actual</th>
                    <th className="px-3 py-1.5 text-right">Variance</th>
                    <th className="px-3 py-1.5 text-right">Variance %</th>
                    <th className="w-28 px-3 py-1.5 text-left">Achievement</th>
                    <th className="px-3 py-1.5 text-left">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(variance.rows ?? []).map((r: any) => (
                    <tr key={r.category} className="border-t border-gray-100 transition-colors hover:bg-gray-50/70">
                      <td className="px-3 py-1.5 font-semibold text-gray-800">{r.label}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-500">{fmtCategoryValue(r.budget, r.unit)}</td>
                      <td className="px-3 py-1.5 text-right font-bold tabular-nums text-gray-900">{fmtCategoryValue(r.actual, r.unit)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">{r.variance != null ? fmtCategoryValue(r.variance, r.unit) : "—"}</td>
                      <td className={`px-3 py-1.5 text-right font-semibold tabular-nums ${signedText(r.variancePercentage)}`}>
                        {fmtSignedPercentage(r.variancePercentage)}
                      </td>
                      <td className="px-3 py-1.5"><AchievementBar percentage={r.achievementPercentage} /></td>
                      <td className="px-3 py-1.5"><VarianceStatusLabel status={r.status} /></td>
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
