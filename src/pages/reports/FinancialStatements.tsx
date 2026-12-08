import { useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import {
  DocumentTextIcon,
  ArrowDownTrayIcon,
  PrinterIcon,
} from "@heroicons/react/24/outline";
import { useAppSelector } from "@/store";
import { useTabParam } from "@/hooks/useTabParam";
import { useGetFinancialStatementQuery } from "@/store/api/reportsApi";
import {
  EmptyState,
  Panel,
  SegmentButton,
  Segmented,
  Skeleton,
} from "@/components/common/dashboardUi";

const STATEMENT_TYPES = [
  { key: "pnl", label: "Profit & Loss" },
  { key: "income", label: "Income Statement" },
  { key: "expense", label: "Expense Statement" },
  { key: "foodCost", label: "Food Cost" },
  { key: "labour", label: "Labour" },
  { key: "utility", label: "Utility" },
  { key: "branchSummary", label: "Branch Summary" },
  { key: "restaurantSummary", label: "Restaurant Summary" },
] as const;

const STATEMENT_KEYS = STATEMENT_TYPES.map((t) => t.key) as unknown as readonly (typeof STATEMENT_TYPES)[number]["key"][];

const PERIODS = [
  { key: "today", label: "Today" },
  { key: "currentWeek", label: "This Week" },
  { key: "currentMonth", label: "This Month" },
  { key: "currentQuarter", label: "This Quarter" },
  { key: "currentYear", label: "This Year" },
];

// Local calendar date (YYYY-MM-DD) for filenames — NOT isoString.slice(0, 10),
// which reads the UTC calendar date and silently goes a day off whenever the
// browser's timezone is ahead of UTC (e.g. IST), the same class of bug fixed
// in finance.statements.service.ts's fmtDate on the backend.
const localDateStr = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const fmtValue = (row: { value: number | string; unit?: string }) => {
  if (typeof row.value === "string") return row.value;
  if (row.unit === "percentage") return `${row.value.toFixed(1)}%`;
  if (row.unit === "count") return String(row.value);
  return `₹${Math.round(row.value).toLocaleString("en-IN")}`;
};

/** A negative figure on a statement is a loss or a credit — worth seeing without reading the sign. */
const valueTone = (row: { value: number | string }) =>
  typeof row.value === "number" && row.value < 0 ? "text-red-700" : "text-gray-900";

export default function FinancialStatements() {
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);

  // In the URL, so a particular statement can be reloaded, bookmarked or sent
  // to someone — these are eight distinct documents, not a filter on one.
  const [statementType, setStatementType] = useTabParam(STATEMENT_KEYS, "pnl");
  const [period, setPeriod] = useState("currentMonth");

  const ready = Boolean(user?.restaurantId && selectedBranch?.id);

  // Keyed by statement type and period, so switching between P&L, balance
  // sheet and cash flow — which people do repeatedly while reading — no longer
  // refetches each one every time.
  const {
    data: statement,
    isFetching: loading,
    isError,
  } = useGetFinancialStatementQuery(
    {
      restaurantId: user?.restaurantId as number,
      branchId: selectedBranch?.id as number,
      statementType,
      period,
    },
    { skip: !ready },
  );

  const handleExportPDF = () => {
    if (!statement) return;
    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });
    doc.setFontSize(16);
    doc.setTextColor(177, 0, 0);
    doc.text(statement.title, 14, 16);
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text(statement.subtitle, 14, 22);

    let y = 30;
    statement.sections.forEach((section: any) => {
      autoTable(doc, {
        startY: y,
        head: [[section.title, ""]],
        body: section.rows.map((r: any) => [r.label, fmtValue(r)]),
        theme: "grid",
        headStyles: { fillColor: [177, 0, 0] },
        styles: { fontSize: 9 },
        margin: { left: 14, right: 14 },
      });
      y = (doc as any).lastAutoTable.finalY + 8;
    });

    doc.save(`${statement.type}-${localDateStr(statement.startDate)}.pdf`);
  };

  const handleExportExcel = async () => {
    if (!statement) return;
    const workbook = new ExcelJS.Workbook();
    const ws = workbook.addWorksheet(statement.title.slice(0, 31));
    ws.columns = [{ width: 36 }, { width: 20 }];
    ws.addRow([statement.title]).font = { bold: true, size: 14 };
    ws.addRow([statement.subtitle]);
    ws.addRow([]);
    statement.sections.forEach((section: any) => {
      const headerRow = ws.addRow([section.title]);
      headerRow.font = { bold: true };
      section.rows.forEach((r: any) => {
        const row = ws.addRow([r.label, fmtValue(r)]);
        if (r.isTotal) row.font = { bold: true };
      });
      ws.addRow([]);
    });
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    saveAs(blob, `${statement.type}-${localDateStr(statement.startDate)}.xlsx`);
  };

  const handleExportCSV = () => {
    if (!statement) return;
    const lines: string[] = [statement.title, statement.subtitle, ""];
    statement.sections.forEach((section: any) => {
      lines.push(section.title);
      section.rows.forEach((r: any) => {
        lines.push(`"${r.label}","${fmtValue(r)}"`);
      });
      lines.push("");
    });
    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    saveAs(blob, `${statement.type}-${localDateStr(statement.startDate)}.csv`);
  };

  const handlePrint = () => window.print();

  const exportButtons = (
    <div className="flex flex-wrap items-center gap-1 print:hidden">
      <button type="button" onClick={handleExportPDF} className="flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-600 transition hover:bg-gray-50"><ArrowDownTrayIcon className="h-3 w-3" /> PDF</button>
      <button type="button" onClick={handleExportExcel} className="flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-600 transition hover:bg-gray-50"><ArrowDownTrayIcon className="h-3 w-3" /> Excel</button>
      <button type="button" onClick={handleExportCSV} className="flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-600 transition hover:bg-gray-50"><ArrowDownTrayIcon className="h-3 w-3" /> CSV</button>
      <button type="button" onClick={handlePrint} className="flex items-center gap-1 rounded-md bg-[#b10000] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000]"><PrinterIcon className="h-3 w-3" /> Print</button>
    </div>
  );

  return (
    <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
      <div className="mx-auto flex h-full w-full flex-col gap-2 overflow-hidden">
        <div className="border border-gray-200 bg-white print:hidden">
          <div className="flex flex-col gap-2 px-3 py-2.5 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-[#b10000]">
                <DocumentTextIcon className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-[17px] font-bold leading-tight tracking-tight text-gray-900">
                  Financial Statements
                </h1>
                <p className="text-[11px] leading-tight text-gray-500">
                  Daily, monthly, quarterly and yearly statements from the shared finance engine
                </p>
              </div>
            </div>

            <Segmented>
              {PERIODS.map((p) => (
                <SegmentButton key={p.key} active={period === p.key} onClick={() => setPeriod(p.key)}>
                  {p.label}
                </SegmentButton>
              ))}
            </Segmented>
          </div>

          {/* The eight statements are the page's primary navigation, so they read
              as a row of choices rather than hiding inside a dropdown. */}
          <div className="flex flex-wrap items-center gap-1 border-t border-gray-200 bg-gray-50 px-3 py-1.5">
            {STATEMENT_TYPES.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setStatementType(t.key)}
                aria-current={statementType === t.key ? "page" : undefined}
                className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                  statementType === t.key
                    ? "border-[#b10000] bg-[#b10000] text-white"
                    : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto border border-gray-200 bg-white p-3 print:border-none print:p-0">
          {!ready && (
            <Panel title="Financial Statements">
              <EmptyState title="Select a branch to view its statements." />
            </Panel>
          )}

          {ready && loading && (
            <div className="space-y-2">
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-80 w-full" />
            </div>
          )}

          {ready && !loading && isError && (
            <Panel title="Financial Statements">
              <EmptyState title="Couldn't load this statement. Check the connection and try again." />
            </Panel>
          )}

          {ready && !loading && !isError && statement && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border border-gray-200 bg-white px-3 py-2 print:border-none print:px-0">
                <div>
                  <h2 className="text-[14px] font-bold text-gray-900">{statement.title}</h2>
                  <p className="text-[11px] text-gray-500">{statement.subtitle}</p>
                </div>
                {exportButtons}
              </div>

              {statement.sections.length === 0 ? (
                <Panel title="Statement">
                  <EmptyState title="No data for this period." />
                </Panel>
              ) : (
                /*
                 * One panel, with the sections flowed into newspaper columns.
                 *
                 * A single full-width column threw each label to the left edge
                 * and its figure to the right with a screen of nothing between
                 * them; constraining it to a document measure fixed that but
                 * left the screen half empty. Columns solve both: the width
                 * carries actual content, and each label sits beside its figure.
                 *
                 * Reading order survives because CSS columns fill top-to-bottom
                 * before wrapping — the P&L still reads Revenue → COGS → Gross
                 * Profit → Expenses → Net Result, down one column then the next.
                 * `break-inside-avoid` keeps a section from splitting across the
                 * gap, and the column rule separates them without a box each.
                 */
                <Panel bodyClass="p-3">
                  <div className="columns-1 gap-8 [column-rule:1px_solid_#e5e7eb] lg:columns-2 2xl:columns-3 print:columns-2">
                    {statement.sections.map((section: any, i: number) => (
                      <section key={i} className="mb-4 break-inside-avoid last:mb-0">
                        <h3 className="mb-1 bg-gray-50 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                          {section.title}
                        </h3>
                        <table className="w-full text-[12px]">
                          <tbody>
                            {section.rows.map((r: any, j: number) => (
                              <tr
                                key={j}
                                className={r.isTotal ? "" : "transition-colors hover:bg-gray-50/60"}
                              >
                                <td
                                  className={`py-1 pr-3 ${
                                    r.isTotal
                                      ? "border-t border-gray-300 pl-2 pt-1.5 font-bold text-gray-900"
                                      : "pl-4 text-gray-700"
                                  }`}
                                >
                                  {r.label}
                                </td>
                                {/* tabular-nums so the rupee figures line up digit
                                    for digit down the column — the one thing a
                                    statement must get right. */}
                                <td
                                  className={`w-px whitespace-nowrap py-1 pl-4 pr-2 text-right tabular-nums ${
                                    r.isTotal
                                      ? "border-t border-gray-300 pt-1.5 font-bold"
                                      : "font-semibold"
                                  } ${valueTone(r)}`}
                                >
                                  {fmtValue(r)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </section>
                    ))}
                  </div>
                </Panel>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
