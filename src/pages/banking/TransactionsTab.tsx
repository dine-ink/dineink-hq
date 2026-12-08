import { useState } from "react";
import dayjs from "dayjs";
import { useAppSelector } from "@/store";
import {
  useGetBankTransactionsQuery,
  useCreateBankTransactionMutation,
  useReconcileTransactionsMutation,
} from "@/store/api/bankingApi";
import {
  Button,
  Dialog,
  FormField,
  Input,
  Select,
  Textarea,
  DataTable,
  type DataTableColumn,
  StatusChip,
  Alert,
  EmptyState,
  useDisclosure,
} from "@/design";
import { PlusIcon, ArrowPathIcon } from "@heroicons/react/24/outline";
import type { BankTransactionEntry, ReconcileResult, TransactionType } from "./types";
import { clampToToday, todayISO } from "@/utils/dates";
import { nonNegative } from "@/utils/numberInput";
import { Panel } from "@/components/common/dashboardUi";

const todayStr = () => dayjs().format("YYYY-MM-DD");
const monthAgoStr = () => dayjs().subtract(30, "day").format("YYYY-MM-DD");

const emptyForm = {
  entryDate: todayStr(),
  description: "",
  amount: "",
  type: "CREDIT" as TransactionType,
  notes: "",
};

const statusChip: Record<BankTransactionEntry["reconciliationStatus"], { status: "success" | "neutral" | "warning"; label: string }> = {
  MATCHED: { status: "success", label: "Matched" },
  UNMATCHED: { status: "neutral", label: "Unmatched" },
  IGNORED: { status: "warning", label: "Ignored" },
};

export default function TransactionsTab() {
  const { user } = useAppSelector((s) => s.auth);
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const [from, setFrom] = useState(monthAgoStr());
  const [to, setTo] = useState(todayStr());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [reconciling, setReconciling] = useState(false);
  const [reconcileResult, setReconcileResult] = useState<ReconcileResult | null>(null);
  const [reconcileError, setReconcileError] = useState<string | null>(null);

  const dialog = useDisclosure();
  const branchId = selectedBranch?.id;

  // Keyed by the date range, so stepping back to a range already viewed is
  // instant. Both the create and the reconcile invalidate this list.
  const {
    data: transactions = [],
    isFetching: loading,
    isError: error,
    refetch,
  } = useGetBankTransactionsQuery(
    {
      restaurantId: user?.restaurantId as number,
      branchId: branchId as number,
      from,
      to,
    },
    { skip: !user?.restaurantId || !branchId },
  );

  const [createBankTransaction] = useCreateBankTransactionMutation();
  const [reconcileTransactions] = useReconcileTransactionsMutation();

  // Derived from the rows already on screen — no extra endpoint. A statement
  // with no money-in / money-out / net was making the reader add up a column
  // of thirty figures by eye to answer the first question they have.
  const totals = transactions.reduce(
    (acc, t) => {
      const amount = Number(t.amount) || 0;
      if (t.type === "CREDIT") acc.credits += amount;
      else acc.debits += amount;
      if (t.reconciliationStatus === "UNMATCHED") acc.unmatched += 1;
      return acc;
    },
    { credits: 0, debits: 0, unmatched: 0 },
  );
  const net = totals.credits - totals.debits;
  const rupees = (v: number) => `₹${Math.round(Math.abs(v)).toLocaleString("en-IN")}`;

  const openAdd = () => {
    setForm(emptyForm);
    setFormError(null);
    dialog.open();
  };

  const handleSave = async () => {
    const amountNum = Number(form.amount);
    if (!form.entryDate || !amountNum || amountNum <= 0) {
      setFormError("Date and a positive amount are required.");
      return;
    }
    if (!branchId) {
      setFormError("Select a branch first.");
      return;
    }
    try {
      setSaving(true);
      setFormError(null);
      await createBankTransaction({
        branchId,
        entryDate: form.entryDate,
        description: form.description || undefined,
        amount: amountNum,
        type: form.type,
        notes: form.notes || undefined,
      }).unwrap();
      dialog.close();
    } catch {
      setFormError("Failed to save transaction. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleReconcile = async () => {
    if (!user?.restaurantId || !branchId) return;
    try {
      setReconciling(true);
      setReconcileError(null);
      setReconcileResult(null);
      // A mutation, not a query: it marks transactions reconciled on the
      // server, so the list has to refresh — which the tag now does.
      setReconcileResult(
        await reconcileTransactions({
          restaurantId: user.restaurantId,
          branchId,
        }).unwrap(),
      );
    } catch {
      setReconcileError("Reconciliation failed. Please try again.");
    } finally {
      setReconciling(false);
    }
  };

  const columns: DataTableColumn<BankTransactionEntry>[] = [
    {
      key: "date",
      header: "Date",
      className: "tabular-nums whitespace-nowrap text-gray-500",
      render: (r) => dayjs(r.entryDate).format("DD MMM YYYY"),
    },
    { key: "desc", header: "Description", render: (r) => r.description || "—" },
    // Right-aligned on fixed-width digits: this is a statement, and the whole
    // point of reading one is scanning the amount column.
    {
      key: "amount",
      header: "Amount",
      headerClassName: "text-right",
      className: "text-right",
      render: (r) => (
        <span className={`font-bold tabular-nums ${r.type === "CREDIT" ? "text-emerald-600" : "text-red-600"}`}>
          {r.type === "CREDIT" ? "+" : "−"}₹{Number(r.amount).toLocaleString("en-IN")}
        </span>
      ),
    },
    {
      key: "type",
      header: "Type",
      render: (r) => <StatusChip status={r.type === "CREDIT" ? "success" : "danger"}>{r.type}</StatusChip>,
    },
    {
      key: "status",
      header: "Reconciliation",
      render: (r) => {
        const c = statusChip[r.reconciliationStatus];
        return <StatusChip status={c.status}>{c.label}</StatusChip>;
      },
    },
    { key: "notes", header: "Notes", render: (r) => <span className="max-w-[160px] truncate text-gray-500">{r.notes || "—"}</span> },
  ];

  if (!branchId) {
    return <EmptyState title="Select a branch" description="Choose a branch from the top bar to view its bank transactions." />;
  }

  return (
    <div className="flex flex-col gap-2">
      {/* FILTERS + ACTIONS */}
      <div className="flex flex-col gap-2 border border-gray-200 bg-white px-3 py-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label className="mb-0.5 block text-[10px] font-bold uppercase tracking-wide text-gray-500">From</label>
            <Input type="date" value={from} max={to || todayISO()} onChange={(e) => setFrom(clampToToday(e.target.value))} className="w-36" />
          </div>
          <div>
            <label className="mb-0.5 block text-[10px] font-bold uppercase tracking-wide text-gray-500">To</label>
            <Input type="date" value={to} min={from || undefined} max={todayISO()} onChange={(e) => setTo(clampToToday(e.target.value))} className="w-36" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" leftIcon={<ArrowPathIcon className="h-3.5 w-3.5" />} onClick={handleReconcile} loading={reconciling}>
            Reconcile
          </Button>
          <Button size="sm" leftIcon={<PlusIcon className="h-4 w-4" />} onClick={openAdd}>
            Add Transaction
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <div className="border border-gray-200 bg-white px-2.5 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Money In</p>
          <p className="mt-1 text-[17px] font-bold leading-tight tabular-nums text-emerald-600">
            {rupees(totals.credits)}
          </p>
        </div>
        <div className="border border-gray-200 bg-white px-2.5 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Money Out</p>
          <p className="mt-1 text-[17px] font-bold leading-tight tabular-nums text-red-600">
            {rupees(totals.debits)}
          </p>
        </div>
        <div className="border border-gray-200 bg-white px-2.5 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Net</p>
          <p
            className={`mt-1 text-[17px] font-bold leading-tight tabular-nums ${
              net < 0 ? "text-red-600" : "text-gray-900"
            }`}
          >
            {net < 0 ? "−" : ""}
            {rupees(net)}
          </p>
        </div>
        <div className="border border-gray-200 bg-white px-2.5 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Unmatched</p>
          <p
            className={`mt-1 text-[17px] font-bold leading-tight tabular-nums ${
              totals.unmatched > 0 ? "text-amber-600" : "text-gray-900"
            }`}
          >
            {totals.unmatched}
          </p>
          <p className="text-[10px] text-gray-500">of {transactions.length} entries</p>
        </div>
      </div>

      {reconcileResult && (
        <Alert variant="success" title="Reconciliation complete" onDismiss={() => setReconcileResult(null)}>
          {reconcileResult.matched} matched, {reconcileResult.stillUnmatched} still unmatched.
        </Alert>
      )}
      {reconcileError && (
        <Alert variant="danger" title="Reconciliation failed" onDismiss={() => setReconcileError(null)}>
          {reconcileError}
        </Alert>
      )}

      <Panel title="Bank transactions">
        <DataTable
          columns={columns}
          rows={transactions} pageSize={10} rowNoun="transactions"
          rowKey={(r) => r.id}
          loading={loading}
          error={error}
          onRetry={refetch}
          emptyTitle="No transactions in this date range"
          emptyDescription="Add a manual entry, or widen the date range above."
        />
        <p className="border-t border-gray-100 px-3 py-1.5 text-[10px] text-gray-400">
          Reconcile runs a best-effort amount + date match against your existing bills and vendor payments — not a live
          bank-feed sync, just a helper to flag likely matches for review.
        </p>
      </Panel>

      <Dialog
        open={dialog.isOpen}
        onClose={dialog.close}
        title="Add Transaction"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={dialog.close} disabled={saving}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSave} loading={saving}>
              Save
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {formError && <Alert variant="danger">{formError}</Alert>}
          <FormField label="Date" required>
            <Input type="date" value={form.entryDate} onChange={(e) => setForm((f) => ({ ...f, entryDate: e.target.value }))} />
          </FormField>
          <FormField label="Description">
            <Input
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="e.g. Vendor payment — ABC Supplies"
            />
          </FormField>
          <FormField label="Amount (₹)" required>
            <Input
              type="number" {...nonNegative}
              min="0"
              step="0.01"
              value={form.amount}
              onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
              placeholder="0.00"
            />
          </FormField>
          <FormField label="Type" required>
            <Select value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as TransactionType }))}>
              <option value="CREDIT">Credit (money in)</option>
              <option value="DEBIT">Debit (money out)</option>
            </Select>
          </FormField>
          <FormField label="Notes">
            <Textarea value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Optional notes" />
          </FormField>
        </div>
      </Dialog>
    </div>
  );
}
