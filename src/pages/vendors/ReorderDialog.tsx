import { useEffect, useState } from "react";
import { Dialog as HeadlessDialog, DialogTitle } from "@headlessui/react";
import {
  useGetVendorIngredientsQuery,
  useReorderFromVendorMutation,
} from "@/store/api/vendorsApi";
import { XMarkIcon, ArrowPathIcon } from "@heroicons/react/24/outline";

interface ReorderIngredient {
  id: number;
  name: string;
  unit?: string | null;
}

interface ReorderVendor {
  id: number;
  name: string;
  phone?: string | null;
  email?: string | null;
}

interface ReorderDialogProps {
  open: boolean;
  vendor: ReorderVendor | null;
  branchId?: number | null;
  onClose: () => void;
}

// Small dialog for the "Reorder via WhatsApp/Email" action on a vendor row.
// Reuses the same "ingredients supplied by vendor" endpoint the vendor
// detail drill-down already calls (GET
// /api/ingredients/vendors/:vendorId/ingredients) instead of fetching a new
// data source, then posts the selected ingredient ids + channel to the
// reorder endpoint. Mirrors Vendors.tsx's modals — which are now Headless UI
// Dialogs, for the role, aria-modal, Escape and focus trap a bare pair of divs
// never had, and deliberately without a <DialogPanel> so a stray backdrop
// click cannot discard a part-made selection. See the note in Vendors.tsx.
// apiUrl and token used to be props, passed in purely so this dialog could
// build its own requests. Both queries take their auth from the store now, so
// the parent hands over only what the dialog is actually about.
export default function ReorderDialog({
  open,
  vendor,
  branchId,
  onClose,
}: ReorderDialogProps) {
  const [selected, setSelected] = useState<number[]>([]);
  const [channel, setChannel] = useState<"whatsapp" | "email">("whatsapp");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  // The vendor's ingredient list is also read by the vendor detail modal, so
  // opening the reorder dialog for a vendor whose details were just viewed
  // costs nothing.
  const { data: ingredients = [], isFetching: loading } =
    useGetVendorIngredientsQuery(vendor?.id as number, {
      skip: !open || !vendor?.id,
    });

  const [reorderFromVendor, { isLoading: submitting }] =
    useReorderFromVendorMutation();

  /**
   * Reset the form each time the dialog opens on a vendor. This ran inside the
   * fetch effect before; the fetch is gone but the reset is still needed.
   *
   * The dep list was `[open, vendor?.id]` and exhaustive-deps wanted `vendor`
   * itself, which the guard was the only thing reading. Adding it would have
   * been wrong rather than merely noisy: this effect *discards* what the person
   * has selected, and the prop is an object, so any future caller passing the
   * vendor straight from the query cache instead of from local state would have
   * a background refetch silently empty a part-made reorder. The effect is keyed
   * on the id, so the id is what it reads — and the dep list is then honest.
   */
  const vendorId = vendor?.id;
  useEffect(() => {
    if (!open || !vendorId) return;
    setSelected([]);
    setError("");
    setSuccess(false);
    setChannel("whatsapp");
  }, [open, vendorId]);

  const toggle = (id: number) => {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };

  const submit = async () => {
    if (!vendor || selected.length === 0 || !branchId) return;
    setError("");
    try {
      await reorderFromVendor({
        vendorId: vendor.id,
        branchId,
        channel,
        ingredientIds: selected,
      }).unwrap();
      setSuccess(true);
    } catch {
      setError("Failed to send reorder request");
    }
  };

  if (!open || !vendor) return null;

  return (
    <HeadlessDialog open={open} onClose={onClose} className="relative z-50">
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md max-h-[85dvh] overflow-y-auto border border-gray-200 bg-white p-3 shadow-xl">
        <div className="mb-2 flex items-center justify-between">
          <DialogTitle className="text-[13px] font-bold text-gray-900">
            Reorder from {vendor.name}
          </DialogTitle>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-gray-400 hover:text-gray-600"
          >
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>

        {success ? (
          <div>
            <div className="border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12px] font-semibold text-emerald-700">
              Reorder request sent via {channel === "whatsapp" ? "WhatsApp" : "Email"}.
            </div>
            {channel === "whatsapp" && (
              <p className="mt-1.5 text-[10px] text-gray-400">
                Demo mode — WhatsApp messages are logged for records only, not
                actually delivered yet.
              </p>
            )}
            <button
              type="button"
              onClick={onClose}
              className="mt-3 w-full rounded-xl border border-gray-200 py-1.5 text-[12px] font-semibold text-gray-600"
            >
              Close
            </button>
          </div>
        ) : (
          <>
            <div className="mb-2">
              <label className="mb-1 block text-[11px] font-bold text-gray-600">
                Send via
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setChannel("whatsapp")}
                  className={`flex-1 rounded-xl border py-1.5 text-[12px] font-bold transition ${
                    channel === "whatsapp"
                      ? "border-emerald-400 bg-emerald-50 text-emerald-700"
                      : "border-gray-200 text-gray-500 hover:bg-gray-50"
                  }`}
                >
                  WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => setChannel("email")}
                  className={`flex-1 rounded-xl border py-1.5 text-[12px] font-bold transition ${
                    channel === "email"
                      ? "border-blue-400 bg-blue-50 text-blue-700"
                      : "border-gray-200 text-gray-500 hover:bg-gray-50"
                  }`}
                >
                  Email
                </button>
              </div>
              {channel === "whatsapp" ? (
                <p className="mt-1.5 text-[10px] text-gray-400">
                  Demo mode — WhatsApp messages are logged for records only, not
                  actually delivered yet.
                </p>
              ) : !vendor.email ? (
                <p className="mt-1.5 text-[10px] text-amber-600">
                  This vendor has no email on file — the request may fail.
                </p>
              ) : null}
              {channel === "whatsapp" && !vendor.phone && (
                <p className="mt-1.5 text-[10px] text-amber-600">
                  This vendor has no phone number on file — the request may
                  fail.
                </p>
              )}
            </div>

            <div className="mb-2">
              <label className="mb-1 block text-[11px] font-bold text-gray-600">
                Ingredients to reorder{" "}
                {selected.length > 0 && `(${selected.length} selected)`}
              </label>
              {loading ? (
                <div className="flex h-20 items-center justify-center">
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-gray-200 border-t-red-500" />
                </div>
              ) : ingredients.length === 0 ? (
                <p className="text-[11px] text-gray-400">
                  No ingredients linked to this vendor yet — assign this
                  vendor to ingredients from Menu Management → Ingredients.
                </p>
              ) : (
                <div className="max-h-48 divide-y divide-gray-100 overflow-y-auto border border-gray-200">
                  {ingredients.map((ing) => (
                    <label
                      key={ing.id}
                      className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-[12px] hover:bg-gray-50"
                    >
                      <input
                        type="checkbox"
                        checked={selected.includes(ing.id)}
                        onChange={() => toggle(ing.id)}
                        className="h-3.5 w-3.5 rounded border-gray-300 text-red-600 focus:ring-red-400"
                      />
                      <span className="font-semibold text-gray-800">
                        {ing.name}
                      </span>
                      {ing.unit && (
                        <span className="text-gray-400">({ing.unit})</span>
                      )}
                    </label>
                  ))}
                </div>
              )}
            </div>

            {error && (
              <div className="mt-2 border border-red-200 bg-red-50 px-2 py-1.5 text-[11px] font-semibold text-red-700">
                {error}
              </div>
            )}

            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-xl border border-gray-200 py-1.5 text-[12px] font-semibold text-gray-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={selected.length === 0 || submitting}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#b10000] py-1.5 text-[12px] font-bold text-white disabled:opacity-40"
              >
                {submitting ? (
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                ) : (
                  <ArrowPathIcon className="h-3.5 w-3.5" />
                )}
                Send Reorder
              </button>
            </div>
          </>
        )}
      </div>
    </div>
    </HeadlessDialog>
  );
}
