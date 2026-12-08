import { useState, useEffect } from "react";
import { useAppSelector } from "@/store";
import {
  CalendarDaysIcon,
  ChartBarIcon,
  CurrencyRupeeIcon,
  ReceiptPercentIcon,
  ShoppingBagIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { SearchBar, Pagination, usePagination } from "@/design";
import MobileTableCards from "@/components/common/MobileTableCards";
import { Skeleton } from "@/components/common/dashboardUi";
import { clampToToday, todayISO } from "@/utils/dates";

export default function Bills() {
  const API_URL = import.meta.env.VITE_API_URL;
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user, token } = useAppSelector((s) => s.auth);
  const [search, setSearch] = useState("");
  const [bills, setBills] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedBill, setSelectedBill] = useState<any>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchBills(controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBranch?.id, dateFrom, dateTo]);

  const fetchBills = async (signal?: AbortSignal) => {
    if (!selectedBranch?.id || !user?.restaurantId) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError("");
      // The date filter below used to be purely client-side, re-filtering
      // whatever the backend happened to return — but the backend had no
      // date bound of its own and was capped to the 200 most recent bills,
      // so a selected range earlier than that cutoff would silently show
      // nothing rather than the real (missing) data. Passing from/to
      // through makes the backend apply a real date filter instead.
      const params = new URLSearchParams();
      if (dateFrom) params.set("from", dateFrom);
      if (dateTo) params.set("to", dateTo);
      const qs = params.toString();
      const res = await fetch(
        `${API_URL}/api/bills/${user.restaurantId}/${selectedBranch.id}/branchwise${qs ? `?${qs}` : ""}`,
        { signal, headers: { Authorization: `Bearer ${token}` } },
      );
      const data = await res.json();
      // `success` is this API's envelope, and it is what the rest of the app
      // checks — a non-2xx still carries it, and a response that is not JSON
      // at all throws above and lands in the catch.
      if (!data?.success) {
        throw new Error(data?.message || "Couldn't load bills");
      }
      setBills(data.bills ?? []);
    } catch (err) {
      // An aborted request is the effect cleaning up after itself, not a
      // failure — anything else is, and used to vanish silently.
      if (err instanceof DOMException && err.name === "AbortError") return;
      setBills([]);
      setError(err instanceof Error ? err.message : "Couldn't load bills");
    } finally {
      setLoading(false);
    }
  };

  const filtered = bills.filter((b) => {
    const s = search.toLowerCase();
    const customerName =
      typeof b.customer === "string" ? b.customer : b.customer?.name || "";
    const customerPhone = b.customerPhone || b.customer?.phone || "";
    const billStatus = b.paymentStatus || b.status || "";
    const matchesSearch =
      customerName.toLowerCase().includes(s) ||
      customerPhone.includes(search) ||
      (b.paymentMethod || "").toLowerCase().includes(s) ||
      (b.orderType || "").toLowerCase().includes(s) ||
      String(b.total).includes(search) ||
      String(b.id).includes(search);
    const matchesStatus = statusFilter === "ALL" || billStatus === statusFilter;
    const billDate = b.createdAt ? new Date(b.createdAt) : null;
    const matchesFrom =
      !dateFrom || (billDate && billDate >= new Date(dateFrom));
    const matchesTo =
      !dateTo || (billDate && billDate <= new Date(dateTo + "T23:59:59"));
    return matchesSearch && matchesStatus && matchesFrom && matchesTo;
  });

  const pager = usePagination(filtered, 10);
  const paginated = pager.pageRows;
  const activeBills = filtered.filter(
    (b) => (b.paymentStatus || b.status) !== "CANCELLED",
  );
  // Revenue/Avg Bill must count only PAID bills — matching the definition
  // used everywhere else in the app (Finance Engine, Dashboard, Insights).
  // "Bills" (activeBills.length below) intentionally still includes
  // unpaid/pending transactions and in-progress kitchen orders, since this
  // page's own job is showing what needs to be collected/completed, not
  // just what's already been paid.
  const paidBills = filtered.filter(
    (b) => (b.paymentStatus || b.status) === "PAID",
  );
  const totalSales = paidBills.reduce((s, b) => s + (b.total || 0), 0);
  const avgBill = paidBills.length
    ? Math.round(totalSales / paidBills.length)
    : 0;

  const ORDER_BADGE: Record<string, string> = {
    DINE_IN: "bg-blue-50 text-blue-600",
    ONLINE: "bg-violet-50 text-violet-600",
    TAKEAWAY: "bg-orange-50 text-orange-600",
  };

  if (loading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-96 w-full" />
        <span className="sr-only">Loading bills...</span>
      </div>
    );
  }

  return (
    <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
      <div className="mx-auto flex h-full w-full flex-col gap-2 overflow-hidden">
        <div className="border border-gray-200 bg-white px-3 py-2.5">
          <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-[#b10000]">
                <ReceiptPercentIcon className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-[17px] font-bold leading-tight tracking-tight text-gray-900">
                  Billing Overview
                </h1>
                <p className="text-[11px] leading-tight text-gray-500">
                  Revenue, payments and transaction history
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                {
                  label: "Revenue",
                  value: `₹${totalSales.toLocaleString("en-IN")}`,
                  icon: CurrencyRupeeIcon,
                  cls: "border-emerald-100 bg-emerald-50",
                  val: "text-emerald-700",
                  icon_bg: "bg-emerald-100",
                  icon_cls: "text-emerald-600",
                },
                {
                  label: "Bills",
                  value: activeBills.length,
                  icon: ShoppingBagIcon,
                  cls: "border-blue-100 bg-blue-50",
                  val: "text-blue-700",
                  icon_bg: "bg-blue-100",
                  icon_cls: "text-blue-600",
                },
                {
                  label: "Avg Bill",
                  value: `₹${avgBill.toLocaleString("en-IN")}`,
                  icon: ChartBarIcon,
                  cls: "border-orange-100 bg-orange-50",
                  val: "text-orange-700",
                  icon_bg: "bg-orange-100",
                  icon_cls: "text-orange-600",
                },
                {
                  label: "Paid",
                  value: filtered.filter(
                    (b) => (b.paymentStatus || b.status) === "PAID",
                  ).length,
                  icon: CalendarDaysIcon,
                  cls: "border-violet-100 bg-violet-50",
                  val: "text-violet-700",
                  icon_bg: "bg-violet-100",
                  icon_cls: "text-violet-600",
                },
              ].map((k) => {
                const Icon = k.icon;
                return (
                  <div
                    key={k.label}
                    className="flex items-center gap-2 border border-gray-200 bg-white px-2.5 py-1.5"
                  >
                    <Icon className={`h-3.5 w-3.5 shrink-0 ${k.icon_cls}`} />
                    <div>
                      <p className="text-[9px] font-bold uppercase tracking-wide text-gray-500">
                        {k.label}
                      </p>
                      <p
                        className={`text-[13px] font-bold leading-none tabular-nums ${k.val}`}
                      >
                        {k.value}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* A failed load used to be indistinguishable from a branch with no
            bills — both rendered the empty table. */}
        {error && (
          <p
            role="alert"
            className="border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700"
          >
            {error}
          </p>
        )}

        {/* ── BILLS TABLE ────────────────────────────────── */}
        <div className="overflow-hidden border border-gray-200 bg-white">
          {/* Table header */}
          <div className="border-b border-gray-200 bg-gray-50 px-3 py-2">
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-[11px] font-bold uppercase tracking-wide text-gray-600">
                  Recent Bills
                </h2>
                <p className="text-[10px] text-gray-500">
                  {filtered.length} records · click a row for details
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 border border-gray-200 bg-white px-2.5 h-9">
                  <CalendarDaysIcon className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                  <input
                    type="date"
                    value={dateFrom}
                    max={dateTo || todayISO()}
                    onChange={(e) => {
                      setDateFrom(clampToToday(e.target.value));
                      pager.setPage(1);
                    }}
                    className="text-[12px] text-gray-700 outline-none bg-transparent"
                  />
                  <span className="text-[11px] text-gray-300">—</span>
                  <input
                    type="date"
                    value={dateTo}
                    min={dateFrom || undefined}
                    max={todayISO()}
                    onChange={(e) => {
                      setDateTo(clampToToday(e.target.value));
                      pager.setPage(1);
                    }}
                    className="text-[12px] text-gray-700 outline-none bg-transparent"
                  />
                  {(dateFrom || dateTo) && (
                    <button
                      onClick={() => {
                        setDateFrom("");
                        setDateTo("");
                        pager.setPage(1);
                      }}
                      className="ml-1 text-[10px] font-bold text-gray-400 hover:text-red-500 transition"
                    >
                      ✕
                    </button>
                  )}
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    pager.setPage(1);
                  }}
                  className="h-9 border border-gray-200 bg-white px-3 text-[12px] text-gray-700 outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-100"
                >
                  <option value="ALL">All Status</option>
                  <option value="PAID">Paid</option>
                  <option value="UNPAID">Unpaid</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
                <SearchBar
                  placeholder="Search by customer, amount, type..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    pager.setPage(1);
                  }}
                />
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <MobileTableCards>
            <table className="min-w-full text-[12px]">
              <thead className="bg-gray-50">
                <tr className="border-b border-gray-100">
                  {[
                    "Bill",
                    "Customer",
                    "Order Type",
                    "Payment",
                    "Amount",
                    "Status",
                    "Date & Time",
                  ].map((h) => (
                    <th
                      key={h}
                      className="px-3 py-1.5 text-left text-[10px] font-bold uppercase tracking-wide text-gray-400"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paginated.length > 0 ? (
                  paginated.map((b: any) => {
                    const custName =
                      typeof b.customer === "string"
                        ? b.customer
                        : b.customer?.name || "Guest";
                    const custPhone =
                      b.customerPhone || b.customer?.phone || "—";
                    const billStatus = b.paymentStatus || b.status || "—";
                    const billNo = b.billNo || b.orderNo || `#${b.id}`;
                    return (
                      <tr
                        key={b.id}
                        onClick={() => setSelectedBill(b)}
                        className="cursor-pointer border-b border-gray-50 transition hover:bg-red-50/40"
                      >
                        <td className="px-3 py-1.5">
                          <p className="font-bold text-gray-900">{billNo}</p>
                          <p className="text-[10px] text-gray-400">
                            ID #{b.id}
                          </p>
                        </td>
                        <td className="px-3 py-1.5">
                          <div className="flex items-center gap-2">
                            <div className="flex h-6 w-6 shrink-0 items-center justify-center bg-gray-100 text-[10px] font-bold text-gray-600">
                              {custName.charAt(0).toUpperCase() || "?"}
                            </div>
                            <div>
                              <p className="font-semibold text-gray-900">
                                {custName}
                              </p>
                              <p className="text-[10px] text-gray-400">
                                {custPhone}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-1.5">
                          <span
                            className={`inline-flex px-2 py-0.5 text-[10px] font-semibold ${ORDER_BADGE[b.orderType] || "bg-gray-100 text-gray-600"}`}
                          >
                            {(b.orderType || "—").replace("_", " ")}
                          </span>
                        </td>
                        <td className="px-3 py-1.5">
                          <span className="inline-flex bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-600">
                            {b.paymentMethod || "—"}
                          </span>
                        </td>
                        <td className="px-3 py-1.5">
                          <p className="font-bold tabular-nums text-gray-900">
                            ₹{Number(b.total || 0).toLocaleString("en-IN")}
                          </p>
                        </td>
                        <td className="px-3 py-1.5">
                          <div className="flex flex-col gap-1">
                            <span
                              className={`inline-flex px-2 py-0.5 text-[10px] font-semibold ${
                                billStatus === "PAID"
                                  ? "bg-emerald-50 text-emerald-600"
                                  : billStatus === "CANCELLED"
                                    ? "bg-red-50 text-[#b10000]"
                                    : "bg-yellow-50 text-yellow-600"
                              }`}
                            >
                              {billStatus}
                            </span>
                            {b.orderStatus && (
                              <span
                                className={`inline-flex px-2 py-0.5 text-[10px] font-semibold ${
                                  b.orderStatus === "COMPLETED"
                                    ? "bg-blue-50 text-blue-600"
                                    : b.orderStatus === "ACTIVE"
                                      ? "bg-orange-50 text-orange-600"
                                      : "bg-gray-100 text-gray-600"
                                }`}
                              >
                                {b.orderStatus}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-1.5">
                          <p className="text-[12px] font-medium text-gray-700">
                            {new Date(b.createdAt).toLocaleDateString("en-IN")}
                          </p>
                          <p className="text-[10px] text-gray-400">
                            {new Date(b.createdAt).toLocaleTimeString("en-IN", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-16 text-center text-[12px] text-gray-400"
                    >
                      {search
                        ? "No bills match your search"
                        : "No bills found for this branch"}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            </MobileTableCards>
          </div>

          <Pagination
            page={pager.page}
            totalPages={pager.totalPages}
            onPageChange={pager.setPage}
            pageSize={pager.pageSize}
            onPageSizeChange={pager.setPageSize}
            range={{ from: pager.from, to: pager.to, total: pager.total, noun: "bills" }}
          />
        </div>
      </div>

      {/* ── BILL DETAIL DRAWER ───────────────────────── */}
      {selectedBill && (
        <div className="fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <div
            className="flex-1 bg-black/40 backdrop-blur-sm"
            onClick={() => setSelectedBill(null)}
          />
          {/* Panel */}
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Bill details"
            className="flex h-full w-full max-w-md flex-col overflow-hidden bg-white shadow-2xl"
          >
            {/* Drawer header */}
            <div className="flex items-center justify-between border-b border-gray-100 bg-white px-3 py-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-[#b10000]">
                  Bill Details
                </p>
                <h2 className="mt-0.5 text-[17px] font-black text-gray-900">
                  {selectedBill.billNo ||
                    selectedBill.orderNo ||
                    `#${selectedBill.id}`}
                </h2>
              </div>
              <button
                onClick={() => setSelectedBill(null)}
                className="flex h-8 w-8 items-center justify-center border border-gray-200 text-gray-400 transition hover:border-red-300 hover:bg-red-50 hover:text-red-500"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              {/* Meta info */}
              <div className="grid grid-cols-2 gap-3 border-b border-gray-100 px-3 py-2">
                {[
                  {
                    label: "Customer",
                    value:
                      typeof selectedBill.customer === "string"
                        ? selectedBill.customer
                        : selectedBill.customer?.name || "Walk-in",
                  },
                  {
                    label: "Phone",
                    value:
                      selectedBill.customerPhone ||
                      selectedBill.customer?.phone ||
                      "—",
                  },
                  {
                    label: "Order Type",
                    value: (selectedBill.orderType || "—").replace("_", " "),
                  },
                  {
                    label: "Payment",
                    value: selectedBill.paymentMethod || "—",
                  },
                  {
                    label: "Status",
                    value:
                      selectedBill.paymentStatus || selectedBill.status || "—",
                  },
                  {
                    label: "Date",
                    value: selectedBill.createdAt
                      ? new Date(selectedBill.createdAt).toLocaleString(
                          "en-IN",
                          {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          },
                        )
                      : "—",
                  },
                ].map((f) => (
                  <div key={f.label}>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-400">
                      {f.label}
                    </p>
                    <p className="mt-0.5 text-[12px] font-semibold text-gray-800">
                      {f.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Items */}
              <div className="px-3 py-2">
                <p className="mb-3 text-[10px] font-bold uppercase tracking-wide text-gray-400">
                  Items Ordered
                </p>
                {(selectedBill.items || []).length === 0 ? (
                  <p className="text-[12px] text-gray-400">No items found</p>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {/* Header row */}
                    {/* Each heading is aligned like the cells beneath it: numbers
                        right, quantity centred. All-left headings over right-
                        aligned prices read as misaligned columns. */}
                    <div className="grid grid-cols-[1fr_48px_80px_80px] gap-2 pb-1.5 border-b border-gray-100">
                      {[
                        { h: "Item", align: "text-left" },
                        { h: "Qty", align: "text-center" },
                        { h: "Price", align: "text-right" },
                        { h: "Total", align: "text-right" },
                      ].map(({ h, align }) => (
                        <p
                          key={h}
                          className={`text-[10px] font-bold uppercase tracking-[0.12em] text-gray-400 ${align}`}
                        >
                          {h}
                        </p>
                      ))}
                    </div>
                    {(selectedBill.items || []).map(
                      (item: any, idx: number) => (
                        <div
                          key={item.id ?? idx}
                          className="grid grid-cols-[1fr_48px_80px_80px] gap-2 px-0 py-1.5 items-center"
                        >
                          <p className="text-[12px] font-semibold text-gray-800 leading-tight">
                            {item.itemName || item.name || "—"}
                          </p>
                          <p className="text-[12px] text-gray-500 text-center">
                            ×{item.quantity}
                          </p>
                          <p className="text-[12px] text-gray-500 text-right tabular-nums whitespace-nowrap">
                            ₹{Number(item.price || 0).toLocaleString("en-IN")}
                          </p>
                          <p className="text-[12px] font-semibold text-gray-800 text-right tabular-nums whitespace-nowrap">
                            ₹{Number(item.total || 0).toLocaleString("en-IN")}
                          </p>
                        </div>
                      ),
                    )}
                  </div>
                )}
              </div>

              {/* Financial summary */}
              <div className="border-t border-gray-100 px-3 py-2">
                <p className="mb-3 text-[10px] font-bold uppercase tracking-wide text-gray-400">
                  Bill Summary
                </p>
                <div className="flex flex-col gap-2">
                  {[
                    { label: "Subtotal", value: selectedBill.subtotal },
                    selectedBill.discount > 0 && {
                      label: "Discount",
                      value: -selectedBill.discount,
                      cls: "text-emerald-600",
                    },
                    selectedBill.gst > 0 && {
                      label: "GST",
                      value: selectedBill.gst,
                    },
                    (selectedBill.cgst > 0 || selectedBill.sgst > 0) && {
                      label: `CGST / SGST`,
                      value:
                        (selectedBill.cgst || 0) + (selectedBill.sgst || 0),
                    },
                    selectedBill.serviceCharge > 0 && {
                      label: "Service Charge",
                      value: selectedBill.serviceCharge,
                    },
                    selectedBill.packingCharge > 0 && {
                      label: "Packing Charge",
                      value: selectedBill.packingCharge,
                    },
                  ]
                    .filter(Boolean)
                    .map((row: any) => (
                      <div
                        key={row.label}
                        className="flex items-center justify-between"
                      >
                        <p className="text-[12px] text-gray-500">{row.label}</p>
                        <p
                          className={`text-[12px] font-semibold ${row.cls || "text-gray-800"}`}
                        >
                          {row.value < 0 ? "−" : ""}₹
                          {Math.abs(Number(row.value || 0)).toLocaleString(
                            "en-IN",
                          )}
                        </p>
                      </div>
                    ))}

                  <div className="mt-1 flex items-center justify-between bg-gray-50 px-3 py-2.5">
                    <p className="text-[13px] font-black text-gray-900">
                      Total
                    </p>
                    <p className="text-[15px] font-black text-[#b10000]">
                      ₹{Number(selectedBill.total || 0).toLocaleString("en-IN")}
                    </p>
                  </div>

                  {selectedBill.notes && (
                    <div className="mt-1 border border-gray-100 bg-yellow-50/60 px-3 py-2">
                      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-yellow-600">
                        Notes
                      </p>
                      <p className="mt-0.5 text-[12px] text-gray-700">
                        {selectedBill.notes}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
