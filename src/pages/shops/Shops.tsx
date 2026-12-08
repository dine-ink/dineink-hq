import { useState, useEffect, useRef } from "react";
import { usePagination } from "@/design";
import { useAppSelector } from "@/store";
import {
  useGetBranchDetailsQuery,
  useUpdateBranchDetailsMutation,
  useUpdateRestaurantLogoMutation,
  useCreateStaffMutation,
  useUpdateStaffMutation,
} from "@/store/api/settingsApi";
import CommonTable from "@/components/common/CommonTable";
import { EmptyState, Panel } from "@/components/common/dashboardUi";
import {
  BuildingStorefrontIcon,
  PencilSquareIcon,
  CheckIcon,
  XMarkIcon,
  CameraIcon,
  CreditCardIcon,
  UsersIcon,
} from "@heroicons/react/24/outline";
import {
  getIndianCitiesForState,
  getIndianStates,
} from "@/utils/indiaLocations";
import MobileTableCards from "@/components/common/MobileTableCards";
import { notify } from "@/utils/notify";
import { nonNegative } from "@/utils/numberInput";

const INPUT_BASE =
  "w-full rounded-xl border bg-white h-7 px-2 text-[12px] outline-none transition-all";
const INPUT_EDIT = `${INPUT_BASE} border-red-200 focus:border-red-400 focus:ring-2 focus:ring-red-100`;
/** The compact editor used inside table rows and staff cards. */
const CELL_INPUT =
  "w-full rounded-lg border border-red-200 h-7 px-2 text-[12px] outline-none focus:border-red-400";
const FIELD_LABEL =
  "mb-1 text-[10px] font-semibold uppercase tracking-wide text-gray-500";
const FIELD_VALUE = "text-[12px] text-gray-800";
const SECTION_LABEL =
  "mb-1.5 text-[11px] font-bold uppercase tracking-wide text-gray-600";
const ROW_LIST = "divide-y divide-gray-100 border border-gray-200";
const ACTION_BTN =
  "flex items-center gap-1 rounded-lg bg-[#b10000] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000]";

/** True for a value the branch never set, as opposed to one it set to zero. */
const isBlank = (v: unknown) => v === null || v === undefined || v === "";
/** An input's value: keeps a real 0, still empty for an unset field so the
 *  placeholder shows. `|| ""` conflated the two and blanked a deliberate 0. */
const inputValue = (v: unknown) => (isBlank(v) ? "" : (v as string | number));
const rupees = (v: unknown) =>
  isBlank(v) ? "—" : `₹${Number(v).toLocaleString("en-IN")}`;

function InfoField({
  label,
  value,
  editMode,
  onChange,
}: {
  label: string;
  value: string;
  editMode: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <p className={FIELD_LABEL}>{label}</p>
      {/* View mode is text, not a `readOnly` input: a screen reader announces
          a readOnly input as an editable textbox, and it offers a caret for a
          value that cannot be changed. */}
      {editMode ? (
        <input
          type="text"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          className={INPUT_EDIT}
        />
      ) : (
        <p className={FIELD_VALUE}>{value || "—"}</p>
      )}
    </div>
  );
}

/**
 * The switch's visuals only. The control itself is the `<button>` that wraps
 * it, so this is hidden from assistive technology — the state is on the
 * button's `aria-checked`, and announcing the track as well would say it twice.
 */
function SwitchTrack({ on, tone }: { on: boolean; tone: "red" | "emerald" }) {
  const onColour = tone === "red" ? "bg-[#b10000]" : "bg-emerald-600";
  return (
    <span
      aria-hidden="true"
      className={`relative block h-4 w-8 shrink-0 transition-colors ${on ? onColour : "bg-gray-300"}`}
    >
      <span
        className={`absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-all ${on ? "left-[18px]" : "left-[2px]"}`}
      />
    </span>
  );
}

/**
 * A billing toggle row.
 *
 * Every toggle on this page used to be a `<div onClick>` with no role, no
 * `aria-checked`, no `tabIndex` and no key handler — the whole Billing Settings
 * section could not be operated without a mouse. `@/design` has no switch
 * primitive to borrow, so this is the local one; a real `<button>` brings
 * focus, Space and Enter for free.
 *
 * The row itself is the control, not a 36px track sitting inside a `<label>`
 * with no `htmlFor` and no input to point at — clicking the words used to do
 * nothing on the module list while the identical Payment Methods rows were
 * clickable end to end.
 */
function ToggleRow({
  label,
  sub,
  on,
  tone,
  disabled,
  onToggle,
}: {
  label: string;
  sub?: string;
  on: boolean;
  tone: "red" | "emerald";
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={onToggle}
      className={`flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left transition disabled:cursor-default ${
        disabled ? "" : "hover:bg-gray-50"
      }`}
    >
      <span className="min-w-0">
        <span
          className={`block truncate text-[12px] font-semibold ${
            on && tone === "red" ? "text-[#b10000]" : "text-gray-700"
          }`}
        >
          {label}
        </span>
        {sub && (
          <span className="block truncate text-[10px] text-gray-400">
            {sub}
          </span>
        )}
      </span>
      <SwitchTrack on={on} tone={tone} />
    </button>
  );
}

const BILLING_MODULES = [
  "Table Wise Billing",
  "Quick Billing",
  "Takeaway Billing",
  "Delivery Billing",
  "QR Ordering",
  "KOT Billing",
];
const ALL_PAYMENT_METHODS = ["Cash", "Card", "UPI"];
const PREFERENCES = [
  {
    key: "includeGST",
    label: "GST Included in Price",
    sub: "Tax already in menu prices",
  },
  {
    key: "enableDiscount",
    label: "Enable Discounts",
    sub: "Allow discounts at billing",
  },
  { key: "enableTips", label: "Customer Tips", sub: "Enable tip at checkout" },
] as const;

const STAFF_DEPARTMENTS = [
  "KITCHEN",
  "SERVICE",
  "CLEANING",
  "DELIVERY",
  "ADMIN",
  "SECURITY",
  "PURCHASE",
  "MAINTENANCE",
];

const titleCase = (v?: string) =>
  v ? v.charAt(0) + v.slice(1).toLowerCase().replace("_", " ") : "—";

/**
 * Strips the page's own draft bookkeeping off a NEW STAFF row before it is
 * sent to the create endpoint.
 *
 * New rows are minted with a client-side id purely so React has a stable key
 * and `updateStaffField`/`updateTableField` have something to match on. It is
 * not an id the server issued, and `_isNew` is not a field of a person — both
 * used to be spread straight into the create request. Rows the server already
 * knows about are returned untouched: `updateStaff` needs their real id.
 *
 * Staff only. Tables go to a different endpoint that reads `_isNew` off the
 * array to decide what to create, update and delete — see the note in
 * handleSaveChanges. Do not reach for this there.
 */
const withoutDraftFields = (row: any) => {
  if (!row?._isNew) return row;
  const clean = { ...row };
  delete clean.id;
  delete clean._isNew;
  return clean;
};

export default function Shops() {
  const { selectedBranch } = useAppSelector((s) => s.branch);
  // Still needed to resolve the logo's server-relative path.
  const API_URL = import.meta.env.VITE_API_URL;

  const [updateBranchDetails] = useUpdateBranchDetailsMutation();
  const [updateLogo] = useUpdateRestaurantLogoMutation();
  const [createStaff] = useCreateStaffMutation();
  const [updateStaff] = useUpdateStaffMutation();

  const [branchDetails, setBranchDetails] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [staff, setStaff] = useState<any[]>([]);
  const [editMode, setEditMode] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [states, setStates] = useState<{ isoCode: string; name: string }[]>([]);
  const [cities, setCities] = useState<{ name: string }[]>([]);
  /**
   * Draft keys for rows added on this page. Both add handlers used to call
   * `Date.now()`, so two adds inside the same millisecond produced two rows
   * with one id between them — and every edit to either then wrote to both.
   * A counter cannot collide, and the string prefix makes it obvious at a
   * glance that this is not an id the server issued.
   */
  const draftSeq = useRef(0);
  const nextDraftId = () => `draft-${++draftSeq.current}`;
  // Above every early return: a hook after one is a conditional hook.
  const tables = branchDetails?.tables || [];
  const tablesPager = usePagination(tables, 10);

  /**
   * The branch payload is an editable draft — every field on this page writes
   * into it — so it is seeded from the query rather than read off it, the same
   * as the settings form and the ingredient editor.
   *
   * Re-seeding on each arrival is what the old code did: saving called
   * fetchBranchDetails() again, and Cancel called it to throw the draft away.
   */
  const { data: fetchedBranch, isFetching: loading } = useGetBranchDetailsQuery(
    selectedBranch?.id as number,
    { skip: !selectedBranch?.id },
  );

  const seedFromServer = () => {
    if (!fetchedBranch) return;
    setBranchDetails(fetchedBranch);
    setStaff(fetchedBranch.users || []);
    setLogoError(false);
    setLogoPreview(null);
    setLogoFile(null);
  };

  useEffect(() => {
    seedFromServer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchedBranch]);
  useEffect(() => {
    setLogoError(false);
  }, [branchDetails?.restaurant?.logo]);
  // Loaded on demand (not a static import) — country-state-city bundles a
  // full world cities/states database, only fetched once the state/city
  // dropdown is actually needed (edit mode).
  useEffect(() => {
    if (editMode && states.length === 0) getIndianStates().then(setStates);
  }, [editMode, states.length]);
  useEffect(() => {
    const stateObj = states.find((s) => s.name === branchDetails?.state);
    if (stateObj) getIndianCitiesForState(stateObj.isoCode).then(setCities);
    else setCities([]);
  }, [states, branchDetails?.state]);

  const handleLogoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
    setLogoError(false);
  };

  const handleSaveChanges = async () => {
    try {
      setSaving(true);

      // 1. Logo upload. Unchecked before — a failed upload let the rest of the
      // save proceed, so the page reported success and showed the old logo.
      if (logoFile) {
        const fd = new FormData();
        fd.append("logo", logoFile);
        fd.append("restaurantId", String(branchDetails.restaurant?.id));
        await updateLogo(fd).unwrap();
      }

      // 2. Branch + tables + billing
      //
      // Tables go up with `_isNew` intact. It looks like an internal draft
      // flag, but for this endpoint it is the wire contract: the server splits
      // the array on it —
      //
      //   const newTables = tables.filter((t) => t._isNew && t.name)
      //   const incomingIds = tables.filter((t) => !t._isNew).map((t) => +t.id)
      //
      // — creating the first group, updating the second, and DELETING any
      // existing table whose id is missing from `incomingIds`. Strip the flag
      // and a new table is never created; it is taken for an existing one and
      // sent to `update` under `id: NaN`. The fabricated draft id is safe to
      // leave: the server never reads an id off a row marked new.
      await updateBranchDetails({
        branchId: branchDetails.id,
        body: { ...branchDetails, tables: branchDetails.tables || [] },
      }).unwrap();

      // 3. Staff — create new, update existing.
      //
      // These were fire-and-forget: neither call read its response, so a
      // rejected staff save left the page reporting success while the person
      // was never created. `.unwrap()` puts a failure into the catch below.
      await Promise.all(
        staff.map(async (s: any) => {
          if (!s.name) return;
          if (s._isNew) {
            await createStaff({
              ...withoutDraftFields(s),
              restaurantId: branchDetails.restaurant?.id,
              branchId: branchDetails.id,
            }).unwrap();
          } else {
            await updateStaff({
              staffId: s.id,
              body: { ...s, branchId: branchDetails.id },
            }).unwrap();
          }
        }),
      );

      setEditMode(false);
      setLogoFile(null);
      setLogoPreview(null);
      // The draft is re-seeded by the effect above when the invalidated branch
      // query comes back.
    } catch {
      notify("Update failed");
    } finally {
      setSaving(false);
    }
  };

  const updateBranchField = (field: string, value: any) =>
    setBranchDetails((prev: any) => ({ ...prev, [field]: value }));
  const updateRestaurantField = (field: string, value: string) =>
    setBranchDetails((prev: any) => ({
      ...prev,
      restaurant: { ...prev.restaurant, [field]: value },
    }));
  const updateBillingField = (field: string, value: any) =>
    setBranchDetails((prev: any) => ({
      ...prev,
      billing: { ...(prev.billing || {}), [field]: value },
    }));
  const toggleBillingArray = (
    field: "billingTypes" | "paymentMethods",
    item: string,
  ) => {
    const arr: string[] = branchDetails?.billing?.[field] || [];
    updateBillingField(
      field,
      arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item],
    );
  };

  const handleAddTable = () => {
    setBranchDetails((prev: any) => ({
      ...prev,
      tables: [
        {
          id: nextDraftId(),
          name: "",
          capacity: 4,
          status: "AVAILABLE",
          _isNew: true,
        },
        ...(prev.tables || []),
      ],
    }));
    tablesPager.setPage(1);
  };
  const handleDeleteTable = (id: number | string) =>
    setBranchDetails((prev: any) => ({
      ...prev,
      tables: prev.tables.filter((t: any) => t.id !== id),
    }));
  const updateTableField = (
    id: number | string,
    field: string,
    value: string,
  ) =>
    setBranchDetails((prev: any) => ({
      ...prev,
      tables: prev.tables.map((t: any) =>
        t.id === id ? { ...t, [field]: value } : t,
      ),
    }));

  const handleAddStaff = () => {
    setStaff((prev) => [
      {
        id: nextDraftId(),
        _isNew: true,
        name: "",
        role: "STAFF",
        email: "",
        phone: "",
        salary: "",
        shift: "",
        department: "",
        isActive: true,
      },
      ...prev,
    ]);
  };
  const updateStaffField = (id: number | string, field: string, value: any) =>
    setStaff((prev) =>
      prev.map((s: any) => (s.id === id ? { ...s, [field]: value } : s)),
    );

  const paginatedTables = tablesPager.pageRows;
  const billing = branchDetails?.billing || {};

  if (loading)
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-200 border-t-red-500" />
          <p className="text-[12px] text-gray-500">Loading branch...</p>
        </div>
      </div>
    );

  return (
    <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
      <div className="mx-auto flex w-full flex-col gap-2">
        {/* ── HEADER + BRANCH DETAILS ──────────────────────────────────── */}
        <div className="border border-gray-200 bg-white">
          <div className="flex flex-wrap items-center gap-2.5 px-3 py-2.5">
            <div className="relative h-8 w-8 shrink-0 overflow-hidden border border-gray-200 bg-gray-50">
              {logoPreview ? (
                <img
                  src={logoPreview}
                  className="h-full w-full object-cover"
                  alt="logo preview"
                />
              ) : branchDetails?.restaurant?.logo && !logoError ? (
                <img
                  src={`${API_URL.replace(/\/$/, "")}${branchDetails.restaurant.logo}`}
                  className="h-full w-full object-cover"
                  alt="logo"
                  onError={() => setLogoError(true)}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <BuildingStorefrontIcon className="h-4 w-4 text-gray-400" />
                </div>
              )}
              {/* The overlay is the control, so the logo is keyboard-reachable
                  in edit mode and offers nothing to tab to outside it. */}
              {editMode && (
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  title="Click to change logo"
                  aria-label="Change logo"
                  className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition hover:opacity-100 focus:opacity-100"
                >
                  <CameraIcon className="h-3.5 w-3.5 text-white" />
                </button>
              )}
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleLogoSelect}
              />
            </div>

            <div className="min-w-0">
              <h1 className="truncate text-[17px] font-bold leading-tight tracking-tight text-gray-900">
                {branchDetails?.restaurant?.name || "Your Restaurant"}
              </h1>
              <p className="truncate text-[11px] leading-tight text-gray-500">
                {[
                  branchDetails?.name,
                  branchDetails?.city,
                  branchDetails?.state,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>

            {/* The branch chip that used to sit here repeated the line above it
                word for word. The staff count is the only figure the header
                adds. */}
            <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-gray-600">
              Staff: {staff.length}
            </span>

            <div className="ml-auto flex items-center gap-1.5">
              {editMode ? (
                <>
                  <button
                    onClick={() => {
                      setEditMode(false);
                      // Discards the draft by re-seeding from the cached
                      // payload — no request needed, and unlike refetch()
                      // it works when the response has not changed.
                      seedFromServer();
                    }}
                    className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-700 transition hover:bg-gray-50"
                  >
                    <XMarkIcon className="h-3.5 w-3.5" /> Cancel
                  </button>
                  <button
                    onClick={handleSaveChanges}
                    disabled={saving}
                    className={`${ACTION_BTN} disabled:opacity-60`}
                  >
                    <CheckIcon className="h-3.5 w-3.5" />
                    {saving ? "Saving..." : "Save Changes"}
                  </button>
                </>
              ) : (
                <button onClick={() => setEditMode(true)} className={ACTION_BTN}>
                  <PencilSquareIcon className="h-3.5 w-3.5" /> Edit Branch
                </button>
              )}
            </div>
          </div>

          {/* Branch info fields */}
          <div className="grid grid-cols-2 gap-2 border-t border-gray-200 p-3 md:grid-cols-3 xl:grid-cols-6">
            <InfoField
              label="Email"
              value={branchDetails?.restaurant?.email}
              editMode={editMode}
              onChange={(v) => updateRestaurantField("email", v)}
            />
            <InfoField
              label="Phone"
              value={branchDetails?.restaurant?.phone}
              editMode={editMode}
              onChange={(v) => updateRestaurantField("phone", v)}
            />
            <InfoField
              label="Branch Address"
              value={branchDetails?.address}
              editMode={editMode}
              onChange={(v) => updateBranchField("address", v)}
            />

            {/* State — dropdown in edit mode */}
            <div>
              <p className={FIELD_LABEL}>State</p>
              {editMode ? (
                <select
                  value={branchDetails?.state || ""}
                  onChange={(e) => {
                    updateBranchField("state", e.target.value);
                    updateBranchField("city", "");
                  }}
                  className={INPUT_EDIT}
                >
                  <option value="">Select state</option>
                  {states.map((s) => (
                    <option key={s.isoCode} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              ) : (
                <p className={FIELD_VALUE}>{branchDetails?.state || "—"}</p>
              )}
            </div>

            {/* City — dropdown in edit mode */}
            <div>
              <p className={FIELD_LABEL}>City</p>
              {editMode ? (
                <select
                  value={branchDetails?.city || ""}
                  onChange={(e) => updateBranchField("city", e.target.value)}
                  disabled={!branchDetails?.state}
                  className={
                    INPUT_EDIT + " disabled:bg-gray-50 disabled:text-gray-400"
                  }
                >
                  <option value="">
                    {branchDetails?.state
                      ? "Select city"
                      : "Select state first"}
                  </option>
                  {cities.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              ) : (
                <p className={FIELD_VALUE}>{branchDetails?.city || "—"}</p>
              )}
            </div>

            <InfoField
              label="Pincode"
              value={branchDetails?.pincode}
              editMode={editMode}
              onChange={(v) => updateBranchField("pincode", v)}
            />
          </div>
        </div>

        {/* ── TABLES + STAFF ───────────────────────────────────────────── */}
        <div className="grid grid-cols-1 gap-2 xl:grid-cols-[360px_1fr]">
          {/* TABLES */}
          <CommonTable
            title="Tables"
            subtitle={`${tables.length} tables configured`}
            data={paginatedTables}
            page={tablesPager.page}
            totalPages={tablesPager.totalPages}
            onPageChange={tablesPager.setPage}
            pageSize={tablesPager.pageSize}
            onPageSizeChange={tablesPager.setPageSize}
            totalRows={tablesPager.total}
            rowNoun="tables"
            headerAction={
              editMode && (
                <button onClick={handleAddTable} className={ACTION_BTN}>
                  + Add Table
                </button>
              )
            }
            columns={[
              {
                header: "Table",
                key: "name",
                render: (t) =>
                  editMode ? (
                    <input
                      value={t.name}
                      onChange={(e) =>
                        updateTableField(t.id, "name", e.target.value)
                      }
                      placeholder="Table name"
                      autoFocus={t._isNew}
                      className={CELL_INPUT}
                    />
                  ) : (
                    <div>
                      <p className="text-[12px] font-semibold text-gray-900">
                        {t.name}
                      </p>
                      <p className="text-[10px] tabular-nums text-gray-400">
                        {isBlank(t.capacity) ? "—" : `${t.capacity} seats`}
                      </p>
                    </div>
                  ),
              },
              {
                header: "Capacity",
                key: "capacity",
                render: (t) =>
                  editMode ? (
                    <input
                      type="number"
                      {...nonNegative}
                      // `?? ""`, not `|| ""`: a table set to 0 covers is a
                      // real answer and used to render as an empty box.
                      value={inputValue(t.capacity)}
                      onChange={(e) =>
                        updateTableField(t.id, "capacity", e.target.value)
                      }
                      placeholder="4"
                      className={`${CELL_INPUT} w-16 text-center tabular-nums`}
                    />
                  ) : (
                    <span className="text-[12px] tabular-nums text-gray-600">
                      {isBlank(t.capacity) ? "—" : `${t.capacity} seats`}
                    </span>
                  ),
              },
              {
                header: "Status",
                key: "status",
                render: (t) => (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-700">
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${t.status === "OCCUPIED" ? "bg-red-600" : t.status === "RESERVED" ? "bg-amber-500" : "bg-emerald-600"}`}
                    />
                    {t.status || "AVAILABLE"}
                  </span>
                ),
              },
              ...(editMode
                ? [
                    {
                      header: "",
                      key: "actions",
                      render: (t: any) => (
                        <button
                          type="button"
                          onClick={() => handleDeleteTable(t.id)}
                          className="rounded-lg border border-gray-200 px-2 py-0.5 text-[10px] font-semibold text-[#b10000] transition hover:bg-gray-50"
                        >
                          Remove
                        </button>
                      ),
                    },
                  ]
                : []),
            ]}
          />

          {/* STAFF */}
          <Panel
            title="Staff"
            icon={UsersIcon}
            trailing={
              <div className="flex items-center gap-2">
                <span className="text-[11px] tabular-nums text-gray-500">
                  {staff.length} team members
                </span>
                {editMode && (
                  <button onClick={handleAddStaff} className={ACTION_BTN}>
                    + Add Staff
                  </button>
                )}
              </div>
            }
          >
            {/* ── VIEW MODE: compact table ── */}
            {!editMode &&
              (staff.length === 0 ? (
                <EmptyState title="No staff added yet" />
              ) : (
                <div className="overflow-x-auto">
                  <MobileTableCards>
                    <table className="min-w-full text-left">
                      <thead className="border-b border-gray-200 bg-gray-50">
                        <tr>
                          {[
                            "Name",
                            "Role",
                            "Dept",
                            "Shift",
                            "Phone",
                            "Salary",
                            "Login",
                          ].map((h) => (
                            <th
                              key={h}
                              className="px-3 py-2 text-[10px] font-bold uppercase tracking-wide text-gray-500"
                            >
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {staff.map((s: any) => (
                          <tr key={s.id} className="hover:bg-gray-50">
                            <td className="px-3 py-1.5">
                              <div className="flex items-center gap-2">
                                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#b10000] text-[10px] font-bold text-white">
                                  {s.name?.charAt(0)?.toUpperCase() || "?"}
                                </div>
                                <div className="min-w-0">
                                  <p className="max-w-[140px] truncate text-[12px] font-semibold text-gray-900">
                                    {s.name || "—"}
                                  </p>
                                  <p className="max-w-[140px] truncate text-[10px] text-gray-400">
                                    {s.email || ""}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-1.5 text-[11px] font-semibold text-gray-700">
                              {s.role || "—"}
                            </td>
                            <td className="px-3 py-1.5 text-[11px] text-gray-600">
                              {titleCase(s.department)}
                            </td>
                            <td className="px-3 py-1.5 text-[11px] text-gray-600">
                              {titleCase(s.shift)}
                            </td>
                            <td className="px-3 py-1.5 text-[11px] tabular-nums text-gray-600">
                              {s.phone || "—"}
                            </td>
                            {/* A zero salary is a figure, not a missing one —
                                `s.salary ? … : "—"` hid it behind an em dash. */}
                            <td className="px-3 py-1.5 text-[11px] font-semibold tabular-nums text-gray-700">
                              {rupees(s.salary)}
                            </td>
                            <td className="px-3 py-1.5">
                              <span className="inline-flex items-center gap-1 text-[11px] text-gray-600">
                                <span
                                  aria-hidden="true"
                                  className={`h-1.5 w-1.5 rounded-full ${s.hasLogin ? "bg-emerald-600" : "bg-gray-300"}`}
                                />
                                {s.hasLogin ? "Active" : "None"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </MobileTableCards>
                </div>
              ))}

            {/* ── EDIT MODE: cards with all fields ── */}
            {editMode && (
              <div className="max-h-[480px] space-y-2 overflow-y-auto p-2">
                {staff.length === 0 && (
                  <EmptyState title='No staff added yet — use "+ Add Staff" to add team members' />
                )}
                {staff.map((s: any) => (
                  <div key={s.id} className="border border-gray-200">
                    {/* Card header */}
                    <div className="flex items-center justify-between gap-2 border-b border-gray-200 bg-gray-50 px-3 py-1.5">
                      <div className="flex items-center gap-2">
                        <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#b10000] text-[10px] font-bold text-white">
                          {s.name?.charAt(0)?.toUpperCase() || "?"}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[12px] font-bold text-gray-900">
                            {s.name || "New Staff"}
                          </p>
                          <p className="text-[10px] text-gray-400">
                            {s.role || "STAFF"}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() =>
                          setStaff((prev) =>
                            prev.filter((x: any) => x.id !== s.id),
                          )
                        }
                        className="shrink-0 rounded-lg border border-gray-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-[#b10000] transition hover:bg-gray-50"
                      >
                        Remove
                      </button>
                    </div>
                    {/* Fields. This block only renders in edit mode, so the
                        per-field `editMode ? input : text` branches it used to
                        carry were unreachable. */}
                    <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3">
                      {[
                        {
                          key: "name",
                          label: "Full Name",
                          placeholder: "Enter name",
                        },
                        {
                          key: "email",
                          label: "Email",
                          placeholder: "Enter email",
                        },
                        {
                          key: "phone",
                          label: "Phone",
                          placeholder: "Enter phone",
                        },
                      ].map((f) => (
                        <div key={f.key}>
                          <p className={FIELD_LABEL}>{f.label}</p>
                          <input
                            value={(s as any)[f.key] || ""}
                            placeholder={f.placeholder}
                            onChange={(e) =>
                              updateStaffField(s.id, f.key, e.target.value)
                            }
                            className={CELL_INPUT}
                          />
                        </div>
                      ))}
                      {/* Role */}
                      <div>
                        <p className={FIELD_LABEL}>Role</p>
                        <select
                          value={s.role || "STAFF"}
                          onChange={(e) =>
                            updateStaffField(s.id, "role", e.target.value)
                          }
                          className={CELL_INPUT}
                        >
                          <option value="STAFF">Staff</option>
                          <option value="MANAGER">Manager</option>
                          <option value="CASHIER">Cashier</option>
                        </select>
                      </div>
                      {/* Department */}
                      <div>
                        <p className={FIELD_LABEL}>Department</p>
                        <select
                          value={s.department || ""}
                          onChange={(e) =>
                            updateStaffField(s.id, "department", e.target.value)
                          }
                          className={CELL_INPUT}
                        >
                          <option value="">Select</option>
                          {STAFF_DEPARTMENTS.map((d) => (
                            <option key={d} value={d}>
                              {d.charAt(0) + d.slice(1).toLowerCase()}
                            </option>
                          ))}
                        </select>
                      </div>
                      {/* Shift */}
                      <div>
                        <p className={FIELD_LABEL}>Shift</p>
                        <select
                          value={s.shift || ""}
                          onChange={(e) =>
                            updateStaffField(s.id, "shift", e.target.value)
                          }
                          className={CELL_INPUT}
                        >
                          <option value="">Select</option>
                          <option value="MORNING">Morning</option>
                          <option value="EVENING">Evening</option>
                          <option value="FULL_DAY">Full Day</option>
                        </select>
                      </div>
                      {/* Salary */}
                      <div>
                        <p className={FIELD_LABEL}>Salary</p>
                        <div className="relative">
                          <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-gray-400">
                            ₹
                          </span>
                          <input
                            type="number"
                            {...nonNegative}
                            value={inputValue(s.salary)}
                            placeholder="0"
                            onChange={(e) =>
                              updateStaffField(s.id, "salary", e.target.value)
                            }
                            className={`${CELL_INPUT} pl-5 tabular-nums`}
                          />
                        </div>
                      </div>
                      {/* Joining Date */}
                      <div>
                        <p className={FIELD_LABEL}>Joining Date</p>
                        <input
                          type="date"
                          value={
                            s.joiningDate
                              ? String(s.joiningDate).slice(0, 10)
                              : ""
                          }
                          onChange={(e) =>
                            updateStaffField(s.id, "joiningDate", e.target.value)
                          }
                          className={CELL_INPUT}
                        />
                      </div>
                      {/* Login Access */}
                      <div className="sm:col-span-2 xl:col-span-3">
                        <p className={FIELD_LABEL}>Login Access</p>
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="flex cursor-pointer items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={s.hasLogin || false}
                              onChange={(e) =>
                                updateStaffField(
                                  s.id,
                                  "hasLogin",
                                  e.target.checked,
                                )
                              }
                              className="h-3.5 w-3.5 rounded border-gray-300 text-red-500"
                            />
                            <span className="text-[12px] font-medium text-gray-700">
                              Enable login access
                            </span>
                          </label>
                          {s.hasLogin && (
                            <input
                              type="text"
                              value={s.password || ""}
                              placeholder="Password (leave blank to keep)"
                              onChange={(e) =>
                                updateStaffField(
                                  s.id,
                                  "password",
                                  e.target.value,
                                )
                              }
                              className={`${CELL_INPUT} w-52`}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>

        {/* ── BILLING SETTINGS ─────────────────────────────────────────── */}
        <Panel
          title="Billing Settings"
          icon={CreditCardIcon}
          trailing={
            !editMode && (
              <button
                onClick={() => setEditMode(true)}
                className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-gray-700 transition hover:bg-gray-50"
              >
                <PencilSquareIcon className="h-3.5 w-3.5" /> Edit
              </button>
            )
          }
          bodyClass="grid grid-cols-1 gap-2 p-3 xl:grid-cols-3"
        >
          {/* Billing Modules */}
          <div>
            <p className={SECTION_LABEL}>Billing Modules</p>
            <div className={ROW_LIST}>
              {BILLING_MODULES.map((mod) => (
                <ToggleRow
                  key={mod}
                  label={mod}
                  tone="red"
                  on={(billing.billingTypes || []).includes(mod)}
                  disabled={!editMode}
                  onToggle={() => toggleBillingArray("billingTypes", mod)}
                />
              ))}
            </div>
          </div>

          {/* Tax & Charges + Preferences */}
          <div className="space-y-2">
            <div>
              <p className={SECTION_LABEL}>Tax &amp; Charges</p>
              <div className={`${ROW_LIST} p-3`}>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { key: "gstPercentage", label: "GST Percentage" },
                      { key: "serviceCharge", label: "Service Charge" },
                    ] as const
                  ).map(({ key, label }) => (
                    <div key={key}>
                      {/* htmlFor only where there is a control to point at —
                          view mode renders the value as text. */}
                      <label
                        className={`block ${FIELD_LABEL}`}
                        htmlFor={editMode ? key : undefined}
                      >
                        {label}
                      </label>
                      {editMode ? (
                        <div className="relative">
                          <input
                            id={key}
                            type="number"
                            {...nonNegative}
                            // `?? ""`: a branch that deliberately charges 0%
                            // used to see an empty box reading "unconfigured".
                            value={inputValue(billing[key])}
                            placeholder="0"
                            onChange={(e) =>
                              updateBillingField(key, e.target.value)
                            }
                            className={`${INPUT_EDIT} pr-6 tabular-nums`}
                          />
                          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-gray-400">
                            %
                          </span>
                        </div>
                      ) : (
                        // Text, for the same reason InfoField is: these were
                        // `readOnly` inputs announced as editable textboxes.
                        <p className={`${FIELD_VALUE} tabular-nums`}>
                          {isBlank(billing[key]) ? "—" : `${billing[key]}%`}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <p className={SECTION_LABEL}>Preferences</p>
              <div className={ROW_LIST}>
                {PREFERENCES.map(({ key, label, sub }) => (
                  <ToggleRow
                    key={key}
                    label={label}
                    sub={sub}
                    tone="emerald"
                    on={billing[key] ?? false}
                    disabled={!editMode}
                    onToggle={() => updateBillingField(key, !billing[key])}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Payment Methods */}
          <div>
            <p className={SECTION_LABEL}>Payment Methods</p>
            <div className={ROW_LIST}>
              {ALL_PAYMENT_METHODS.map((m) => {
                const active = (billing.paymentMethods || []).includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    role="checkbox"
                    aria-checked={active}
                    disabled={!editMode}
                    onClick={() => toggleBillingArray("paymentMethods", m)}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left transition disabled:cursor-default ${editMode ? "hover:bg-gray-50" : ""}`}
                  >
                    <span
                      className={`text-[12px] font-semibold ${active ? "text-[#b10000]" : "text-gray-600"}`}
                    >
                      {m}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center border bg-white ${active ? "border-[#b10000]" : "border-gray-300"}`}
                    >
                      {active && (
                        <CheckIcon className="h-2.5 w-2.5 text-[#b10000]" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </Panel>
      </div>
    </main>
  );
}
