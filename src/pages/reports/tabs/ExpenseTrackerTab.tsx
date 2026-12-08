import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { Pagination, usePagination } from "@/design";
import MobileTableCards from "@/components/common/MobileTableCards";

/**
 * Recorded shop expenses by type, and what they consume of revenue.
 *
 * Extracted from Report.tsx as part of breaking up a 4,254-line component.
 * Chosen by measurement: it referenced 4 values from the
 * parent scope, now its props. The characterisation suite in
 * Report.characterisation.test.tsx is what verifies the move changed nothing.
 */

interface ExpenseTrackerTabProps {
  totalRevenue: any;
  localTotalExpenses: any;
  expenseByType: any;
  expenses: any[];
}

export default function ExpenseTrackerTab({ totalRevenue, localTotalExpenses, expenseByType, expenses }: ExpenseTrackerTabProps) {
  const expensePager = usePagination(expenses, 10);
  return (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
              <div className="border border-gray-200 bg-white px-2.5 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  Total Expenses
                </p>
                <p className="mt-1 text-[17px] font-bold leading-tight tabular-nums text-red-700">
                  ₹{localTotalExpenses.toLocaleString("en-IN")}
                </p>
                <p className="mt-1 text-[11px] text-gray-500">
                  {expenses.length} entries
                </p>
              </div>
              <div className="border border-gray-200 bg-white px-2.5 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  Expense Categories
                </p>
                <p className="mt-1 text-[17px] font-bold leading-tight tabular-nums text-orange-700">
                  {Object.keys(expenseByType).length}
                </p>
                <p className="mt-1 text-[11px] text-gray-500">Distinct types</p>
              </div>
              <div className="border border-gray-200 bg-white px-2.5 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  Avg per Entry
                </p>
                <p className="mt-1 text-[17px] font-bold leading-tight tabular-nums text-blue-700">
                  ₹
                  {expenses.length
                    ? Math.round(
                        localTotalExpenses / expenses.length,
                      ).toLocaleString("en-IN")
                    : 0}
                </p>
                <p className="mt-1 text-[11px] text-gray-500">
                  Per expense logged
                </p>
              </div>
              <div className="border border-gray-200 bg-gray-50/60 p-4">
                <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  Expense / Revenue
                </p>
                <p className="mt-1 text-[17px] font-bold leading-tight tabular-nums text-gray-900">
                  {totalRevenue > 0
                    ? ((localTotalExpenses / totalRevenue) * 100).toFixed(1)
                    : 0}
                  %
                </p>
                <p className="mt-1 text-[11px] text-gray-500">Cost ratio</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
              {/* EXPENSE BY TYPE */}
              <div className="overflow-hidden border border-gray-200 bg-white">
                <div className="border-b border-gray-200 bg-gray-50 px-3 py-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wide text-gray-600">
                    Expense by Category
                  </h3>
                </div>
                {Object.keys(expenseByType).length > 0 ? (
                  <div className="p-3">
                    <ResponsiveContainer width="100%" height={220}>
                      <BarChart
                        data={Object.entries(expenseByType).map(([k, v]) => ({
                          type: k,
                          amount: v,
                        }))}
                        layout="vertical"
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          horizontal={false}
                          stroke="#f1f5f9"
                        />
                        <XAxis
                          type="number"
                          tick={{ fontSize: 10, fill: "#6b7280" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          dataKey="type"
                          type="category"
                          tick={{ fontSize: 10, fill: "#6b7280" }}
                          axisLine={false}
                          tickLine={false}
                          width={90}
                        />
                        <Tooltip
                          formatter={(v: any) =>
                            `₹${Number(v).toLocaleString("en-IN")}`
                          }
                        />
                        <Bar
                          dataKey="amount"
                          fill="#ef4444"
                                                  />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="flex h-[220px] items-center justify-center text-[12px] text-gray-400">
                    No expense data found
                  </div>
                )}
              </div>

              {/* EXPENSE LIST */}
              <div className="overflow-hidden border border-gray-200 bg-white">
                <div className="border-b border-gray-200 bg-gray-50 px-3 py-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wide text-gray-600">
                    Recent Expenses
                  </h3>
                </div>
                {/* A table, not a stack of three-line rows: these are four
                    fields per expense, and only a column lets you compare the
                    amounts down the page. */}
                {expenses.length === 0 ? (
                  <p className="px-3 py-3 text-[11px] text-gray-400">
                    No expenses logged for this period
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <MobileTableCards>
                      <table className="w-full text-[11px]">
                        <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                          <tr>
                            <th className="px-3 py-1.5 text-left">Expense</th>
                            <th className="px-3 py-1.5 text-left">Category</th>
                            <th className="px-3 py-1.5 text-left">Date</th>
                            <th className="px-3 py-1.5 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {expensePager.pageRows.map((e: any) => (
                            <tr
                              key={e.id}
                              className="border-t border-gray-100 transition-colors hover:bg-gray-50/70"
                            >
                              <td className="px-3 py-1.5 font-semibold text-gray-900">
                                {e.title}
                              </td>
                              <td className="px-3 py-1.5 text-gray-500">
                                {String(e.expenseType ?? "").replace(/_/g, " ")}
                              </td>
                              <td className="px-3 py-1.5 tabular-nums text-gray-500">
                                {new Date(
                                  e.expenseDate || e.createdAt,
                                ).toLocaleDateString("en-IN", {
                                  day: "2-digit",
                                  month: "short",
                                  year: "2-digit",
                                })}
                              </td>
                              {/* Neutral, not red. Every row here is an expense,
                                  so colouring all of them red said nothing — and
                                  fixed decimals keep the column aligned. */}
                              <td className="px-3 py-1.5 text-right font-bold tabular-nums text-gray-900">
                                ₹
                                {Number(e.amount).toLocaleString("en-IN", {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </MobileTableCards>
                  </div>
                )}
                <Pagination
                  page={expensePager.page}
                  totalPages={expensePager.totalPages}
                  onPageChange={expensePager.setPage}
                  pageSize={expensePager.pageSize}
                  onPageSizeChange={expensePager.setPageSize}
                  range={{ from: expensePager.from, to: expensePager.to, total: expensePager.total, noun: "expenses" }}
                />
              </div>
            </div>
          </div>
  );
}
