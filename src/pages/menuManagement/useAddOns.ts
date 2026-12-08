import { useState } from "react";
import { useAppSelector } from "@/store";
import {
  useGetAddOnGroupsQuery,
  useCreateAddOnGroupMutation,
  useDeleteAddOnGroupMutation,
  useCreateAddOnOptionMutation,
  useDeleteAddOnOptionMutation,
} from "@/store/api/addonsApi";
import { notify } from "@/utils/notify";
import { confirmAction } from "@/utils/confirmAction";

/**
 * Add-on groups and their options — "Extra Cheese ₹40" and the like.
 *
 * Lifted out of MenuManagement.tsx for a different reason than the tabs were.
 * Stock Lifecycle and Menu Engineering each owned their data outright, so the
 * fetch moved down with the markup. Add-ons do not: the list is read by the
 * Add-Ons tab, which manages it, *and* by the Menu tab, whose per-item attach
 * modal needs the full set of groups to offer. Neither tab can own it.
 *
 * What is left here after the RTK Query migration is only what is genuinely
 * local: the two draft forms. The list, the fetch and the four refetch-after-
 * write calls are all gone — a mutation invalidates "AddOn" and every reader
 * updates itself.
 *
 * The `activeTab` argument went with them. It existed to reproduce an effect
 * that refetched whenever the tab changed; the cache now decides that, and a
 * tab switch inside the 60-second window serves what it already has.
 */

export interface AddOnOptionDraft {
  name: string;
  price: string;
}

/**
 * How many menu items a group is attached to — or that we do not know.
 *
 * The tab read `group.menuItems?.length || 0` and printed the answer as fact,
 * so a payload that carried no `menuItems` relation rendered "0 items attached"
 * — the same sentence as a group genuinely attached to nothing. Attaching is
 * done from the Menu tab's modal, so nobody standing on this tab would ever
 * catch the difference; they would just see work they had done reported as not
 * done, and re-do it.
 *
 * The list endpoint does include the relation today
 * (`getAddOnGroupsService`: `menuItems: { select: { menuItemId: true } }`), but
 * `createAddOnGroupService` does not — it includes only `options` — and the
 * query is typed `any[]`, so nothing but this check stands between a group from
 * the wrong shape and a confident wrong number. Absent is not zero: say so.
 */
export function attachedItemsLabel(group: any): string {
  if (!Array.isArray(group?.menuItems)) return "attachments not loaded";
  const n = group.menuItems.length;
  return `${n} item${n === 1 ? "" : "s"} attached`;
}

export interface UseAddOns {
  addOnGroups: any[];
  newGroupName: string;
  setNewGroupName: (name: string) => void;
  /**
   * Whether Add Group would do anything. The input's Enter handler called
   * createGroup() unconditionally while the button was `disabled` on the
   * trimmed name, so the same empty field answered two ways: Enter warned,
   * the button did nothing at all. One condition, read by both.
   */
  canCreateGroup: boolean;
  newOptionForm: Record<number, AddOnOptionDraft>;
  setNewOptionForm: React.Dispatch<
    React.SetStateAction<Record<number, AddOnOptionDraft>>
  >;
  createGroup: () => Promise<void>;
  deleteGroup: (id: number) => Promise<void>;
  addOption: (groupId: number) => Promise<void>;
  deleteOption: (id: number) => Promise<void>;
}

export function useAddOns(): UseAddOns {
  const { user } = useAppSelector((s) => s.auth);

  const [newGroupName, setNewGroupName] = useState("");
  const [newOptionForm, setNewOptionForm] = useState<
    Record<number, AddOnOptionDraft>
  >({});

  const { data: addOnGroups = [] } = useGetAddOnGroupsQuery(
    user?.restaurantId as number,
    { skip: !user?.restaurantId },
  );

  const canCreateGroup = newGroupName.trim().length > 0;

  const [createAddOnGroup] = useCreateAddOnGroupMutation();
  const [deleteAddOnGroup] = useDeleteAddOnGroupMutation();
  const [createAddOnOption] = useCreateAddOnOptionMutation();
  const [deleteAddOnOption] = useDeleteAddOnOptionMutation();

  const createGroup = async () => {
    if (!user?.restaurantId) return;
    // Still guarded here even though both UI paths now check `canCreateGroup`
    // first: this is the last line, not the only one.
    if (!canCreateGroup) {
      notify("Enter a name for the add-on group first.", "warning");
      return;
    }
    try {
      await createAddOnGroup({
        restaurantId: user.restaurantId,
        name: newGroupName.trim(),
      }).unwrap();
      setNewGroupName("");
    } catch {
      notify("Failed to create that add-on group");
    }
  };

  const deleteGroup = async (id: number) => {
    const confirmed = await confirmAction({
      title: "Delete this add-on group?",
      message: "Every option inside it will be deleted too.",
      confirmLabel: "Delete",
    });
    if (!confirmed) return;
    try {
      // Before, the response was never read, so the refetch ran either way — a
      // failed delete showed the group still there with nothing said about why.
      // `.unwrap()` makes a rejection throw, which is what keeps that fixed.
      await deleteAddOnGroup(id).unwrap();
      // The half-typed option under the group goes with the group. `newOptionForm`
      // is keyed by group id and nothing ever removed an entry, so drafts piled up
      // for the whole session — invisible, because the row that rendered them was
      // gone. Harmless until an id comes back: the server soft-deletes, so it will
      // not reuse one today, but a group re-created into a recycled id would open
      // with a stranger's "Extra Cheese / 40" already in its fields, and that is
      // the kind of bug nobody believes. Only on success — a failed delete leaves
      // the group on screen, and its draft with it.
      setNewOptionForm((prev) => {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
    } catch {
      notify("Failed to delete that add-on group");
    }
  };

  const addOption = async (groupId: number) => {
    const form = newOptionForm[groupId];
    // Pressing Add with the fields empty used to do nothing at all, which read
    // as a dead button. Name what is missing, and which group it is for.
    const groupName = addOnGroups.find((g: any) => g.id === groupId)?.name;
    const where = groupName ? ` for "${groupName}"` : "";
    const missing: string[] = [];
    if (!form?.name?.trim()) missing.push("an option name");
    if (!form?.price?.toString().trim()) missing.push("a price");
    if (missing.length) {
      notify(`Enter ${missing.join(" and ")} to add an option${where}.`, "warning");
      return;
    }
    if (!(Number(form.price) >= 0)) {
      notify(`The price${where} must be a number of 0 or more.`, "warning");
      return;
    }
    try {
      await createAddOnOption({
        addOnGroupId: groupId,
        name: form.name.trim(),
        price: Number(form.price),
      }).unwrap();
      setNewOptionForm((prev) => ({
        ...prev,
        [groupId]: { name: "", price: "" },
      }));
    } catch {
      notify("Failed to add that option");
    }
  };

  const deleteOption = async (id: number) => {
    // Deleting a whole group asked first; deleting one priced option did not,
    // which had the guard on the wrong button. The group's Delete sits once per
    // group, while Remove sits on every option row under the cursor — and the
    // delete is permanent, with no undo and no soft delete behind it. Name the
    // option and its price so the row being destroyed is unambiguous.
    const option = addOnGroups
      .flatMap((g: any) => g.options ?? [])
      .find((o: any) => o.id === id);
    const what = option ? `"${option.name}" (₹${option.price})` : "this option";
    const confirmed = await confirmAction({
      title: "Delete this add-on option?",
      message: `${what} will be removed from the group.`,
      confirmLabel: "Delete",
    });
    if (!confirmed) return;
    try {
      await deleteAddOnOption(id).unwrap();
    } catch {
      notify("Failed to delete that option");
    }
  };

  return {
    addOnGroups,
    newGroupName,
    setNewGroupName,
    canCreateGroup,
    newOptionForm,
    setNewOptionForm,
    createGroup,
    deleteGroup,
    addOption,
    deleteOption,
  };
}
