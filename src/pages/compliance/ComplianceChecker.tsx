import { useRef, useState } from "react";
import { useAppSelector } from "@/store";
import { errorMessage as messageFrom } from "@/utils/apiRequest";
import {
  useCreateComplianceRecordMutation,
  useDeleteComplianceRecordMutation,
  useGetComplianceRecordsQuery,
  useGetComplianceSummaryQuery,
  useUpdateComplianceRecordMutation,
  useUploadComplianceDocumentMutation,
  type ComplianceRecord,
  BUILT_IN_TYPES,
  type BuiltInComplianceType,
  type ComplianceStatus,
  type ComplianceSummary,
  type ComplianceType,
} from "@/store/api/complianceApi";
import {
  ShieldCheckIcon,
  FireIcon,
  BugAntIcon,
  DocumentTextIcon,
  PlusIcon,
  PencilSquareIcon,
  TrashIcon,
  ArrowPathIcon,
  ArrowUpTrayIcon,
  PaperClipIcon,
} from "@heroicons/react/24/outline";
import { Panel } from "@/components/common/dashboardUi";
import {
  PageContainer,
  PageHeader,
  MetricCard,
  LoadingOverlay,
  EmptyState,
  Alert,
  Card,
  SectionHeader,
  Button,
  IconButton,
  Dialog,
  DeleteDialog,
  FormSection,
  FormField,
  Input,
  Select,
  Textarea,
  type MetricStatus,
} from "@/design";

const API_URL = import.meta.env.VITE_API_URL;

// The record/summary types now live with the endpoints that return them, in
// store/api/complianceApi — the same place the backend's own module boundary
// puts them.

interface TypeMeta {
  label: string;
  description: string;
  icon: typeof ShieldCheckIcon;
  dateLabel: "expiryDate" | "nextDueDate";
}

const BUILT_IN_META: Record<BuiltInComplianceType, TypeMeta> = {
  FSSAI: {
    label: "FSSAI License",
    description: "Food safety license — required to legally operate the branch",
    icon: ShieldCheckIcon,
    dateLabel: "expiryDate",
  },
  FIRE_SAFETY: {
    label: "Fire Safety Certificate",
    description: "No-objection certificate from the local fire department",
    icon: FireIcon,
    dateLabel: "expiryDate",
  },
  PEST_CONTROL: {
    label: "Pest Control Schedule",
    description: "Scheduled pest control treatment and certification",
    icon: BugAntIcon,
    dateLabel: "expiryDate",
  },
  GST_FILING: {
    label: "GST Filing",
    description: "GST return filing due dates and status",
    icon: DocumentTextIcon,
    dateLabel: "nextDueDate",
  },
};

/**
 * What a category looks like when the app has never heard of it.
 *
 * A custom category is just the string an owner typed, so its own name is the
 * label and there is nothing else to know about it. Expiry-dated, because every
 * built-in except GST filing is, and a licence someone adds by hand is far more
 * likely to have an expiry than a recurring statutory due date — GST_FILING's
 * rolling due date is computed on the server and cannot be conferred on a
 * category the server does not know.
 */
const customMeta = (type: string): TypeMeta => ({
  label: type,
  description: "Added for this branch",
  icon: DocumentTextIcon,
  dateLabel: "expiryDate",
});

const isBuiltIn = (type: string): type is BuiltInComplianceType =>
  Object.prototype.hasOwnProperty.call(BUILT_IN_META, type);

const metaFor = (type: string): TypeMeta =>
  isBuiltIn(type) ? BUILT_IN_META[type] : customMeta(type);

/*
 * Status as a dot plus coloured text. A filled chip on every row turned the
 * four sections into blocks of colour, and on this page most rows are Valid —
 * so the loudest thing on screen was the state that needs no attention.
 */
const STATUS_DOT: Record<ComplianceStatus, string> = {
  VALID: "bg-emerald-600",
  EXPIRING_SOON: "bg-amber-500",
  EXPIRED: "bg-red-600",
  DUE: "bg-blue-600",
};

const STATUS_TEXT: Record<ComplianceStatus, string> = {
  VALID: "text-emerald-700",
  EXPIRING_SOON: "text-amber-700",
  EXPIRED: "text-red-600",
  DUE: "text-blue-700",
};

const STATUS_LABEL: Record<ComplianceStatus, string> = {
  VALID: "Valid",
  EXPIRING_SOON: "Expiring Soon",
  EXPIRED: "Expired",
  DUE: "Due",
};

function formatDate(value: string | null) {
  if (!value) return "—";
  // Guarded on the parse, not with a try/catch: `new Date("nonsense")` does not
  // throw, and `toLocaleDateString` on it returns the literal string "Invalid
  // Date". The catch that used to sit here could never fire.
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function toDateInputValue(value: string | null) {
  if (!value) return "";
  return value.slice(0, 10);
}

// The upload button constructs an absolute URL the same way Settings.tsx
// builds the restaurant logo's <img src> — API_URL with any trailing slash
// stripped, joined directly with the server-relative documentUrl path.
function resolveDocumentUrl(documentUrl: string | null) {
  if (!documentUrl) return null;
  if (/^https?:\/\//i.test(documentUrl)) return documentUrl;
  return `${API_URL.replace(/\/$/, "")}${documentUrl}`;
}

interface RecordFormState {
  type: ComplianceType;
  licenseNumber: string;
  issueDate: string;
  expiryDate: string;
  nextDueDate: string;
  notes: string;
}

function blankForm(type: ComplianceType): RecordFormState {
  return { type, licenseNumber: "", issueDate: "", expiryDate: "", nextDueDate: "", notes: "" };
}

export default function ComplianceChecker() {
  const { user } = useAppSelector((s) => s.auth);
  const { selectedBranch } = useAppSelector((s) => s.branch);

  const scope = {
    restaurantId: user?.restaurantId as number,
    branchId: selectedBranch?.id as number,
  };
  const canQuery = Boolean(user?.restaurantId && selectedBranch?.id);

  const recordsQuery = useGetComplianceRecordsQuery(scope, { skip: !canQuery });
  const summaryQuery = useGetComplianceSummaryQuery(scope, { skip: !canQuery });

  const records = recordsQuery.data ?? [];
  const summary = summaryQuery.data ?? null;
  const loading = recordsQuery.isFetching || summaryQuery.isFetching;

  const [createRecord] = useCreateComplianceRecordMutation();
  const [updateRecord] = useUpdateComplianceRecordMutation();
  const [deleteRecord] = useDeleteComplianceRecordMutation();
  const [uploadDocument] = useUploadComplianceDocumentMutation();

  // Load failures come from the queries; write failures are set here. Kept as
  // one banner because they render in the same place and only one is ever
  // relevant at a time.
  const [writeError, setWriteError] = useState("");
  const [notice, setNotice] = useState("");
  const error =
    writeError ||
    (recordsQuery.isError || summaryQuery.isError ? "Failed to load compliance data" : "");
  const setError = setWriteError;

  const [formModal, setFormModal] = useState<{
    open: boolean;
    editing: ComplianceRecord | null;
    type: ComplianceType;
    pickType: boolean;
  }>({ open: false, editing: null, type: "FSSAI", pickType: false });
  const [form, setForm] = useState<RecordFormState>(blankForm("FSSAI"));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<ComplianceRecord | null>(null);

  // The "+ New category…" branch of the type select.
  const [creatingType, setCreatingType] = useState(false);
  const [newTypeName, setNewTypeName] = useState("");

  const [renewingId, setRenewingId] = useState<number | null>(null);
  const [uploadingId, setUploadingId] = useState<number | null>(null);
  const fileInputs = useRef<Record<number, HTMLInputElement | null>>({});
  const recordsByType = (type: ComplianceType) => records.filter((r) => r.type === type);

  /**
   * The sections to draw: the four built-ins, then any other category this
   * branch has recorded, in first-seen order.
   *
   * There is no category table. A category exists because a record carries its
   * name — so creating one is creating the first record of it, and a category
   * nobody uses stops appearing on its own. That also closes a gap predating
   * custom types: the page drew a fixed four panels and filtered records into
   * them, so a record of any other type was counted in the KPI tiles at the top
   * and shown in no panel at all.
   */
  const customTypes: ComplianceType[] = Array.from(new Set(records.map((r) => r.type))).filter(
    (t) => !isBuiltIn(t),
  );
  const visibleTypes: ComplianceType[] = [...BUILT_IN_TYPES, ...customTypes];

  /**
   * `pickType` marks the page-level entry, where no section chose the category
   * — the dialog then titles itself generically rather than claiming to be
   * adding the built-in that happens to be first in the list.
   */
  /** Adds a record to a category that already exists. The category is fixed. */
  const openAddModal = (type: ComplianceType) => {
    setForm(blankForm(type));
    setFormError("");
    setCreatingType(false);
    setNewTypeName("");
    setFormModal({ open: true, editing: null, type, pickType: false });
  };

  /**
   * Creates a new category, and its first record in the same breath.
   *
   * The two are one action because a category is not stored anywhere on its
   * own — it exists because a record carries its name (see `visibleTypes`). An
   * empty category would have nowhere to live and would vanish on reload, so
   * rather than offer a name field that silently forgets, this asks for the
   * first licence at the same time. In practice that is the moment you have
   * one: you make a category because a document arrived that needs filing.
   */
  const openNewCategoryModal = () => {
    setForm(blankForm(""));
    setFormError("");
    setCreatingType(true);
    setNewTypeName("");
    setFormModal({ open: true, editing: null, type: "", pickType: true });
  };

  const openEditModal = (record: ComplianceRecord) => {
    setForm({
      type: record.type,
      licenseNumber: record.licenseNumber || "",
      issueDate: toDateInputValue(record.issueDate),
      expiryDate: toDateInputValue(record.expiryDate),
      nextDueDate: toDateInputValue(record.nextDueDate),
      notes: record.notes || "",
    });
    setFormError("");
    setCreatingType(false);
    setNewTypeName("");
    setFormModal({ open: true, editing: record, type: record.type, pickType: false });
  };

  const closeFormModal = () => {
    if (saving) return;
    setFormModal({ open: false, editing: null, type: "FSSAI", pickType: false });
  };

  const submitForm = async () => {
    if (!selectedBranch?.id) return;

    /*
     * Resolving the category when a new one is being typed.
     *
     * Matching case-insensitively against what already exists is the whole
     * defence against a list that fills up with "Trade Licence", "Trade
     * License" and "trade licence" as three separate sections — there is no
     * category table to enforce uniqueness, so this is the only place it can
     * happen. An exact match reuses the existing spelling rather than adding a
     * near-duplicate.
     */
    let type = form.type;
    if (creatingType) {
      const name = newTypeName.trim();
      if (!name) {
        setFormError("Give the new category a name.");
        return;
      }
      const existing = [...BUILT_IN_TYPES, ...customTypes].find(
        (t) => t.toLowerCase() === name.toLowerCase() || metaFor(t).label.toLowerCase() === name.toLowerCase(),
      );
      if (existing) {
        // Not an error — they asked for a category that is already there, so
        // file it under the one that exists.
        type = existing;
      } else {
        type = name;
      }
    }

    setFormError("");
    setSaving(true);
    try {
      const body = {
        branchId: selectedBranch.id,
        type,
        licenseNumber: form.licenseNumber.trim() || null,
        issueDate: form.issueDate || null,
        expiryDate: form.expiryDate || null,
        nextDueDate: form.nextDueDate || null,
        notes: form.notes.trim() || null,
      };
      if (formModal.editing) {
        await updateRecord({ id: formModal.editing.id, ...body }).unwrap();
      } else {
        await createRecord(body).unwrap();
      }
      // No fetchAll(): the mutation invalidates both the record list and the
      // summary, and the counts at the top of the page are derived from exactly
      // the rows this just changed.
      setFormModal({ open: false, editing: null, type: "FSSAI", pickType: false });
    } catch (err) {
      setFormError(messageFrom(err, "Failed to save record"));
    } finally {
      setSaving(false);
    }
  };

  const markRenewed = async (record: ComplianceRecord) => {
    setRenewingId(record.id);
    setError("");
    setNotice("");
    try {
      await updateRecord({ id: record.id, lastRenewedDate: new Date().toISOString() }).unwrap();
      /*
       * Only a GST filing rolls itself forward — the server recomputes its next
       * due date from the renewal. A licence or certificate is dated by whoever
       * issued it, so recording the renewal cannot move `expiryDate`, and the
       * row stays Expired with a "Last renewed: today" beside it. That reads as
       * a button that did nothing, so it now says what is still outstanding.
       */
      if (metaFor(record.type).dateLabel === "expiryDate") {
        setNotice(
          `Renewal recorded for ${record.licenseNumber || metaFor(record.type).label}. Edit the record to set the new expiry date — the status will not change until you do.`,
        );
      }
    } catch (err) {
      setError(messageFrom(err, "Failed to record that renewal"));
    } finally {
      setRenewingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setError("");
    try {
      await deleteRecord({ id: deleteTarget.id }).unwrap();
      setDeleteTarget(null);
    } catch (err) {
      setError(messageFrom(err, "Failed to delete that compliance record"));
    }
  };

  const handleUpload = async (record: ComplianceRecord, file: File) => {
    setUploadingId(record.id);
    setError("");
    const fd = new FormData();
    fd.append("document", file);

    // Kept as two steps rather than one combined mutation, because they fail
    // for different reasons and the remedies differ: a failed upload is worth
    // retrying, a failed attach is not — the file is already stored.
    let uploaded: { documentUrl: string } | null;
    try {
      uploaded = await uploadDocument(fd).unwrap();
    } catch (err) {
      setError(messageFrom(err, "Failed to upload that document"));
      setUploadingId(null);
      return;
    }

    try {
      if (!uploaded?.documentUrl) throw new Error("The upload returned no file location");
      await updateRecord({ id: record.id, documentUrl: uploaded.documentUrl }).unwrap();
    } catch (err) {
      setError(messageFrom(err, "Uploaded, but couldn't attach it to this record"));
    } finally {
      setUploadingId(null);
    }
  };

  const kpis: { label: string; key: keyof ComplianceSummary; status: MetricStatus }[] = [
    { label: "Valid", key: "valid", status: "success" },
    { label: "Expiring Soon", key: "expiringSoon", status: "warning" },
    { label: "Expired", key: "expired", status: "danger" },
    { label: "Due", key: "due", status: "info" },
  ];

  if (loading && records.length === 0 && !summary) {
    return <LoadingOverlay label="Loading compliance data..." />;
  }

  return (
    <PageContainer>
      <PageHeader
        icon={<ShieldCheckIcon className="h-5 w-5 text-white" />}
        title="Compliance Checker"
        subtitle="Track licences, certificates and filing due-dates for this branch"
        actions={
          selectedBranch?.id ? (
            /*
              One job per button. This one makes a category; a section's own
              Add puts a record inside the category it belongs to. Creating a
              category used to mean opening "Add" under FSSAI and changing a
              dropdown, which is not a thing anyone would find.
            */
            <Button
              variant="primary"
              size="sm"
              leftIcon={<PlusIcon className="h-3.5 w-3.5" />}
              onClick={openNewCategoryModal}
            >
              New Category
            </Button>
          ) : undefined
        }
      />

      {error && <Alert variant="danger">{error}</Alert>}
      {notice && (
        <Alert variant="info" onDismiss={() => setNotice("")}>
          {notice}
        </Alert>
      )}

      {!selectedBranch?.id ? (
        <EmptyState title="No branch selected" description="Select a branch to view its compliance status." />
      ) : (
        <>
          {/* KPI row.

              `summary?.[k.key] ?? 0` read zero across all four whenever the
              summary had not arrived or its query failed — on a compliance
              screen, four zeros say "nothing expired, nothing due", which is
              the most reassuring possible reading of no data at all. A count of
              nought is only shown when the server actually sent one. */}
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
            {kpis.map((k) => (
              <MetricCard
                key={k.key}
                label={k.label}
                value={summary ? summary[k.key] : "—"}
                sub={summary ? undefined : "not loaded"}
                status={summary && summary[k.key] > 0 ? k.status : "neutral"}
              />
            ))}
          </div>

          {/* One section per compliance type */}
          <div className="grid grid-cols-1 items-start gap-2 xl:grid-cols-2">
            {visibleTypes.map((type) => {
              const meta = metaFor(type);
              const typeRecords = recordsByType(type);
              return (
                <Panel
                  key={type}
                  title={meta.label}
                  icon={meta.icon}
                  trailing={
                    <div className="flex items-center gap-2">
                      <span className="hidden text-[10px] text-gray-500 2xl:inline">
                        {meta.description}
                      </span>
                      <Button size="sm" variant="outline" leftIcon={<PlusIcon className="h-3.5 w-3.5" />} onClick={() => openAddModal(type)}>
                        Add
                      </Button>
                    </div>
                  }
                >
                  <div className="divide-y divide-gray-100">
                    {typeRecords.length === 0 ? (
                      <p className="px-3 py-3 text-[11px] text-gray-400">
                        No {meta.label.toLowerCase()} on file yet — use Add to start tracking it.
                      </p>
                    ) : (
                      typeRecords.map((record) => {
                        const dateValue = meta.dateLabel === "nextDueDate" ? record.nextDueDate : record.expiryDate;
                        const docUrl = resolveDocumentUrl(record.documentUrl);
                        return (
                          <div key={record.id} className="px-3 py-2">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <p className="text-[12px] font-bold text-gray-900">{record.licenseNumber || "No number on file"}</p>
                                  <span className={`flex items-center gap-1.5 text-[11px] font-semibold ${STATUS_TEXT[record.status]}`}>
                                    <span className={`h-2 w-2 shrink-0 ${STATUS_DOT[record.status]}`} aria-hidden="true" />
                                    {STATUS_LABEL[record.status]}
                                  </span>
                                </div>
                                <div className="mt-0.5 flex flex-wrap gap-3 text-[11px] tabular-nums text-gray-500">
                                  <span>Issued: {formatDate(record.issueDate)}</span>
                                  <span>{meta.dateLabel === "nextDueDate" ? "Next Due" : "Expiry"}: {formatDate(dateValue)}</span>
                                  {record.lastRenewedDate && <span>Last renewed: {formatDate(record.lastRenewedDate)}</span>}
                                </div>
                                {record.notes && <p className="mt-1 text-[11px] text-gray-500">{record.notes}</p>}
                                {docUrl ? (
                                  <a
                                    href={docUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-primary-600 hover:underline"
                                  >
                                    <PaperClipIcon className="h-3.5 w-3.5" /> View document
                                  </a>
                                ) : (
                                  <p className="mt-1.5 text-[11px] text-gray-400">No document uploaded</p>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <IconButton
                                  aria-label="Edit record"
                                  icon={<PencilSquareIcon className="h-3.5 w-3.5" />}
                                  onClick={() => openEditModal(record)}
                                />
                                <IconButton
                                  aria-label="Mark renewed"
                                  icon={<ArrowPathIcon className="h-3.5 w-3.5" />}
                                  onClick={() => markRenewed(record)}
                                  disabled={renewingId === record.id}
                                />
                                <IconButton
                                  aria-label="Upload document"
                                  icon={<ArrowUpTrayIcon className="h-3.5 w-3.5" />}
                                  onClick={() => fileInputs.current[record.id]?.click()}
                                  disabled={uploadingId === record.id}
                                />
                                <input
                                  ref={(el) => {
                                    fileInputs.current[record.id] = el;
                                  }}
                                  type="file"
                                  accept="image/*,application/pdf"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) handleUpload(record, file);
                                    e.target.value = "";
                                  }}
                                />
                                <IconButton
                                  aria-label="Delete record"
                                  variant="danger"
                                  icon={<TrashIcon className="h-3.5 w-3.5" />}
                                  onClick={() => setDeleteTarget(record)}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </Panel>
              );
            })}
          </div>
        </>
      )}

      {/* Add / Edit dialog */}
      <Dialog
        open={formModal.open}
        onClose={closeFormModal}
        title={
          formModal.editing
            ? `Edit ${metaFor(formModal.type).label}`
            : formModal.pickType
              ? "New Category"
              : `Add ${metaFor(formModal.type).label}`
        }
        footer={
          <>
            <Button variant="outline" size="sm" onClick={closeFormModal} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={submitForm} loading={saving}>
              Save
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {formError && <div className="rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-[11px] text-danger-700">{formError}</div>}
          <FormSection>
            {/*
              Three states, because the three ways in mean different things:

              - New Category — a name to type. There is no dropdown, because
                picking an existing category is not what this button is for.
              - Adding into a section — the category came with the button, so
                it is shown and not editable.
              - Editing — a record filed in the wrong place must be movable.
                This select used to be `disabled` in every case, which made
                that impossible.
            */}
            {creatingType ? (
              <FormField
                label="Category Name"
                required
                helperText="Becomes a new section on this page, with this record inside it."
              >
                <Input
                  value={newTypeName}
                  onChange={(e) => setNewTypeName(e.target.value)}
                  placeholder="e.g. Trade Licence"
                  maxLength={40}
                  autoFocus
                />
              </FormField>
            ) : formModal.editing ? (
              <FormField label="Compliance Type" required helperText="Moving this record files it under another category.">
                <Select
                  value={form.type}
                  onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
                >
                  <optgroup label="Standard">
                    {BUILT_IN_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {metaFor(t).label}
                      </option>
                    ))}
                  </optgroup>
                  {customTypes.length > 0 && (
                    <optgroup label="Added by you">
                      {customTypes.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </Select>
              </FormField>
            ) : (
              <FormField label="Compliance Type">
                <Input value={metaFor(form.type).label} disabled />
              </FormField>
            )}
            <FormField label="License / Certificate Number">
              <Input
                value={form.licenseNumber}
                onChange={(e) => setForm((f) => ({ ...f, licenseNumber: e.target.value }))}
                placeholder="e.g. 12345678901234"
              />
            </FormField>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Issue Date">
                <Input type="date" value={form.issueDate} onChange={(e) => setForm((f) => ({ ...f, issueDate: e.target.value }))} />
              </FormField>
              {metaFor(form.type).dateLabel === "nextDueDate" ? (
                <FormField label="Next Due Date">
                  <Input
                    type="date"
                    value={form.nextDueDate}
                    onChange={(e) => setForm((f) => ({ ...f, nextDueDate: e.target.value }))}
                  />
                </FormField>
              ) : (
                <FormField label="Expiry Date">
                  <Input
                    type="date"
                    value={form.expiryDate}
                    onChange={(e) => setForm((f) => ({ ...f, expiryDate: e.target.value }))}
                  />
                </FormField>
              )}
            </div>
            <FormField label="Notes">
              <Textarea
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Any additional notes..."
              />
            </FormField>
          </FormSection>
        </div>
      </Dialog>

      {/* Delete confirmation */}
      <DeleteDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        itemLabel={deleteTarget ? `this ${metaFor(deleteTarget.type).label.toLowerCase()} record` : "this record"}
      />
    </PageContainer>
  );
}
