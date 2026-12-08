import { useEffect, useState } from "react";
import { useAppDispatch, useAppSelector } from "@/store";
import { errorMessage } from "@/utils/apiRequest";
import {
  budgetsApi,
  useCreateBudgetMutation,
  useDeleteBudgetMutation,
  useDuplicateBudgetMutation,
  useGetBudgetsQuery,
  useGetFixedCostDefaultsQuery,
  useSaveBudgetItemsMutation,
  useUpdateBudgetMutation,
} from "@/store/api/budgetsApi";
import {
  BUDGET_CATEGORIES,
  BUDGET_CATEGORY_GROUPS,
  FIELD_CLASS,
  MONTH_NAMES,
  fyMonths,
} from "./budgetCategories";
import { BudgetStatusLabel, Field, UnitInput } from "./budgetUi";
import { gridFromItems, isGridDirty, itemsFromGrid, type GridValues } from "./budgetGrid";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, SkeletonRows, Tally } from "@/components/common/dashboardUi";
import {
  ArchiveBoxIcon,
  ArrowLeftIcon,
  CheckCircleIcon,
  CheckIcon,
  DocumentDuplicateIcon,
  PlusIcon,
  RectangleStackIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import { notify } from "@/utils/notify";
import { confirmAction } from "@/utils/confirmAction";
import { nonNegative } from "@/utils/numberInput";

const currentFyStartYear = () => {
  const now = new Date();
  return now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
};

export default function BudgetsTab() {
  const { branches } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);
  const dispatch = useAppDispatch();
  const restaurantId = user?.restaurantId as number;

  const { data: budgets = [], isFetching: loading } = useGetBudgetsQuery(
    { restaurantId },
    { skip: !user?.restaurantId },
  );
  const [createBudget] = useCreateBudgetMutation();
  const [updateBudget] = useUpdateBudgetMutation();
  const [saveBudgetItems] = useSaveBudgetItemsMutation();
  const [duplicateBudget] = useDuplicateBudgetMutation();
  const [deleteBudget] = useDeleteBudgetMutation();

  const [view, setView] = useState<"list" | "create" | "edit">("list");
  const [selectedBudget, setSelectedBudget] = useState<any>(null);
  const [gridValues, setGridValues] = useState<GridValues>({});
  // What the grid looked like when it was loaded or last saved. Edits are
  // local until Save Changes, so this is how the tab knows there are any.
  const [savedGrid, setSavedGrid] = useState<GridValues>({});
  const gridDirty = isGridDirty(gridValues, savedGrid);
  const [saving, setSaving] = useState(false);

  // Create-form state
  const [formName, setFormName] = useState("");
  const [formFy, setFormFy] = useState(String(currentFyStartYear()));
  const [formBranchId, setFormBranchId] = useState<string>("restaurant");
  const [formDefaults, setFormDefaults] = useState<Record<string, string>>({});

  // Fixed-cost categories (Rent, Labour, EMI, ...) are pre-filled from live
  // RestaurantInsights/payroll data whenever the create form is open — still
  // ordinary editable inputs, just not starting from a blank 0.
  const { data: fixedDefaults } = useGetFixedCostDefaultsQuery(
    {
      restaurantId,
      branchId: formBranchId === "restaurant" ? null : Number(formBranchId),
    },
    { skip: view !== "create" || !user?.restaurantId },
  );

  // Pre-fills the fixed-cost inputs when they arrive. They stay ordinary
  // editable fields — a failed lookup just leaves them blank, which is why this
  // has no error path.
  useEffect(() => {
    if (!fixedDefaults) return;
    setFormDefaults((prev) => ({
      ...prev,
      rent: String(fixedDefaults.rent || ""),
      labour: String(fixedDefaults.labour || ""),
      loanEmi: String(fixedDefaults.loanEmi || ""),
      internet: String(fixedDefaults.internet || ""),
      phoneBills: String(fixedDefaults.phoneBills || ""),
      accounting: String(fixedDefaults.accounting || ""),
      insurance: String(fixedDefaults.insurance || ""),
      licenses: String(fixedDefaults.licenses || ""),
    }));
  }, [fixedDefaults]);

  const openCreate = () => {
    setFormName("");
    setFormFy(String(currentFyStartYear()));
    setFormBranchId("restaurant");
    setFormDefaults({});
    setView("create");
  };

  const handleCreate = async () => {
    if (!formName.trim()) {
      notify("Please enter a budget name", "warning");
      return;
    }
    setSaving(true);
    try {
      const monthlyDefaults: Record<string, number> = {};
      Object.entries(formDefaults).forEach(([k, v]) => {
        const n = Number(v);
        if (v !== "" && Number.isFinite(n)) monthlyDefaults[k] = n;
      });
      const created = await createBudget({
        restaurantId,
        body: {
          name: formName.trim(),
          financialYear: formFy,
          branchId: formBranchId === "restaurant" ? null : Number(formBranchId),
          monthlyDefaults,
        },
      }).unwrap();
      if (created) openDetail(created);
    } catch (err) {
      notify(errorMessage(err, "Failed to create budget"));
    } finally {
      setSaving(false);
    }
  };

  const openDetail = (budget: any) => {
    setSelectedBudget(budget);
    const values = gridFromItems(budget.items);
    setGridValues(values);
    setSavedGrid(values);
    setView("edit");
  };

  /** Asks before an action that would throw away unsaved grid edits. */
  const confirmDiscard = async () =>
    !gridDirty ||
    (await confirmAction({
      title: "Leave without saving?",
      message: "Your edits to the budget grid have not been saved and will be lost.",
      confirmLabel: "Discard changes",
      cancelLabel: "Keep editing",
    }));

  const handleOpenBudget = async (budgetId: number) => {
    try {
      // The detail response carries the line items the grid edits, so it is
      // fetched on demand rather than taken from the list row.
      const full = await dispatch(
        budgetsApi.endpoints.getBudget.initiate({ restaurantId, budgetId }),
      ).unwrap();
      if (full) openDetail(full);
    } catch (err) {
      notify(errorMessage(err, "Couldn't open that budget"));
    }
  };

  const handleGridChange = (category: string, year: number, month: number, value: string) => {
    setGridValues((prev) => ({ ...prev, [`${category}:${year}:${month}`]: value === "" ? "" : Number(value) }));
  };

  /** Persists the grid. Resolves false when the save failed, so callers can stop. */
  const saveGrid = async (): Promise<boolean> => {
    if (!selectedBudget) return false;
    setSaving(true);
    try {
      const saved = await saveBudgetItems({
        restaurantId,
        budgetId: selectedBudget.id,
        items: { items: itemsFromGrid(gridValues) },
      }).unwrap();
      if (saved) setSelectedBudget(saved);
      setSavedGrid(gridValues);
      return true;
    } catch (err) {
      notify(errorMessage(err, "Failed to save budget items"));
      return false;
    } finally {
      setSaving(false);
    }
  };
  const handleSaveGrid = () => void saveGrid();

  const handleSetStatus = async (status: "PUBLISHED" | "ARCHIVED" | "DRAFT") => {
    if (!selectedBudget) return;
    // Publishing used to change only the status, so numbers typed but not yet
    // saved were silently left out of the published budget. Save them first;
    // a failed save stops the status change so nothing half-applies.
    if (gridDirty && !(await saveGrid())) return;
    try {
      // Publishing or archiving used to look like it worked whichever way it
      // went — a rejected response fell through with no else, and a thrown one
      // was swallowed.
      const updated = await updateBudget({
        restaurantId,
        budgetId: selectedBudget.id,
        body: { status },
      }).unwrap();
      if (updated) setSelectedBudget(updated);
    } catch (err) {
      notify(errorMessage(err, "Failed to change the budget's status"));
    }
  };

  const handleDeleteBudget = async (budget: any) => {
    const confirmed = await confirmAction({
      title: `Delete "${budget.name}"?`,
      message: "This cannot be undone.",
      confirmLabel: "Delete",
    });
    if (!confirmed) return;
    try {
      await deleteBudget({ restaurantId, budgetId: budget.id }).unwrap();
      if (selectedBudget?.id === budget.id) setView("list");
    } catch (err) {
      notify(errorMessage(err, "Failed to delete budget"));
    }
  };

  const handleDuplicate = async (budgetId: number) => {
    try {
      const copy = await duplicateBudget({ restaurantId, budgetId }).unwrap();
      if (copy) openDetail(copy);
    } catch (err) {
      notify(errorMessage(err, "Failed to duplicate this budget"));
    }
  };

  const handleCopyToNextYear = async (budget: any) => {
    try {
      const nextFy = String(Number(budget.financialYear) + 1);
      const copy = await duplicateBudget({
        restaurantId,
        budgetId: budget.id,
        body: { financialYear: nextFy, name: `${budget.name} (FY${nextFy})` },
      }).unwrap();
      if (copy) openDetail(copy);
    } catch (err) {
      notify(errorMessage(err, "Failed to copy this budget to next year"));
    }
  };

  // ── LIST VIEW ──────────────────────────────────────────────────────────
  if (view === "list") {
    return (
      <Panel
        title="Budgets"
        icon={RectangleStackIcon}
        trailing={
          <div className="flex items-center gap-2">
            {budgets.length > 0 && <Tally>{budgets.length}</Tally>}
            <button
              type="button"
              onClick={openCreate}
              className="flex items-center gap-1 rounded-md bg-[#b10000] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000]"
            >
              <PlusIcon className="h-3 w-3" /> Create Budget
            </button>
          </div>
        }
      >
        {loading && <SkeletonRows count={4} />}

        {!loading && budgets.length === 0 && (
          <EmptyState title="No budgets yet — create one to get started." />
        )}

        {!loading && budgets.length > 0 && (
          <div className="overflow-x-auto">
            <MobileTableCards>
              <table className="w-full min-w-[30rem] text-[11px]">
                <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-3 py-1.5 text-left">Name</th>
                    <th className="px-3 py-1.5 text-left">Scope</th>
                    <th className="px-3 py-1.5 text-left">FY</th>
                    <th className="px-3 py-1.5 text-left">Status</th>
                    <th className="px-3 py-1.5 text-right" />
                  </tr>
                </thead>
                <tbody>
                  {budgets.map((b) => (
                    <tr
                      key={b.id}
                      className="border-t border-gray-100 transition-colors hover:bg-gray-50/70"
                    >
                      <td className="px-3 py-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenBudget(b.id)}
                          className="font-semibold text-gray-900 transition hover:text-[#b10000]"
                        >
                          {b.name}
                        </button>
                      </td>
                      <td className="px-3 py-1.5 text-gray-600">
                        {b.branch?.name || "Restaurant-wide"}
                      </td>
                      <td className="px-3 py-1.5 tabular-nums text-gray-600">
                        FY{b.financialYear}-{String(Number(b.financialYear) + 1).slice(-2)}
                      </td>
                      <td className="px-3 py-1.5"><BudgetStatusLabel status={b.status} /></td>
                      <td className="px-3 py-1.5 text-right">
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleDuplicate(b.id)}
                            aria-label={`Duplicate ${b.name}`}
                            title="Duplicate"
                            className="rounded p-1 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
                          >
                            <DocumentDuplicateIcon className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBudget(b)}
                            aria-label={`Delete ${b.name}`}
                            title="Delete"
                            className="rounded p-1 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </MobileTableCards>
          </div>
        )}
      </Panel>
    );
  }

  // ── CREATE VIEW ────────────────────────────────────────────────────────
  if (view === "create") {
    return (
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => setView("list")}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 transition hover:text-gray-800"
        >
          <ArrowLeftIcon className="h-3 w-3" /> Back to Budgets
        </button>

        <Panel
          title="Create Budget"
          trailing={
            <button
              type="button"
              onClick={handleCreate}
              disabled={saving}
              className="rounded-md bg-[#b10000] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000] disabled:opacity-50"
            >
              {saving ? "Creating…" : "Create Budget"}
            </button>
          }
        >
          <div className="grid grid-cols-1 gap-2 border-b border-gray-100 px-3 py-2 sm:grid-cols-3">
            <Field label="Budget Name">
              <input
                type="text"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g. FY26-27 Operating Budget"
                className={`${FIELD_CLASS} px-2 py-1.5`}
              />
            </Field>
            <Field label="Financial Year (starting year)">
              <input
                type="number"
                value={formFy}
                onChange={(e) => setFormFy(e.target.value)}
                className={`${FIELD_CLASS} px-2 py-1.5`}
              />
            </Field>
            <Field label="Scope">
              <select
                value={formBranchId}
                onChange={(e) => setFormBranchId(e.target.value)}
                className={`${FIELD_CLASS} px-2 py-1.5`}
              >
                <option value="restaurant">Restaurant-wide (all branches)</option>
                {(branches || []).map((b: any) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </Field>
          </div>

          <p className="border-b border-gray-100 bg-gray-50 px-3 py-1.5 text-[10px] text-gray-500">
            Set a monthly default for each category — this auto-generates all 12 months. Individual
            months stay editable afterwards.
          </p>

          <div className="divide-y divide-gray-100">
            {BUDGET_CATEGORY_GROUPS.map((group) => (
              <div key={group} className="px-3 py-2">
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-gray-400">
                  {group}
                </p>
                <div className="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-2 xl:grid-cols-3">
                  {BUDGET_CATEGORIES.filter((c) => c.group === group).map((cat) => (
                    <Field
                      key={cat.key}
                      label={cat.label}
                      hint={
                        cat.isFixed ? (
                          <span className="font-semibold normal-case text-emerald-700">
                            auto-filled
                          </span>
                        ) : undefined
                      }
                    >
                      <UnitInput
                        unit={cat.unit}
                        {...nonNegative}
                        value={formDefaults[cat.key] ?? ""}
                        onChange={(e) =>
                          setFormDefaults((prev) => ({ ...prev, [cat.key]: e.target.value }))
                        }
                        placeholder="0"
                        aria-label={cat.label}
                      />
                    </Field>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    );
  }

  // ── EDIT / DETAIL VIEW ─────────────────────────────────────────────────
  const months = fyMonths(Number(selectedBudget?.financialYear || currentFyStartYear()));

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={async () => { if (await confirmDiscard()) setView("list"); }}
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 transition hover:text-gray-800"
      >
        <ArrowLeftIcon className="h-3 w-3" /> Back to Budgets
      </button>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border border-gray-200 bg-white px-3 py-2">
        <h3 className="text-[14px] font-bold text-gray-900">{selectedBudget?.name}</h3>
        <BudgetStatusLabel status={selectedBudget?.status} />
        <span className="text-[11px] text-gray-400">
          {selectedBudget?.branch?.name || "Restaurant-wide"} · FY{selectedBudget?.financialYear}
        </span>
        {gridDirty && (
          <span className="text-[11px] font-semibold text-amber-700">Unsaved changes</span>
        )}

        <div className="ml-auto flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={async () => { if (await confirmDiscard()) handleCopyToNextYear(selectedBudget); }}
            className="flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-600 transition hover:bg-gray-50"
          >
            <DocumentDuplicateIcon className="h-3 w-3" /> Copy to Next Year
          </button>
          {selectedBudget?.status !== "PUBLISHED" && (
            <button
              type="button"
              onClick={() => handleSetStatus("PUBLISHED")}
              className="flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-50"
            >
              <CheckCircleIcon className="h-3 w-3" /> Publish
            </button>
          )}
          {selectedBudget?.status !== "ARCHIVED" && (
            <button
              type="button"
              onClick={() => handleSetStatus("ARCHIVED")}
              className="flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-amber-700 transition hover:bg-amber-50"
            >
              <ArchiveBoxIcon className="h-3 w-3" /> Archive
            </button>
          )}
          <button
            type="button"
            onClick={handleSaveGrid}
            disabled={saving || !gridDirty}
            title={gridDirty ? "Save the numbers in the grid" : "Nothing to save"}
            className="flex items-center gap-1 rounded-md bg-[#b10000] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000] disabled:opacity-50"
          >
            <CheckIcon className="h-3 w-3" /> {saving ? "Saving…" : gridDirty ? "Save Changes" : "Saved"}
          </button>
          <button
            type="button"
            onClick={() => handleDeleteBudget(selectedBudget)}
            aria-label="Delete budget"
            title="Delete"
            className="rounded p-1 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
          >
            <TrashIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {BUDGET_CATEGORY_GROUPS.map((group) => (
        <Panel key={group} title={group}>
          <div className="overflow-x-auto">
            <MobileTableCards>
              <table className="w-full text-[11px]">
                <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="sticky left-0 z-10 bg-gray-50 px-3 py-1.5 text-left">Category</th>
                    {months.map((m) => (
                      <th key={`${m.year}-${m.month}`} className="min-w-[64px] px-1.5 py-1.5 text-center">
                        {MONTH_NAMES[m.month - 1]}'{String(m.year).slice(-2)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {BUDGET_CATEGORIES.filter((c) => c.group === group).map((cat) => (
                    <tr key={cat.key} className="border-t border-gray-100">
                      <td className="sticky left-0 z-10 whitespace-nowrap bg-white px-3 py-1 font-semibold text-gray-800">
                        {cat.label}
                      </td>
                      {months.map((m) => {
                        const key = `${cat.key}:${m.year}:${m.month}`;
                        return (
                          <td key={key} className="px-0.5 py-0.5">
                            <input
                              type="number" {...nonNegative}
                              value={gridValues[key] ?? ""}
                              onChange={(e) => handleGridChange(cat.key, m.year, m.month, e.target.value)}
                              placeholder="0"
                              aria-label={`${cat.label} ${MONTH_NAMES[m.month - 1]} ${m.year}`}
                              className="w-full rounded border border-gray-200 bg-white px-1 py-1 text-center text-[11px] tabular-nums text-gray-900 outline-none transition focus:border-[#b10000]"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </MobileTableCards>
          </div>
        </Panel>
      ))}
    </div>
  );
}
