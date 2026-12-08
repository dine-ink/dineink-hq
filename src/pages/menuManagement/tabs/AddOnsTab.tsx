import {
  PuzzlePieceIcon,
  PlusIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { attachedItemsLabel, type UseAddOns } from "@/pages/menuManagement/useAddOns";
import { nonNegative } from "@/utils/numberInput";
import { EmptyState, Panel, Tally } from "@/components/common/dashboardUi";

/**
 * Add-on groups and their options — creating "Extras", pricing "Extra Cheese",
 * and seeing which menu items carry each group.
 *
 * Extracted from MenuManagement.tsx as part of breaking up a 6,000-line
 * component. It referenced ten values from the parent scope, nine of which
 * were add-on state and its handlers; those became the useAddOns hook, so the
 * tab now takes that one object and nothing else. (The other value the scan
 * reported, `menuItems`, was a false positive: it is `group.menuItems`, a
 * field on each group, not the page's own list.)
 */

interface AddOnsTabProps {
  addOns: UseAddOns;
}

const FIELD =
  "h-7 min-w-0 border border-gray-200 bg-white px-2 text-[12px] text-gray-900 outline-none focus:border-[#b10000]";

export default function AddOnsTab({ addOns }: AddOnsTabProps) {
  // Aliased back to the names the markup already used, so the move is a move
  // and not a rewrite.
  const {
    addOnGroups,
    newGroupName,
    setNewGroupName,
    canCreateGroup,
    newOptionForm,
    setNewOptionForm,
    createGroup: handleCreateAddOnGroup,
    deleteGroup: handleDeleteAddOnGroup,
    addOption: handleAddOption,
    deleteOption: handleDeleteOption,
  } = addOns;

  return (
    <div className="space-y-2">
      {/*
        The create control is its own slim bar rather than a panel header,
        because the groups below are no longer one panel.
      */}
      <div className="flex flex-wrap items-center justify-between gap-2 border border-gray-200 bg-white px-3 py-1.5">
        <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-gray-600">
          <PuzzlePieceIcon className="h-3.5 w-3.5 text-gray-400" />
          Add-On Groups
          {addOnGroups.length > 0 && <Tally>{addOnGroups.length}</Tally>}
        </h3>
        <div className="flex items-center gap-1.5">
          <input
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
            // Gated on the same `canCreateGroup` the button is disabled by.
            // Enter on a blank field used to fire the handler anyway and earn a
            // warning toast, while clicking the blank button did nothing at
            // all — the same empty input answered two different ways depending
            // on which key you reached for.
            onKeyDown={(e) => {
              if (e.key === "Enter" && canCreateGroup) handleCreateAddOnGroup();
            }}
            placeholder="New group name (e.g. Extra Toppings)"
            aria-label="New add-on group name"
            className={`${FIELD} w-56`}
          />
          <button
            type="button"
            onClick={handleCreateAddOnGroup}
            disabled={!canCreateGroup}
            className="flex shrink-0 items-center gap-1 bg-[#b10000] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <PlusIcon className="h-3 w-3" /> Add Group
          </button>
        </div>
      </div>

      {addOnGroups.length === 0 ? (
        <div className="border border-gray-200 bg-white">
          <EmptyState title="No add-on groups yet — create one above." />
        </div>
      ) : (
        /*
          A panel per group, in columns.

          Every group was previously a band in one full-width panel, so each
          option put its name against the left edge of the screen and its price
          against the right — a thousand-odd pixels of nothing between the two
          things you read together, and five groups that had to be scrolled
          through one after another. In a column the name and the price are
          adjacent, and the whole set is on screen at once.
        */
        <div className="grid grid-cols-1 items-start gap-2 md:grid-cols-2 2xl:grid-cols-3">
          {addOnGroups.map((group: any) => (
            <Panel
              key={group.id}
              title={group.name}
              className="flex flex-col"
              bodyClass="flex flex-1 flex-col"
              trailing={
                <div className="flex shrink-0 items-center gap-1.5">
                  <Tally>
                    {group.options?.length || 0} opt
                    {group.options?.length === 1 ? "" : "s"}
                  </Tally>
                  <button
                    type="button"
                    onClick={() => handleDeleteAddOnGroup(group.id)}
                    className="border border-danger-200 px-1.5 py-0.5 text-[11px] font-semibold text-danger-600 transition hover:bg-danger-50"
                  >
                    Delete
                  </button>
                </div>
              }
            >
              {group.options?.length ? (
                <div className="divide-y divide-gray-100">
                  {group.options.map((opt: any) => (
                    <div
                      key={opt.id}
                      className="group/opt flex items-center gap-2 px-3 py-1"
                    >
                      <span className="min-w-0 flex-1 truncate text-[12px] text-gray-800">
                        {opt.name}
                      </span>
                      <span className="shrink-0 text-[12px] font-semibold tabular-nums text-gray-900">
                        ₹{opt.price}
                      </span>
                      {/*
                        An icon, not a bordered "Remove" pill. One per option
                        meant fifteen red buttons down the page, all shouting
                        louder than the prices they sat next to — and deleting
                        an option is the last thing anyone comes here to do. It
                        keeps its accessible name, and stays visible rather than
                        appearing on hover, which a touch screen never gets.
                      */}
                      <button
                        type="button"
                        onClick={() => handleDeleteOption(opt.id)}
                        aria-label={`Remove ${opt.name}`}
                        title={`Remove ${opt.name}`}
                        className="shrink-0 text-gray-300 transition hover:text-danger-600 group-hover/opt:text-gray-400"
                      >
                        <XMarkIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="px-3 py-2 text-[11px] text-gray-400">No options yet.</p>
              )}

              {/* mt-auto pins this to the bottom, so the add row lines up
                  across a row of panels with different option counts. */}
              <div className="mt-auto flex gap-1.5 border-t border-gray-100 px-3 py-1.5">
                <input
                  value={newOptionForm[group.id]?.name || ""}
                  onChange={(e) =>
                    setNewOptionForm((prev) => ({
                      ...prev,
                      [group.id]: {
                        ...prev[group.id],
                        name: e.target.value,
                        price: prev[group.id]?.price || "",
                      },
                    }))
                  }
                  placeholder="Option (e.g. Extra Cheese)"
                  aria-label={`New option name for ${group.name}`}
                  className={`${FIELD} flex-1`}
                />
                <input
                  type="number" {...nonNegative}
                  value={newOptionForm[group.id]?.price || ""}
                  onChange={(e) =>
                    setNewOptionForm((prev) => ({
                      ...prev,
                      [group.id]: {
                        ...prev[group.id],
                        price: e.target.value,
                        name: prev[group.id]?.name || "",
                      },
                    }))
                  }
                  placeholder="₹"
                  aria-label={`New option price for ${group.name}`}
                  className={`${FIELD} w-14 text-right tabular-nums`}
                />
                <button
                  type="button"
                  onClick={() => handleAddOption(group.id)}
                  className="shrink-0 bg-[#b10000] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000]"
                >
                  Add
                </button>
              </div>

              {/*
                `attachedItemsLabel` rather than a count read inline: a missing
                `menuItems` relation used to print "0 items attached", which is
                a sentence about the data we have, told as a sentence about the
                restaurant's menu. See useAddOns.ts for why the two differ.
              */}
              <p className="border-t border-gray-100 bg-gray-50/60 px-3 py-1 text-[10px] tabular-nums text-gray-400">
                {attachedItemsLabel(group)}
              </p>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
