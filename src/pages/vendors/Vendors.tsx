import { useState, useEffect } from "react";
import { Dialog as HeadlessDialog, DialogTitle } from "@headlessui/react";
import { Pagination, usePagination } from "@/design";
import { useLocation, useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "@/store";
import {
  vendorsApi,
  useGetVendorOutstandingQuery,
  useGetVendorPerformanceQuery,
  useSaveVendorMutation,
  useDeleteVendorMutation,
  useRecordVendorPaymentMutation,
  useCreateVendorInvoiceMutation,
  usePayVendorInvoiceMutation,
} from "@/store/api/vendorsApi";
import { useGetVendorsQuery } from "@/store/api/ingredientsApi";
import { errorMessage } from "@/utils/apiRequest";
import {
  TruckIcon,
  PlusIcon,
  PencilSquareIcon,
  TrashIcon,
  BanknotesIcon,
  DocumentTextIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
  CheckIcon,
  ArrowPathIcon,
  ChartBarIcon,
  PaperClipIcon,
} from "@heroicons/react/24/outline";
import { StatusChip } from "@/design";
import ReorderDialog from "./ReorderDialog";
import PayInvoiceDialog from "./PayInvoiceDialog";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, Tally } from "@/components/common/dashboardUi";
import { notify, notifySuccess } from "@/utils/notify";
import { confirmAction } from "@/utils/confirmAction";
import { clampToToday, todayISO } from "@/utils/dates";
import { nonNegative } from "@/utils/numberInput";

const API_URL = import.meta.env.VITE_API_URL;

/** The seven row actions, which differ only by glyph and tone. */
const ACTION_BTN =
  "flex h-6 w-6 items-center justify-center rounded-lg border border-gray-200 bg-white hover:bg-gray-50";

/** Shared modal chrome: square, bordered, 12px padding — not a floating card. */
const MODAL_PANEL =
  "max-h-[85dvh] w-full overflow-y-auto border border-gray-200 bg-white p-3 shadow-xl";
const MODAL_TITLE = "text-[13px] font-bold text-gray-900";
const MODAL_LABEL = "mb-1 block text-[11px] font-bold text-gray-600";
const MODAL_INPUT =
  "h-7 w-full rounded-xl border border-gray-200 bg-gray-50 px-2 text-[12px] outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100";

export default function Vendors() {
  const { user } = useAppSelector((s) => s.auth);
  const dispatch = useAppDispatch();
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const location = useLocation();
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");

  // Modals
  const [vendorModal, setVendorModal] = useState<{
    open: boolean;
    editing: any | null;
  }>({ open: false, editing: null });
  const [paymentModal, setPaymentModal] = useState<{
    open: boolean;
    vendor: any | null;
  }>({ open: false, vendor: null });
  const [invoiceModal, setInvoiceModal] = useState<{
    open: boolean;
    vendor: any | null;
  }>({ open: false, vendor: null });
  const [reorderModal, setReorderModal] = useState<{
    open: boolean;
    vendor: any | null;
  }>({ open: false, vendor: null });
  // `error` is not decoration. Without it a failed request set `data: []` and
  // the modal said "no price history recorded for this vendor's ingredients
  // yet" — a statement about the vendor, made on the strength of a request that
  // never answered. The two have to be told apart.
  const [priceHistoryModal, setPriceHistoryModal] = useState<{
    open: boolean;
    vendor: any | null;
    data: any[];
    loading: boolean;
    error: string | null;
  }>({ open: false, vendor: null, data: [], loading: false, error: null });
  const [detailModal, setDetailModal] = useState<{
    open: boolean;
    vendor: any | null;
    payments: any[];
    invoices: any[];
    ingredients: any[];
  }>({
    open: false,
    vendor: null,
    payments: [],
    invoices: [],
    ingredients: [],
  });

  // Forms
  const [vendorForm, setVendorForm] = useState({
    name: "",
    address: "",
    phone: "",
    email: "",
    vendorType: "",
  });
  const [paymentForm, setPaymentForm] = useState({
    amount: "",
    paymentMethod: "CASH",
    paymentDate: new Date().toISOString().split("T")[0],
    notes: "",
  });
  const [invoiceForm, setInvoiceForm] = useState({
    invoiceNumber: "",
    invoiceDate: new Date().toISOString().split("T")[0],
    dueDate: "",
    totalAmount: "",
    notes: "",
  });
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null);

  /**
   * Three lists, and every write on this screen invalidates the ledger tag
   * that two of them carry. `fetchOutstanding()` used to be called by hand
   * from five places to keep the owed figures current.
   *
   * The vendor list itself comes from ingredientsApi, because the endpoint is
   * under /api/ingredients and Menu Management's ingredient editor reads the
   * same one. Shared definition, shared cache entry.
   */
  const scope = {
    restaurantId: user?.restaurantId as number,
    branchId: selectedBranch?.id as number,
  };
  const skip = { skip: !user?.restaurantId || !selectedBranch?.id };

  const { data: vendors = [], isFetching: loading } = useGetVendorsQuery(
    scope,
    skip,
  );
  /**
   * Balances. `isError` is read, which it was not before, and that mattered
   * more here than anywhere else on the page.
   *
   * A failed request left `outstanding` at its `[]` default, and every figure
   * derived from it then agreed: the header read "Outstanding ₹0", every row
   * read "Clear", and the balances panel did not render. The page did not fail
   * to tell you what you owed — it told you, confidently, that you owed every
   * supplier nothing. On a ledger, a blank is recoverable and a wrong zero is
   * not.
   */
  const {
    data: outstanding = [],
    isError: outstandingFailed,
    refetch: refetchOutstanding,
  } = useGetVendorOutstandingQuery(scope, skip);
  const { data: performance = [] } = useGetVendorPerformanceQuery(scope, skip);

  const [saveVendor] = useSaveVendorMutation();
  const [deleteVendorMutation] = useDeleteVendorMutation();
  const [recordVendorPayment] = useRecordVendorPaymentMutation();
  const [createVendorInvoice] = useCreateVendorInvoiceMutation();
  const [payVendorInvoice, { isLoading: payingInvoice }] =
    usePayVendorInvoiceMutation();
  const [payModal, setPayModal] = useState<{
    open: boolean;
    invoiceId: number | null;
    remaining: number;
  }>({ open: false, invoiceId: null, remaining: 0 });

  // Deep-link from a low-stock alert (Menu Management → Analytics) — open the
  // purchase invoice modal for the vendor tied to the ingredient running low.
  useEffect(() => {
    const restockVendorId = (location.state as any)?.restockVendorId;
    const restockIngredientName = (location.state as any)
      ?.restockIngredientName;
    if (!restockVendorId || !vendors.length) return;
    const vendor = vendors.find((v: any) => v.id === restockVendorId);
    if (!vendor) return;
    setInvoiceModal({ open: true, vendor });
    setInvoiceForm((f) => ({
      ...f,
      notes: restockIngredientName
        ? `Restock: ${restockIngredientName} (low stock)`
        : f.notes,
    }));
    navigate(location.pathname, { replace: true, state: {} });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendors, location.state]);

  const openVendorModal = (v?: any) => {
    setVendorForm(
      v
        ? {
            name: v.name,
            address: v.address || "",
            phone: v.phone || "",
            email: v.email || "",
            vendorType: v.vendorType || "",
          }
        : { name: "", address: "", phone: "", email: "", vendorType: "" },
    );
    setVendorModal({ open: true, editing: v ?? null });
  };

  const handleSaveVendor = async () => {
    if (!vendorForm.name.trim() || !user?.restaurantId || !selectedBranch?.id)
      return;
    try {
      await saveVendor({
        id: vendorModal.editing?.id,
        body: {
          ...vendorForm,
          restaurantId: user.restaurantId,
          branchId: selectedBranch.id,
        },
      }).unwrap();
    } catch (error) {
      // The modal stays open on failure, so the values the person typed are
      // still there to retry with. Closing it and refetching — which is what
      // this did before — showed them the unchanged list and read as success.
      notify(errorMessage(error));
      return;
    }
    setVendorModal({ open: false, editing: null });
  };

  const deleteVendor = async (id: number) => {
    const confirmed = await confirmAction({
      title: "Delete this vendor?",
      message: "Every ingredient link to this vendor will be removed as well.",
      confirmLabel: "Delete",
    });
    if (!confirmed) return;
    try {
      await deleteVendorMutation(id).unwrap();
    } catch (error) {
      notify(errorMessage(error));
    }
  };

  /**
   * Opened from a row, so imperative rather than three hook queries — and
   * forceRefetch, because paying an invoice reopens this modal to show the
   * new balance and must not be handed the figures from before the payment.
   */
  const openDetailModal = async (vendor: any) => {
    try {
      const fresh = { forceRefetch: true };
      const [payments, invoices, ingredients] = await Promise.all([
        dispatch(
          vendorsApi.endpoints.getVendorPayments.initiate(vendor.id, fresh),
        ).unwrap(),
        dispatch(
          vendorsApi.endpoints.getVendorInvoices.initiate(vendor.id, fresh),
        ).unwrap(),
        dispatch(
          vendorsApi.endpoints.getVendorIngredients.initiate(vendor.id, fresh),
        ).unwrap(),
      ]);
      setDetailModal({ open: true, vendor, payments, invoices, ingredients });
    } catch (error) {
      // Three parallel requests, and any one of them rejecting used to leave
      // this `catch` empty: the modal never opened and the row simply did not
      // respond to being clicked, which reads as a dead button rather than as
      // a failure worth retrying.
      notify(errorMessage(error));
    }
  };

  const recordPayment = async () => {
    if (
      !paymentForm.amount ||
      !paymentModal.vendor ||
      !user?.restaurantId ||
      !selectedBranch?.id
    )
      return;
    try {
      // This is money. A payment that silently fails to record is
      // indistinguishable from one that succeeded until someone reconciles the
      // ledger against the vendor's own statement — so this is the write on
      // this screen that least tolerates being fire-and-forget. `.unwrap()`
      // is what makes a rejection reach the catch below.
      await recordVendorPayment({
        vendorId: paymentModal.vendor.id,
        restaurantId: user.restaurantId,
        branchId: selectedBranch.id,
        ...paymentForm,
        amount: Number(paymentForm.amount),
        createdById: user.id,
      }).unwrap();
    } catch (error) {
      notify(errorMessage(error));
      return;
    }
    setPaymentModal({ open: false, vendor: null });
    setPaymentForm({
      amount: "",
      paymentMethod: "CASH",
      paymentDate: new Date().toISOString().split("T")[0],
      notes: "",
    });
  };

  const createInvoice = async () => {
    if (
      !invoiceForm.totalAmount ||
      !invoiceModal.vendor ||
      !user?.restaurantId ||
      !selectedBranch?.id
    )
      return;
    // If an e-bill file was attached, send the same fields as multipart
    // form-data with a "document" file field — the invoice endpoint
    // picks it up and sets documentUrl on the created invoice. With no
    // file attached, keep sending exactly the JSON body this page has
    // always sent (no behavior change for the no-file case).
    try {
      if (invoiceFile) {
        const fd = new FormData();
        fd.append("vendorId", String(invoiceModal.vendor.id));
        fd.append("restaurantId", String(user.restaurantId));
        fd.append("branchId", String(selectedBranch.id));
        fd.append("invoiceNumber", invoiceForm.invoiceNumber);
        fd.append("invoiceDate", invoiceForm.invoiceDate);
        fd.append("dueDate", invoiceForm.dueDate);
        fd.append("totalAmount", String(Number(invoiceForm.totalAmount)));
        fd.append("notes", invoiceForm.notes);
        fd.append("createdById", String(user.id));
        fd.append("document", invoiceFile);
        await createVendorInvoice(fd).unwrap();
      } else {
        await createVendorInvoice({
          vendorId: invoiceModal.vendor.id,
          restaurantId: user.restaurantId,
          branchId: selectedBranch.id,
          ...invoiceForm,
          totalAmount: Number(invoiceForm.totalAmount),
          createdById: user.id,
        }).unwrap();
      }
    } catch (error) {
      // Modal stays open so the invoice details and the attached file are not
      // lost to a retry.
      notify(errorMessage(error));
      return;
    }
    setInvoiceModal({ open: false, vendor: null });
    setInvoiceForm({
      invoiceNumber: "",
      invoiceDate: new Date().toISOString().split("T")[0],
      dueDate: "",
      totalAmount: "",
      notes: "",
    });
    setInvoiceFile(null);
  };

  // Mirrors ComplianceChecker.tsx's resolveDocumentUrl convention: a
  // server-relative documentUrl is joined directly onto API_URL (with the
  // trailing slash stripped), an already-absolute URL is used as-is.
  const resolveDocumentUrl = (documentUrl?: string | null) => {
    if (!documentUrl) return null;
    if (/^https?:\/\//i.test(documentUrl)) return documentUrl;
    return `${API_URL.replace(/\/$/, "")}${documentUrl}`;
  };

  const openPriceHistory = async (vendor: any) => {
    setPriceHistoryModal({
      open: true,
      vendor,
      data: [],
      loading: true,
      error: null,
    });
    try {
      const data = await dispatch(
        vendorsApi.endpoints.getVendorPricingHistory.initiate(vendor.id),
      ).unwrap();
      setPriceHistoryModal({
        open: true,
        vendor,
        data,
        loading: false,
        error: null,
      });
    } catch (error) {
      // A failure is reported as a failure, with a retry, rather than as an
      // empty list — "we could not load this" and "there is nothing here" are
      // different answers and only one of them is worth acting on.
      setPriceHistoryModal({
        open: true,
        vendor,
        data: [],
        loading: false,
        error: errorMessage(error),
      });
    }
  };

  const closePriceHistory = () =>
    setPriceHistoryModal({
      open: false,
      vendor: null,
      data: [],
      loading: false,
      error: null,
    });

  // Validation of the amount lives in PayInvoiceDialog, which will not submit
  // a figure that is empty, zero, negative or larger than what is owed. This
  // handler therefore only has to record it.
  const payInvoice = async (amount: number) => {
    const invoiceId = payModal.invoiceId;
    if (invoiceId === null) return;
    try {
      await payVendorInvoice({ invoiceId, amount }).unwrap();
    } catch (error) {
      notify(errorMessage(error));
      return;
    }
    setPayModal({ open: false, invoiceId: null, remaining: 0 });
    notifySuccess(`Payment of ₹${amount.toLocaleString("en-IN")} recorded`);
    // The modal holds its rows in local state, so it is reopened to pick up
    // the new balance; the owed totals behind it follow the ledger tag.
    if (detailModal.vendor) openDetailModal(detailModal.vendor);
  };

  const totalOutstanding = outstanding.reduce(
    (s, v) => s + (v.outstanding ?? 0),
    0,
  );
  // The same predicate ran twice inline — once to decide whether the balances
  // block appears and once to fill it. One list, so the two can never disagree.
  const owing = outstanding.filter((v) => v.outstanding > 0);
  const vendorTypes = Array.from(
    new Set(vendors.map((v) => v.vendorType).filter(Boolean)),
  ) as string[];

  /**
   * A vendor with no name is rare but real — a half-finished import, a row left
   * behind by a failed save. `v.name.toLowerCase()` in the filter below threw on
   * one and took the whole ledger down with it: no list, no balances, no way in.
   * Every read of a vendor name goes through here.
   */
  const vendorName = (v: any): string => v?.name ?? "";

  const filtered = vendors.filter(
    (v) =>
      (vendorName(v).toLowerCase().includes(search.toLowerCase()) ||
        (v.phone || "").includes(search)) &&
      (!typeFilter || v.vendorType === typeFilter),
  );

  const vendorPager = usePagination(filtered, 10);
  return (
    <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
      <div className="mx-auto flex w-full flex-col gap-2">
        {/* HEADER */}
        <div className="border border-gray-200 bg-white px-3 py-2.5">
          <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#b10000]">
                <TruckIcon className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-[17px] font-bold leading-tight tracking-tight text-gray-900">
                  Vendor Management
                </h1>
                <p className="text-[11px] leading-tight text-gray-500">
                  Manage suppliers, payments, and purchase invoices
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {/* Counts and money, not tinted chips — and not at 8px, which is
                  below the size a figure anyone is meant to read can be. The
                  Outstanding total lives here and nowhere else; the balances
                  panel below lists who it is owed to, not the sum again. */}
              <div className="flex items-center divide-x divide-gray-200 border border-gray-200">
                <div className="px-2.5 py-1">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
                    Vendors
                  </p>
                  <p className="text-[13px] font-bold leading-tight tabular-nums text-gray-900">
                    {vendors.length}
                  </p>
                </div>
                <div className="px-2.5 py-1">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
                    Outstanding
                  </p>
                  {outstandingFailed ? (
                    <p
                      className="text-[13px] font-bold leading-tight text-gray-400"
                      title="Balances could not be loaded"
                    >
                      —
                    </p>
                  ) : (
                    <p
                      className={`text-[13px] font-bold leading-tight tabular-nums ${
                        totalOutstanding > 0 ? "text-amber-700" : "text-gray-900"
                      }`}
                    >
                      ₹{totalOutstanding.toLocaleString("en-IN")}
                    </p>
                  )}
                </div>
              </div>
              <button
                onClick={() => openVendorModal()}
                className="flex items-center gap-1.5 rounded-xl bg-[#b10000] px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#950000]"
              >
                <PlusIcon className="h-3.5 w-3.5" /> Add Vendor
              </button>
            </div>
          </div>
        </div>

        {/* OUTSTANDING BALANCES — one panel of divided rows. This was an
            amber-washed block of one bordered card per vendor, wrapping: the
            more money a branch owed, the more of the screen it took, and the
            tint said "warning" about a figure that is simply the ledger. */}
        {/* Said plainly, not left to be inferred from a row of dashes. Without
            it the page still looked complete — a vendor list with no balances
            reads exactly like a vendor list with nothing owed. */}
        {outstandingFailed && (
          <div className="flex flex-wrap items-center justify-between gap-2 border border-danger-200 bg-danger-50 px-3 py-1.5">
            <p className="text-[11px] font-semibold text-danger-700">
              Outstanding balances could not be loaded — the amounts below are not
              shown rather than shown as zero.
            </p>
            <button
              type="button"
              onClick={() => refetchOutstanding()}
              className="shrink-0 border border-danger-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-danger-700 transition hover:bg-danger-50"
            >
              Try again
            </button>
          </div>
        )}

        {owing.length > 0 && (
          <Panel
            title="Outstanding Balances"
            icon={BanknotesIcon}
            iconClass="text-amber-600"
            trailing={<Tally>{owing.length} owing</Tally>}
            bodyClass="divide-y divide-gray-100"
          >
            {owing.map((v) => (
              <div key={v.id} className="flex items-center gap-2 px-3 py-1.5">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                />
                <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-gray-900">
                  {vendorName(v) || "—"}
                </span>
                <span className="shrink-0 text-[12px] font-bold tabular-nums text-red-600">
                  ₹{Number(v.outstanding).toLocaleString("en-IN")}
                </span>
                <button
                  onClick={() => setPaymentModal({ open: true, vendor: v })}
                  className="shrink-0 border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100"
                >
                  Pay
                </button>
              </div>
            ))}
          </Panel>
        )}

        {/* VENDOR LIST */}
        <Panel
          title="Vendors"
          icon={TruckIcon}
          trailing={
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-[11px] tabular-nums text-gray-500">
                {filtered.length} suppliers
              </span>
              <div className="relative">
                <MagnifyingGlassIcon className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                <input
                  placeholder="Search vendors..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-7 w-56 rounded-xl border border-gray-200 bg-white pl-7 pr-2 text-[12px] outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
                />
              </div>
            </div>
          }
        >
          {vendorTypes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 border-b border-gray-100 px-3 py-1.5">
              <span className="mr-1 text-[10px] font-bold uppercase tracking-wide text-gray-400">
                Type:
              </span>
              <button
                onClick={() => setTypeFilter("")}
                className={`px-2.5 py-1 text-[10px] font-bold transition ${
                  !typeFilter
                    ? "bg-[#b10000] text-white"
                    : "border border-gray-200 bg-white text-gray-500 hover:bg-gray-100"
                }`}
              >
                All
              </button>
              {vendorTypes.map((t) => (
                <button
                  key={t}
                  onClick={() => setTypeFilter(t)}
                  className={`px-2.5 py-1 text-[10px] font-bold transition ${
                    typeFilter === t
                      ? "bg-[#b10000] text-white"
                      : "border border-gray-200 bg-white text-gray-500 hover:bg-gray-100"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
          {loading ? (
            <div className="flex h-40 items-center justify-center">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-red-500" />
            </div>
          ) : (
            <><div className="overflow-x-auto">
              <MobileTableCards>
              <table className="min-w-full text-[12px]">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    {/* A money column is read by scanning its last digits, so
                        Outstanding is right-aligned in the header as well as in
                        the cell — an alignment that disagrees between the two
                        is worse than no alignment at all. */}
                    {[
                      { label: "Vendor", right: false },
                      { label: "Phone", right: false },
                      { label: "Address", right: false },
                      { label: "Email", right: false },
                      { label: "Outstanding", right: true },
                      { label: "Actions", right: false },
                    ].map((h) => (
                      <th
                        key={h.label}
                        className={`px-3 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-gray-400 ${
                          h.right ? "text-right" : "text-left"
                        }`}
                      >
                        {h.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.length > 0 ? (
                    vendorPager.pageRows.map((v) => {
                      const outs = outstanding.find((o) => o.id === v.id);
                      return (
                        <tr
                          key={v.id}
                          className="border-b border-gray-50 hover:bg-gray-50/60 transition"
                        >
                          <td className="px-3 py-1.5">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-gray-900">
                                {vendorName(v) || "—"}
                              </span>
                              {v.vendorType && (
                                <StatusChip status="neutral">
                                  {v.vendorType}
                                </StatusChip>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-1.5 tabular-nums text-gray-600">
                            {v.phone || "—"}
                          </td>
                          <td className="px-3 py-1.5 text-gray-500 max-w-[200px] truncate">
                            {v.address || "—"}
                          </td>
                          <td className="px-3 py-1.5 text-gray-500">
                            {v.email || "—"}
                          </td>
                          {/* "Clear" is a claim about money, so it is only made
                              when the balances actually loaded. With the query
                              failed every row said Clear, which is a statement
                              nobody could act on and everybody would believe. */}
                          <td className="px-3 py-1.5 text-right">
                            {outstandingFailed ? (
                              <span
                                className="text-gray-400"
                                title="Balance could not be loaded"
                              >
                                —
                              </span>
                            ) : outs?.outstanding > 0 ? (
                              <span className="font-bold tabular-nums text-red-600">
                                ₹
                                {Number(outs.outstanding).toLocaleString(
                                  "en-IN",
                                )}
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold text-emerald-600">
                                Clear
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-1.5">
                            {/* Seven tinted fills in one cell, repeated down
                                the page, was the loudest thing on the screen.
                                The tone now rides on the glyph, so the row
                                still tells the actions apart without every
                                vendor carrying a strip of coloured blocks. */}
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => openDetailModal(v)}
                                title="View details"
                                className={ACTION_BTN}
                              >
                                <DocumentTextIcon className="h-3.5 w-3.5 text-blue-600" />
                              </button>
                              <button
                                onClick={() =>
                                  setInvoiceModal({ open: true, vendor: v })
                                }
                                title="Add invoice"
                                className={ACTION_BTN}
                              >
                                <PlusIcon className="h-3.5 w-3.5 text-violet-600" />
                              </button>
                              <button
                                onClick={() =>
                                  setPaymentModal({ open: true, vendor: v })
                                }
                                title="Record payment"
                                className={ACTION_BTN}
                              >
                                <BanknotesIcon className="h-3.5 w-3.5 text-emerald-600" />
                              </button>
                              <button
                                onClick={() =>
                                  setReorderModal({ open: true, vendor: v })
                                }
                                title="Reorder via WhatsApp/Email"
                                className={ACTION_BTN}
                              >
                                <ArrowPathIcon className="h-3.5 w-3.5 text-teal-600" />
                              </button>
                              <button
                                onClick={() => openPriceHistory(v)}
                                title="Price history"
                                className={ACTION_BTN}
                              >
                                <ChartBarIcon className="h-3.5 w-3.5 text-orange-600" />
                              </button>
                              <button
                                onClick={() => openVendorModal(v)}
                                title="Edit"
                                className={ACTION_BTN}
                              >
                                <PencilSquareIcon className="h-3.5 w-3.5 text-gray-600" />
                              </button>
                              <button
                                onClick={() => deleteVendor(v.id)}
                                title="Delete"
                                className={ACTION_BTN}
                              >
                                <TrashIcon className="h-3.5 w-3.5 text-red-600" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-8 text-center text-[12px] text-gray-400"
                      >
                        {search
                          ? "No vendors match your search"
                          : "No vendors yet — click Add Vendor to get started"}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              </MobileTableCards>
            </div>
            <Pagination
              page={vendorPager.page}
              totalPages={vendorPager.totalPages}
              onPageChange={vendorPager.setPage}
              pageSize={vendorPager.pageSize}
              onPageSizeChange={vendorPager.setPageSize}
              range={{ from: vendorPager.from, to: vendorPager.to, total: vendorPager.total, noun: "vendors" }}
            />
            </>
          )}
        </Panel>

        {/* VENDOR PERFORMANCE */}
        {performance.length > 0 && (
          <Panel title="Vendor Performance" icon={ChartBarIcon}>
            <p className="border-b border-gray-100 px-3 py-1.5 text-[11px] text-gray-500">
              Purchase volume, overdue balances and ingredient price trend per
              vendor
            </p>
            <div className="overflow-x-auto">
              <MobileTableCards>
              <table className="min-w-full text-[12px]">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    {[
                      { label: "Vendor", right: false },
                      { label: "Total Purchases", right: true },
                      { label: "Invoices", right: true },
                      { label: "Overdue", right: true },
                      { label: "Price Trend", right: false },
                      { label: "Last Invoice", right: false },
                    ].map((h) => (
                      <th
                        key={h.label}
                        className={`px-3 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-gray-400 ${
                          h.right ? "text-right" : "text-left"
                        }`}
                      >
                        {h.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...performance]
                    .sort((a, b) => b.totalPurchaseValue - a.totalPurchaseValue)
                    .map((p) => (
                      <tr
                        key={p.id}
                        className="border-b border-gray-50 hover:bg-gray-50/60 transition"
                      >
                        <td className="px-3 py-1.5 font-semibold text-gray-900">
                          {p.name}
                        </td>
                        <td className="px-3 py-1.5 text-right tabular-nums text-gray-700">
                          ₹
                          {Number(p.totalPurchaseValue).toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                          {p.invoiceCount}
                        </td>
                        <td className="px-3 py-1.5 text-right">
                          {p.overdueAmount > 0 ? (
                            <span className="font-bold tabular-nums text-red-600">
                              ₹{Number(p.overdueAmount).toLocaleString("en-IN")}{" "}
                              ({p.overdueInvoiceCount})
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold text-emerald-600">
                              None
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-1.5">
                          {p.priceTrend === "RISING" ? (
                            <span className="font-semibold tabular-nums text-orange-700">
                              ↑ Rising {p.avgPriceChangePct}%
                            </span>
                          ) : p.priceTrend === "FALLING" ? (
                            <span className="font-semibold tabular-nums text-emerald-700">
                              ↓ Falling {p.avgPriceChangePct}%
                            </span>
                          ) : p.priceTrend === "STABLE" ? (
                            <span className="font-semibold text-gray-600">
                              Stable
                            </span>
                          ) : (
                            <span className="text-gray-400">No data</span>
                          )}
                        </td>
                        <td className="px-3 py-1.5 tabular-nums text-gray-500">
                          {p.lastInvoiceDate
                            ? new Date(p.lastInvoiceDate).toLocaleDateString(
                                "en-IN",
                                {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                },
                              )
                            : "—"}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
              </MobileTableCards>
            </div>
          </Panel>
        )}
      </div>

      {/*
        THE MODALS

        All five were a bare pair of divs: no role, no aria-modal, nothing
        naming them, no Escape, and focus free to tab out into the list behind
        the overlay. Headless UI's Dialog supplies all of that (role,
        aria-modal, the aria-labelledby wired to <DialogTitle>, Escape, focus
        trap, scroll lock) — the same treatment OperationsTab applies to its
        SOP modal, and for the same reason.

        No <DialogPanel>, in any of them. That is load-bearing, not an
        oversight: Headless UI closes on a click outside the panel when one is
        present, and with none it treats the whole dialog — backdrop included —
        as inside. Three of these modals keep what was typed when a save fails,
        deliberately (see handleSaveVendor and createInvoice), and a slip of
        the mouse on the backdrop threw exactly that work away — including, in
        the payment modal, an amount someone had just keyed in off a vendor
        statement. Dismissing is now something you have to mean: Cancel, the
        close button, or Escape.
      */}

      {/* Vendor Add/Edit Modal */}
      <HeadlessDialog
        open={vendorModal.open}
        onClose={() => setVendorModal({ open: false, editing: null })}
        className="relative z-50"
      >
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className={`max-w-sm ${MODAL_PANEL}`}>
            <div className="flex items-center justify-between mb-2">
              <DialogTitle className={MODAL_TITLE}>
                {vendorModal.editing ? "Edit Vendor" : "Add Vendor"}
              </DialogTitle>
              <button
                type="button"
                onClick={() => setVendorModal({ open: false, editing: null })}
                aria-label="Close"
                className="text-gray-400 hover:text-gray-600"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2">
              {[
                {
                  label: "Vendor Name *",
                  key: "name",
                  placeholder: "e.g. Fresh Farms",
                },
                { label: "Phone", key: "phone", placeholder: "Contact number" },
                { label: "Email", key: "email", placeholder: "Email address" },
                {
                  label: "Address",
                  key: "address",
                  placeholder: "Full address",
                },
                {
                  label: "Vendor Type",
                  key: "vendorType",
                  placeholder: "e.g. Dairy, Produce, Meat, Beverages",
                },
              ].map(({ label, key, placeholder }) => (
                <div key={key}>
                  <label className={MODAL_LABEL}>{label}</label>
                  <input
                    value={(vendorForm as any)[key]}
                    onChange={(e) =>
                      setVendorForm((f) => ({ ...f, [key]: e.target.value }))
                    }
                    placeholder={placeholder}
                    className={MODAL_INPUT}
                  />
                </div>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => setVendorModal({ open: false, editing: null })}
                className="flex-1 rounded-xl border border-gray-200 py-1.5 text-[12px] font-semibold text-gray-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveVendor}
                disabled={!vendorForm.name.trim()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#b10000] py-1.5 text-[12px] font-bold text-white disabled:opacity-40"
              >
                <CheckIcon className="h-3.5 w-3.5" /> Save
              </button>
            </div>
          </div>
        </div>
      </HeadlessDialog>

      {/* Record Payment Modal */}
      <HeadlessDialog
        open={paymentModal.open}
        onClose={() => setPaymentModal({ open: false, vendor: null })}
        className="relative z-50"
      >
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className={`max-w-sm ${MODAL_PANEL}`}>
            <div className="flex items-center justify-between mb-2">
              <DialogTitle className={MODAL_TITLE}>Record Payment</DialogTitle>
              <button
                type="button"
                onClick={() => setPaymentModal({ open: false, vendor: null })}
                aria-label="Close"
                className="text-gray-400 hover:text-gray-600"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-2 text-[12px] text-gray-500">
              Paying to:{" "}
              <span className="font-bold text-gray-800">
                {paymentModal.vendor?.name}
              </span>
            </p>
            <div className="space-y-2">
              <div>
                <label className={MODAL_LABEL}>
                  Amount (₹) <span className="text-danger-600">*</span>
                </label>
                <input
                  type="number" {...nonNegative}
                  value={paymentForm.amount}
                  onChange={(e) =>
                    setPaymentForm((f) => ({ ...f, amount: e.target.value }))
                  }
                  placeholder="0.00"
                  className={`${MODAL_INPUT} tabular-nums`}
                />
              </div>
              <div>
                <label className={MODAL_LABEL}>Payment Method</label>
                <select
                  value={paymentForm.paymentMethod}
                  onChange={(e) =>
                    setPaymentForm((f) => ({
                      ...f,
                      paymentMethod: e.target.value,
                    }))
                  }
                  className={MODAL_INPUT}
                >
                  {["CASH", "BANK_TRANSFER", "CHEQUE", "UPI", "OTHER"].map(
                    (m) => (
                      <option key={m}>{m}</option>
                    ),
                  )}
                </select>
              </div>
              <div>
                <label className={MODAL_LABEL}>Payment Date</label>
                <input
                  type="date"
                  value={paymentForm.paymentDate}
                  max={todayISO()}
                  onChange={(e) =>
                    setPaymentForm((f) => ({
                      ...f,
                      paymentDate: clampToToday(e.target.value),
                    }))
                  }
                  className={`${MODAL_INPUT} tabular-nums`}
                />
              </div>
              <div>
                <label className={MODAL_LABEL}>Notes</label>
                <input
                  value={paymentForm.notes}
                  onChange={(e) =>
                    setPaymentForm((f) => ({ ...f, notes: e.target.value }))
                  }
                  placeholder="Optional notes"
                  className={MODAL_INPUT}
                />
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => setPaymentModal({ open: false, vendor: null })}
                className="flex-1 rounded-xl border border-gray-200 py-1.5 text-[12px] font-semibold text-gray-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={recordPayment}
                disabled={!paymentForm.amount}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-1.5 text-[12px] font-bold text-white disabled:opacity-40"
              >
                <BanknotesIcon className="h-3.5 w-3.5" /> Record
              </button>
            </div>
          </div>
        </div>
      </HeadlessDialog>

      {/* Create Invoice Modal */}
      <HeadlessDialog
        open={invoiceModal.open}
        onClose={() => {
          setInvoiceModal({ open: false, vendor: null });
          setInvoiceFile(null);
        }}
        className="relative z-50"
      >
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className={`max-w-sm ${MODAL_PANEL}`}>
            <div className="flex items-center justify-between mb-2">
              <DialogTitle className={MODAL_TITLE}>
                Add Purchase Invoice
              </DialogTitle>
              <button
                type="button"
                onClick={() => {
                  setInvoiceModal({ open: false, vendor: null });
                  setInvoiceFile(null);
                }}
                aria-label="Close"
                className="text-gray-400 hover:text-gray-600"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-2 text-[12px] text-gray-500">
              Vendor:{" "}
              <span className="font-bold text-gray-800">
                {invoiceModal.vendor?.name}
              </span>
            </p>
            <div className="space-y-2">
              {[
                {
                  label: "Invoice Number",
                  key: "invoiceNumber",
                  placeholder: "INV-001",
                  type: "text",
                },
                {
                  label: "Invoice Date",
                  key: "invoiceDate",
                  placeholder: "",
                  type: "date",
                },
                {
                  label: "Due Date",
                  key: "dueDate",
                  placeholder: "",
                  type: "date",
                },
                {
                  label: "Total Amount (₹) *",
                  key: "totalAmount",
                  placeholder: "0.00",
                  type: "number",
                },
                {
                  label: "Notes",
                  key: "notes",
                  placeholder: "Items purchased...",
                  type: "text",
                },
              ].map(({ label, key, placeholder, type }) => (
                <div key={key}>
                  <label className={MODAL_LABEL}>{label}</label>
                  <input
                    type={type}
                    value={(invoiceForm as any)[key]}
                    onChange={(e) =>
                      setInvoiceForm((f) => ({ ...f, [key]: e.target.value }))
                    }
                    placeholder={placeholder}
                    className={`${MODAL_INPUT} ${
                      type === "text" ? "" : "tabular-nums"
                    }`}
                  />
                </div>
              ))}
              <div>
                <label className={MODAL_LABEL}>
                  Attach e-bill (image or PDF)
                </label>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) =>
                    setInvoiceFile(e.target.files?.[0] || null)
                  }
                  className="h-7 w-full rounded-xl border border-gray-200 bg-gray-50 px-2 text-[11px] outline-none file:mr-2 file:rounded-lg file:border-0 file:bg-violet-100 file:px-2 file:py-0.5 file:text-[10px] file:font-bold file:text-violet-700"
                />
                {invoiceFile && (
                  <p className="mt-1 text-[10px] text-gray-500">
                    Selected: {invoiceFile.name}
                  </p>
                )}
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setInvoiceModal({ open: false, vendor: null });
                  setInvoiceFile(null);
                }}
                className="flex-1 rounded-xl border border-gray-200 py-1.5 text-[12px] font-semibold text-gray-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={createInvoice}
                disabled={!invoiceForm.totalAmount}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-violet-500 py-1.5 text-[12px] font-bold text-white disabled:opacity-40"
              >
                <DocumentTextIcon className="h-3.5 w-3.5" /> Save
              </button>
            </div>
          </div>
        </div>
      </HeadlessDialog>

      {/* Vendor Detail Modal */}
      <HeadlessDialog
        open={detailModal.open}
        onClose={() => {
          // PayInvoiceDialog renders inside this one (see below) and is not
          // itself a Headless dialog, so an Escape pressed while it is open
          // would otherwise close *this* modal out from under a half-entered
          // payment amount. Nothing dismisses the ledger while money is being
          // keyed into it.
          if (payModal.open) return;
          setDetailModal({
            open: false,
            vendor: null,
            payments: [],
            invoices: [],
            ingredients: [],
          });
        }}
        className="relative z-50"
      >
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className={`max-w-2xl ${MODAL_PANEL}`}>
            <div className="flex items-center justify-between mb-2">
              <DialogTitle className={MODAL_TITLE}>
                {detailModal.vendor?.name}
              </DialogTitle>
              <button
                type="button"
                onClick={() =>
                  setDetailModal({
                    open: false,
                    vendor: null,
                    payments: [],
                    invoices: [],
                    ingredients: [],
                  })
                }
                aria-label="Close"
                className="text-gray-400 hover:text-gray-600"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {/* Payments */}
              <Panel
                title="Payments"
                bodyClass="divide-y divide-gray-100"
                trailing={<Tally>{detailModal.payments.length}</Tally>}
              >
                {detailModal.payments.length === 0 ? (
                  <EmptyState title="No payments recorded" />
                ) : (
                  detailModal.payments.map((p) => (
                    <div key={p.id} className="px-3 py-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[11px] font-bold tabular-nums text-emerald-600">
                          ₹{Number(p.amount).toLocaleString("en-IN")}
                        </span>
                        <span className="text-[10px] tabular-nums text-gray-400">
                          {new Date(p.paymentDate).toLocaleDateString("en-IN")}
                        </span>
                      </div>
                      <p className="text-[10px] text-gray-500">
                        {p.paymentMethod} {p.notes ? `· ${p.notes}` : ""}
                      </p>
                    </div>
                  ))
                )}
              </Panel>
              {/* Invoices */}
              <Panel
                title="Invoices"
                bodyClass="divide-y divide-gray-100"
                trailing={<Tally>{detailModal.invoices.length}</Tally>}
              >
                {detailModal.invoices.length === 0 ? (
                  <EmptyState title="No invoices recorded" />
                ) : (
                  detailModal.invoices.map((i) => (
                    <div key={i.id} className="px-3 py-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-gray-800">
                          {i.invoiceNumber || `INV-${i.id}`}
                        </span>
                        {/* The status is the signal here, so it keeps its
                            colour — as a word, not as a filled block. */}
                        <span
                          className={`text-[10px] font-bold ${i.status === "PAID" ? "text-emerald-700" : i.status === "PARTIAL" ? "text-amber-700" : "text-red-700"}`}
                        >
                          {i.status}
                        </span>
                      </div>
                      <div className="flex justify-between mt-0.5">
                        <span className="text-[10px] tabular-nums text-gray-500">
                          ₹{Number(i.totalAmount).toLocaleString("en-IN")} ·
                          Paid ₹{Number(i.paidAmount).toLocaleString("en-IN")}
                        </span>
                        {i.status !== "PAID" && (
                          <button
                            type="button"
                            onClick={() =>
                              setPayModal({
                                open: true,
                                invoiceId: i.id,
                                remaining: i.totalAmount - i.paidAmount,
                              })
                            }
                            className="text-[10px] font-bold text-emerald-600 underline"
                          >
                            Pay
                          </button>
                        )}
                      </div>
                      {i.documentUrl && (
                        <a
                          href={resolveDocumentUrl(i.documentUrl) ?? undefined}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold text-violet-600 underline"
                        >
                          <PaperClipIcon className="h-3 w-3" /> View e-bill
                        </a>
                      )}
                    </div>
                  ))
                )}
              </Panel>
            </div>

            {/* Ingredients Supplied */}
            <Panel title="Ingredients Supplied" className="mt-2">
              {detailModal.ingredients.length === 0 ? (
                <EmptyState title="No ingredients linked to this vendor yet — assign this vendor to ingredients from Menu Management → Ingredients" />
              ) : (
                <div className="overflow-x-auto">
                  <MobileTableCards>
                  <table className="min-w-full text-[11px]">
                    <thead className="bg-gray-50">
                      <tr>
                        {[
                          { label: "Ingredient", right: false },
                          { label: "Category", right: false },
                          { label: "Unit", right: false },
                          { label: "Purchase Price", right: true },
                          { label: "Price/Unit", right: true },
                        ].map((h) => (
                          <th
                            key={h.label}
                            className={`px-3 py-2 text-[10px] font-bold uppercase tracking-wide text-gray-400 ${
                              h.right ? "text-right" : "text-left"
                            }`}
                          >
                            {h.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {detailModal.ingredients.map((ing: any, idx: number) => (
                        // Composite key: the same ingredient id can appear more
                        // than once in a vendor's supply list (one row per
                        // branch/purchase), so id alone collided.
                        <tr key={`${ing.id}-${idx}`} className="border-t border-gray-100">
                          <td className="px-3 py-1.5 font-semibold text-gray-900">
                            {ing.name}
                          </td>
                          <td className="px-3 py-1.5 text-gray-500">
                            {ing.category}
                          </td>
                          <td className="px-3 py-1.5 text-gray-500">
                            {ing.unit || "—"}
                          </td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-gray-700">
                            {ing.purchasePrice != null
                              ? `₹${ing.purchasePrice}`
                              : "—"}
                          </td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-gray-700">
                            {ing.pricePerUnit != null
                              ? `₹${ing.pricePerUnit}`
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </MobileTableCards>
                </div>
              )}
            </Panel>

            {/*
              PayInvoiceDialog lives inside the detail dialog, not beside it.

              Headless UI marks everything outside an open dialog inert and
              traps focus within it, so a plain overlay rendered as a sibling
              would have been unclickable and unfocusable — on the one control
              on this screen that records money against an invoice. It can only
              be opened from the invoice list above in any case.
            */}
            <PayInvoiceDialog
              open={payModal.open}
              remaining={payModal.remaining}
              submitting={payingInvoice}
              onClose={() =>
                setPayModal({ open: false, invoiceId: null, remaining: 0 })
              }
              onSubmit={payInvoice}
            />
          </div>
        </div>
      </HeadlessDialog>

      {/* Reorder Modal */}
      <ReorderDialog
        open={reorderModal.open}
        vendor={reorderModal.vendor}
        branchId={selectedBranch?.id}
        onClose={() => setReorderModal({ open: false, vendor: null })}
      />

      {/* Price History Modal */}
      <HeadlessDialog
        open={priceHistoryModal.open}
        onClose={closePriceHistory}
        className="relative z-50"
      >
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className={`max-w-2xl ${MODAL_PANEL}`}>
            <div className="flex items-center justify-between mb-2">
              <DialogTitle className={MODAL_TITLE}>
                Price History — {priceHistoryModal.vendor?.name}
              </DialogTitle>
              <button
                type="button"
                onClick={closePriceHistory}
                aria-label="Close"
                className="text-gray-400 hover:text-gray-600"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            </div>
            {priceHistoryModal.loading ? (
              <div className="flex h-24 items-center justify-center">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-red-500" />
              </div>
            ) : priceHistoryModal.error ? (
              /* Not "no price history": the request failed, which says nothing
                 about this vendor's prices. Offering the retry here is the
                 point — the old empty list gave nothing to retry. */
              <div className="border border-red-200 bg-red-50 px-3 py-2">
                <p className="text-[11px] font-semibold text-red-700">
                  Could not load price history. {priceHistoryModal.error}
                </p>
                <button
                  type="button"
                  onClick={() => openPriceHistory(priceHistoryModal.vendor)}
                  className="mt-1 border border-red-200 bg-white px-2 py-0.5 text-[10px] font-bold text-red-700 hover:bg-red-100"
                >
                  Try again
                </button>
              </div>
            ) : priceHistoryModal.data.length === 0 ? (
              <p className="text-[11px] text-gray-400">
                No price history recorded for this vendor's ingredients yet.
              </p>
            ) : (
              <div className="overflow-x-auto border border-gray-200">
                <MobileTableCards>
                <table className="min-w-full text-[12px]">
                  <thead className="bg-gray-50">
                    <tr>
                      {[
                        { label: "Ingredient", right: false },
                        { label: "Current Price", right: true },
                        { label: "Previous Price", right: true },
                        { label: "Change", right: true },
                      ].map((h) => (
                        <th
                          key={h.label}
                          className={`px-3 py-2 text-[10px] font-bold uppercase tracking-wide text-gray-400 ${
                            h.right ? "text-right" : "text-left"
                          }`}
                        >
                          {h.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {priceHistoryModal.data.map((row: any) => (
                      <tr
                        key={row.ingredientId}
                        className="border-t border-gray-100"
                      >
                        <td className="px-3 py-1.5 font-semibold text-gray-900">
                          {row.ingredientName}
                        </td>
                        <td className="px-3 py-1.5 text-right tabular-nums text-gray-700">
                          ₹{Number(row.currentPrice).toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-1.5 text-right tabular-nums text-gray-500">
                          {row.previousPrice != null
                            ? `₹${Number(row.previousPrice).toLocaleString("en-IN")}`
                            : "—"}
                        </td>
                        <td className="px-3 py-1.5 text-right">
                          {row.changePercent != null ? (
                            <span
                              className={`font-bold tabular-nums ${
                                row.changePercent > 0
                                  ? "text-red-600"
                                  : row.changePercent < 0
                                    ? "text-emerald-600"
                                    : "text-gray-500"
                              }`}
                            >
                              {row.changePercent > 0
                                ? "↑"
                                : row.changePercent < 0
                                  ? "↓"
                                  : ""}{" "}
                              {Math.abs(row.changePercent)}%
                            </span>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </MobileTableCards>
              </div>
            )}
          </div>
        </div>
      </HeadlessDialog>
    </main>
  );
}
