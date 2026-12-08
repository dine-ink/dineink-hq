import { useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { useAppSelector } from "@/store";
import {
  useGetUpiConfigQuery,
  useGetUpiQrQuery,
  useSaveUpiConfigMutation,
} from "@/store/api/bankingApi";
import { Button, Dialog, FormField, Input, Alert, EmptyState, LoadingOverlay, useDisclosure } from "@/design";
import { QrCodeIcon, PencilIcon, CheckIcon, ClipboardDocumentIcon } from "@heroicons/react/24/outline";
import type { UpiConfig, UpiQrData } from "./types";
import { Panel } from "@/components/common/dashboardUi";

interface UpiForm {
  upiId: string;
  displayName: string;
}

export default function UpiTab() {
  const { user } = useAppSelector((s) => s.auth);
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState<UpiForm>({ upiId: "", displayName: "" });

  const editDialog = useDisclosure();

  const branchId = selectedBranch?.id;

  const scope = {
    restaurantId: user?.restaurantId as number,
    branchId: branchId as number,
  };
  const noScope = !user?.restaurantId || !branchId;

  // The slice types its payloads `any`, so the shapes are named here instead
  // — the endpoints are shared and their callers disagree about what they
  // want back, but this screen knows exactly what it is rendering.
  const { data, isFetching: loading } = useGetUpiConfigQuery(scope, {
    skip: noScope,
  });
  const config: UpiConfig | null = data ?? null;

  /**
   * The QR is only asked for once a UPI id exists, which was a second effect
   * watching `config?.upiId`; it is a skip now.
   *
   * Both share the Upi tag, so saving new details invalidates the code drawn
   * from the old ones. Before, the page kept showing a QR pointing at the
   * previous UPI id until it was reloaded — a bad way to be paid.
   */
  const {
    data: qrData,
    isFetching: qrLoading,
    isError: qrError,
  } = useGetUpiQrQuery(scope, { skip: noScope || !config?.upiId });
  const qr: UpiQrData | null = qrData ?? null;

  const qrPrompt = qrError
    ? "Could not load the QR code. Please try again."
    : !config?.upiId
      ? "No UPI ID configured yet."
      : null;

  const [saveUpiConfig] = useSaveUpiConfigMutation();

  const openEdit = () => {
    setForm({ upiId: config?.upiId || "", displayName: config?.displayName || "" });
    setFormError(null);
    editDialog.open();
  };

  const handleSave = async () => {
    if (!form.upiId.trim() || !form.displayName.trim()) {
      setFormError("Both UPI ID and display name are required.");
      return;
    }
    if (!branchId) {
      setFormError("Select a branch first.");
      return;
    }
    try {
      setSaving(true);
      setFormError(null);
      await saveUpiConfig({
        branchId,
        upiId: form.upiId.trim(),
        displayName: form.displayName.trim(),
      }).unwrap();
      editDialog.close();
    } catch {
      setFormError("Failed to save UPI details. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  if (!branchId) {
    return <EmptyState title="Select a branch" description="Choose a branch from the top bar to view or configure its UPI details." />;
  }

  if (loading) return <LoadingOverlay label="Loading UPI configuration..." />;

  return (
    <div className="flex flex-col gap-2">
      {!config?.upiId ? (
        <Panel
          title={`UPI configuration — ${selectedBranch?.name ?? ""}`}
          trailing={
            <Button size="sm" variant="outline" leftIcon={<PencilIcon className="h-3.5 w-3.5" />} onClick={openEdit}>
              Configure UPI
            </Button>
          }
        >
          <EmptyState
            icon={QrCodeIcon}
            title="No UPI ID configured for this branch"
            description="Configure a UPI ID to generate a scannable QR code customers can use to pay directly via their own UPI app."
            action={{ label: "Configure UPI", onClick: openEdit }}
          />
        </Panel>
      ) : (
        <Panel
          title={`UPI configuration — ${selectedBranch?.name ?? ""}`}
          trailing={
            <Button size="sm" variant="outline" leftIcon={<PencilIcon className="h-3.5 w-3.5" />} onClick={openEdit}>
              Edit
            </Button>
          }
        >
          {qrLoading ? (
            <LoadingOverlay label="Generating QR code..." className="min-h-[220px]" />
          ) : qrPrompt ? (
            <div className="p-3">
              <Alert variant="warning" title="QR code unavailable">
                {qrPrompt} Use the "Configure UPI" button above to set a UPI ID first.
              </Alert>
            </div>
          ) : qr ? (
            /* QR beside its details rather than centred alone in a full-width
               card. The old layout put a 224px square in the middle of a
               1,900px panel and left the rest blank. */
            <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-[192px_minmax(0,1fr)]">
              <img
                src={qr.qrCodeDataUrl}
                alt={`UPI QR code for ${qr.displayName}`}
                className="h-48 w-48 border border-gray-200 object-contain"
              />
              <div className="min-w-0 divide-y divide-gray-100 border border-gray-200">
                <div className="px-3 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">UPI ID</p>
                  <div className="flex items-center gap-2">
                    <p className="min-w-0 flex-1 truncate font-mono text-[15px] font-bold text-gray-900">{qr.upiId}</p>
                    <CopyButton value={qr.upiId} />
                  </div>
                </div>
                <div className="px-3 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Display name</p>
                  <p className="truncate text-[13px] text-gray-800">{qr.displayName}</p>
                  <p className="text-[10px] text-gray-400">What customers see in their UPI app</p>
                </div>
                <p className="px-3 py-2 text-[10px] leading-relaxed text-gray-400">
                  A static UPI-intent QR code — scanning it opens the customer's own UPI app to pay your bank directly.
                  No payment gateway is involved, and there is no live collection tracking beyond what the customer's
                  own bank or UPI app shows them.
                </p>
              </div>
            </div>
          ) : null}
        </Panel>
      )}

      <EditUpiDialog open={editDialog.isOpen} onClose={editDialog.close} form={form} setForm={setForm} saving={saving} formError={formError} onSave={handleSave} />
    </div>
  );
}

/**
 * The UPI ID exists to be typed into other systems, so it gets a copy control
 * rather than only being displayed. `writeText` rejects outright without a
 * secure context or clipboard permission, so a failure leaves the label alone
 * instead of claiming a copy that never happened.
 */
function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy UPI ID ${value}`}
      className="inline-flex shrink-0 items-center gap-1 border border-gray-200 px-1.5 py-0.5 text-[10px] font-semibold text-gray-600 transition hover:bg-gray-50"
    >
      {copied ? <CheckIcon className="h-3 w-3 text-emerald-600" /> : <ClipboardDocumentIcon className="h-3 w-3" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

interface EditUpiDialogProps {
  open: boolean;
  onClose: () => void;
  form: UpiForm;
  setForm: Dispatch<SetStateAction<UpiForm>>;
  saving: boolean;
  formError: string | null;
  onSave: () => void;
}

function EditUpiDialog({ open, onClose, form, setForm, saving, formError, onSave }: EditUpiDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Configure UPI"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button size="sm" onClick={onSave} loading={saving}>
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {formError && <Alert variant="danger">{formError}</Alert>}
        <FormField label="UPI ID" required helperText="e.g. restaurantname@upi">
          <Input value={form.upiId} onChange={(e) => setForm((f) => ({ ...f, upiId: e.target.value }))} placeholder="restaurant@bankupi" />
        </FormField>
        <FormField label="Display Name" required helperText="Shown to customers in their UPI app">
          <Input
            value={form.displayName}
            onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
            placeholder="e.g. Dine Ink Restaurant"
          />
        </FormField>
      </div>
    </Dialog>
  );
}
