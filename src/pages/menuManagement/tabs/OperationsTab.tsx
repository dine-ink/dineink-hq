import {
  PlusIcon,
  ClipboardDocumentCheckIcon,
  PencilSquareIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

/**
 * SOP procedures — the written prep and hygiene procedures, optionally tied to
 * a menu item.
 *
 * They were called "checklists" everywhere on this tab, and nothing here is
 * checkable: `sop.steps` is read-only text, there is no completion field on the
 * record, no checkbox and nowhere to persist progress. A name that promises a
 * thing the screen cannot do sends people looking for the tick boxes. Inventing
 * per-session ones would have been worse — progress that vanishes on reload is
 * a lie with a UI. The RTK Query endpoint keeps the name `useGetSopChecklistsQuery`: it mirrors
 * the route it calls (/api/sop/checklists), and renaming the hook alone would
 * only make the two disagree. Everything local, and every word a user reads,
 * now says "procedure".
 *
 * Extracted from MenuManagement.tsx as part of breaking up a 6,000-line
 * component. Unlike the Add-Ons tab, this one owns its data outright: nothing
 * outside it reads a SOP procedure, so the state, the fetch and the four
 * handlers all came down with the markup and the `activeTab === "operations"`
 * guard became the mount. What is left as props is the two lists it only reads.
 *
 * (An earlier dependency count put `attachModal` and `handleToggleAttach` in
 * here too, along with `addOnGroups`. They are not: the attach modal renders
 * after this block and is guarded on its own state rather than on the tab, so
 * it stays with the page — and takes those three with it.)
 */

import { useState } from "react";
import { Dialog as HeadlessDialog, DialogTitle } from "@headlessui/react";
import { useAppSelector } from "@/store";
import {
  useGetSopChecklistsQuery,
  useSaveSopMutation,
  useDeleteSopMutation,
} from "@/store/api/sopApi";
import { notify } from "@/utils/notify";
import { confirmAction } from "@/utils/confirmAction";
import { EmptyState, Panel, Tally } from "@/components/common/dashboardUi";

interface OperationsTabProps {
  menuItems: any[];
}

// Every field in the modal is the same narrow control; spelling it once keeps
// the form from drifting a pixel at a time the way the old one had.
const FIELD =
  "h-7 w-full border border-gray-200 bg-white px-2 text-[12px] text-gray-900 outline-none focus:border-[#b10000]";
const LABEL = "mb-0.5 block text-[10px] font-bold uppercase tracking-wide text-gray-500";

/**
 * A draft step carries an id it keeps for its whole life in the form.
 *
 * The step inputs were keyed by array index. Removing a middle step then handed
 * every later input the slot below its own: the *values* stayed right, because
 * they are controlled, but React reused the DOM nodes — so the caret, the
 * selection and any half-finished IME composition stayed put while the field
 * under them became a different step. Deleting step 2 of five while typing in
 * step 4 dropped the composition into step 3. A key that belongs to the step
 * rather than to its position is what stops that.
 */
interface SopStepDraft {
  id: number;
  text: string;
}

let nextStepId = 0;
const makeStep = (text = ""): SopStepDraft => ({ id: ++nextStepId, text });

export default function OperationsTab({ menuItems }: OperationsTabProps) {
  const { user } = useAppSelector((s) => s.auth);
  const { selectedBranch } = useAppSelector((s) => s.branch);

  // `branchId` is part of the draft rather than read off `selectedBranch` at
  // save time — see handleSaveSop for the move that made that necessary.
  const [sopForm, setSopForm] = useState<{
    id: number | null;
    branchId: number | null;
    title: string;
    category: string;
    menuItemId: string;
    steps: SopStepDraft[];
  }>({
    id: null,
    branchId: null,
    title: "",
    category: "",
    menuItemId: "",
    steps: [makeStep()],
  });
  const [showSopForm, setShowSopForm] = useState(false);

  const { data: sopProcedures = [] } = useGetSopChecklistsQuery(
    { restaurantId: user?.restaurantId as number, branchId: selectedBranch?.id },
    { skip: !user?.restaurantId },
  );
  const [saveSop] = useSaveSopMutation();
  const [deleteSop] = useDeleteSopMutation();

  const resetSopForm = () =>
    setSopForm({
      id: null,
      branchId: null,
      title: "",
      category: "",
      menuItemId: "",
      steps: [makeStep()],
    });

  const handleSaveSop = async () => {
    const steps = sopForm.steps.map((s) => s.text.trim()).filter(Boolean);
    // The list query already skips when there is no restaurant, but the save
    // body read `user.restaurantId` outright: with no user it threw a
    // TypeError before the request was made and landed in the catch below as
    // "Failed to save this SOP procedure" — a save that never happened,
    // reported as a save that failed.
    if (!user?.restaurantId) {
      notify("No restaurant is loaded yet, so this SOP procedure cannot be saved.", "warning");
      return;
    }
    // Pressing Save with the title or every step blank used to do nothing at
    // all, which read as a dead button. Name what is missing instead.
    const missing: string[] = [];
    if (!sopForm.title.trim()) missing.push("a title");
    if (!steps.length) missing.push("at least one step");
    if (missing.length) {
      notify(`Enter ${missing.join(" and ")} to save this SOP procedure.`, "warning");
      return;
    }
    // An edit used to send whichever branch the top bar happened to be on,
    // which silently re-homed a Branch-A procedure to Branch B and said
    // nothing about it. The procedure's own branch is carried in the draft
    // from handleEditSop; only a new one takes the current selection.
    const branchId = sopForm.id ? sopForm.branchId : (selectedBranch?.id ?? null);
    try {
      await saveSop({
        id: sopForm.id,
        restaurantId: user.restaurantId,
        branchId,
        menuItemId: sopForm.menuItemId ? Number(sopForm.menuItemId) : null,
        title: sopForm.title.trim(),
        category: sopForm.category.trim() || null,
        steps,
      }).unwrap();
      setShowSopForm(false);
      resetSopForm();
    } catch {
      // The form stays open and populated so the steps someone just typed are
      // not discarded along with the error.
      notify("Failed to save this SOP procedure");
    }
  };

  const handleEditSop = (sop: any) => {
    setSopForm({
      id: sop.id,
      // Seeded from the procedure rather than from `selectedBranch`, so that
      // editing after a branch switch saves it back where it already lives.
      branchId: sop.branchId ?? null,
      title: sop.title,
      category: sop.category || "",
      menuItemId: sop.menuItemId ? String(sop.menuItemId) : "",
      steps:
        Array.isArray(sop.steps) && sop.steps.length
          ? sop.steps.map((s: string) => makeStep(s))
          : [makeStep()],
    });
    setShowSopForm(true);
  };

  const handleDeleteSop = async (id: number) => {
    const confirmed = await confirmAction({
      title: "Delete this SOP procedure?",
      message: "The procedure and all of its steps will be removed.",
      confirmLabel: "Delete",
    });
    if (!confirmed) return;
    try {
      await deleteSop(id).unwrap();
    } catch {
      notify("Failed to delete this SOP procedure");
    }
  };

  return (
    <>
      {/*
        The tab's own title block is gone — the page header directly above
        already names the tab and says what it is for. This panel's heading is
        what survives, and it is also where the count now lives instead of
        being implied by the number of cards on screen.
      */}
      <Panel
        title="SOP Procedures"
        icon={ClipboardDocumentCheckIcon}
        trailing={
          <div className="flex items-center gap-1.5">
            {sopProcedures.length > 0 && <Tally>{sopProcedures.length}</Tally>}
            <button
              type="button"
              onClick={() => {
                resetSopForm();
                setShowSopForm(true);
              }}
              className="flex items-center gap-1 bg-[#b10000] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000]"
            >
              <PlusIcon className="h-3 w-3" /> Add SOP
            </button>
          </div>
        }
      >
        {sopProcedures.length === 0 ? (
          <EmptyState title="No SOP procedures yet — add prep steps, portioning standards or hygiene procedures for your team to follow." />
        ) : (
          <div className="divide-y divide-gray-100">
            {sopProcedures.map((sop: any) => {
              const steps = Array.isArray(sop.steps) ? sop.steps : [];
              return (
                <div key={sop.id} className="px-3 py-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <h4 className="text-[12px] font-bold text-gray-900">
                          {sop.title}
                        </h4>
                        {sop.category && (
                          <span className="bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-600">
                            {sop.category}
                          </span>
                        )}
                        <span className="text-[10px] tabular-nums text-gray-400">
                          {steps.length} step{steps.length === 1 ? "" : "s"}
                        </span>
                      </div>
                      {sop.menuItem?.name && (
                        <p className="text-[10px] text-gray-500">
                          Linked to {sop.menuItem.name}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() => handleEditSop(sop)}
                        aria-label={`Edit ${sop.title}`}
                        title="Edit"
                        className="border border-gray-200 px-1.5 py-0.5 text-[11px] font-semibold text-gray-700 hover:bg-gray-50"
                      >
                        <PencilSquareIcon className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSop(sop.id)}
                        aria-label={`Delete ${sop.title}`}
                        title="Delete"
                        className="border border-danger-200 px-1.5 py-0.5 text-[11px] font-semibold text-danger-600 hover:bg-danger-50"
                      >
                        <XMarkIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <ol className="mt-1 space-y-0.5 text-[12px] text-gray-700">
                    {steps.map((step: string, i: number) => (
                      <li key={i} className="flex gap-1.5">
                        <span className="tabular-nums font-semibold text-gray-400">
                          {i + 1}.
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      {/*
        ADD / EDIT SOP MODAL

        This was a bare pair of divs: no role, no aria-modal, nothing naming it,
        no Escape, and focus free to tab out into the page behind it — a
        screen reader never learned a dialog had opened, and a keyboard user
        could land on the list underneath while the overlay still covered it.
        Headless UI's Dialog supplies all of that (role, aria-modal, the
        aria-labelledby wired to <DialogTitle>, Escape, focus trap, scroll
        lock); it is the same primitive `Dialog` from @/design is built on. The
        wrapper in @/design is deliberately *not* used here — see below.

        No <DialogPanel>. That is the load-bearing detail, not an oversight.
        Headless UI closes on a click outside the panel when one is present, and
        with none it treats the whole dialog — backdrop included — as inside.
        That is what this modal needs: the save-failure path above keeps the
        form populated "so the steps someone just typed are not discarded",
        while a slip of the mouse on the backdrop threw exactly that work away,
        with no draft kept and no undo. The two intents contradicted each other;
        the backdrop lost. Dismissing is now something you have to mean: Cancel,
        the close button, or Escape.

        (@/design's <Dialog> would have reinstated the backdrop close — its
        onClose cannot tell a backdrop click from Escape — and brought
        rounded-dialog corners, px-5/py-4 padding and a 16px title into a tab
        whose three sibling modals are square and 13px. Both reasons point the
        same way.)
      */}
      <HeadlessDialog
        open={showSopForm}
        onClose={() => setShowSopForm(false)}
        className="relative z-50"
      >
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto border border-gray-200 bg-white p-3 shadow-xl">
            <div className="mb-2 flex items-center justify-between">
              <DialogTitle className="text-[13px] font-bold text-gray-900">
                {sopForm.id ? "Edit SOP" : "Add SOP Procedure"}
              </DialogTitle>
              <button
                type="button"
                onClick={() => setShowSopForm(false)}
                aria-label="Close"
                className="flex h-6 w-6 items-center justify-center border border-gray-200 text-gray-500 hover:bg-gray-50"
              >
                <XMarkIcon className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-2">
              <div>
                <label className={LABEL}>
                  Title <span className="text-danger-600">*</span>
                </label>
                <input
                  value={sopForm.title}
                  onChange={(e) =>
                    setSopForm((f) => ({
                      ...f,
                      title: e.target.value,
                    }))
                  }
                  placeholder="e.g. Paneer Butter Masala — Prep SOP"
                  className={FIELD}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={LABEL}>Category</label>
                  <input
                    value={sopForm.category}
                    onChange={(e) =>
                      setSopForm((f) => ({
                        ...f,
                        category: e.target.value,
                      }))
                    }
                    placeholder="Prep / Hygiene / Portioning"
                    className={FIELD}
                  />
                </div>
                <div>
                  <label className={LABEL}>Linked Menu Item</label>
                  <select
                    value={sopForm.menuItemId}
                    onChange={(e) =>
                      setSopForm((f) => ({
                        ...f,
                        menuItemId: e.target.value,
                      }))
                    }
                    className={FIELD}
                  >
                    <option value="">None</option>
                    {menuItems.map((mi: any) => (
                      <option key={mi.id} value={String(mi.id)}>
                        {mi.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className={LABEL}>
                  Steps <span className="text-danger-600">*</span>
                </label>
                <div className="space-y-1">
                  {sopForm.steps.map((step, i) => (
                    <div key={step.id} className="flex gap-1.5">
                      <input
                        value={step.text}
                        onChange={(e) =>
                          setSopForm((f) => ({
                            ...f,
                            steps: f.steps.map((s) =>
                              s.id === step.id ? { ...s, text: e.target.value } : s,
                            ),
                          }))
                        }
                        placeholder={`Step ${i + 1}`}
                        className={`${FIELD} flex-1`}
                      />
                      {sopForm.steps.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSopForm((f) => ({
                              ...f,
                              steps: f.steps.filter((s) => s.id !== step.id),
                            }))
                          }
                          aria-label={`Remove step ${i + 1}`}
                          title="Remove step"
                          className="flex h-7 w-7 shrink-0 items-center justify-center border border-gray-200 text-gray-400 hover:bg-gray-50"
                        >
                          <XMarkIcon className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSopForm((f) => ({
                      ...f,
                      steps: [...f.steps, makeStep()],
                    }))
                  }
                  className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-[#b10000] hover:text-[#950000]"
                >
                  <PlusIcon className="h-3 w-3" /> Add Step
                </button>
              </div>

              <div className="flex justify-end gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowSopForm(false)}
                  className="border border-gray-200 px-2 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveSop}
                  className="bg-[#b10000] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#950000]"
                >
                  Save SOP
                </button>
              </div>
            </div>
          </div>
        </div>
      </HeadlessDialog>
    </>
  );
}
