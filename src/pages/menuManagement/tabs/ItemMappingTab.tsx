import { useMemo, useState } from "react";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { MdRestaurant, MdRestaurantMenu } from "react-icons/md";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, Tally } from "@/components/common/dashboardUi";
import { iconMap, isVegType } from "@/pages/menuManagement/menuDisplay";
import { mappingRowKey, type UseIngredientMapping } from "@/pages/menuManagement/useIngredientMapping";
import { isUnitMismatch, rowCost } from "@/pages/menuManagement/recipeCost";
import { nonNegative } from "@/utils/numberInput";

/**
 * Item Mapping — which ingredients go into each menu item, in what quantity,
 * and what the resulting recipe costs against the selling price.
 *
 * Extracted from MenuManagement.tsx as part of breaking up a 6,000-line
 * component. It borrowed twelve values from the page; eleven of them were one
 * workflow -- the selection, the mappings, the save, the AI suggestion and the
 * costs derived from all of it -- and became useIngredientMapping. The tab takes
 * that object and three lists.
 */

/** The table's columns, with the numeric ones right-aligned in both header and cell. */
const COLUMNS: { label: string; align?: string }[] = [
  { label: "Ingredient" },
  { label: "Qty", align: "text-right" },
  { label: "Unit" },
  { label: "Cost", align: "text-right" },
  { label: "Waste %", align: "text-right" },
  { label: "Actions", align: "text-right" },
];

const UNITS = ["gm", "Kg", "Litre", "ml", "pc"];

interface ItemMappingTabProps {
  mapping: UseIngredientMapping;
  menuItems: any[];
  allIngredients: any[];
  avgRecipeCost: string | number;
}

export default function ItemMappingTab({ mapping, menuItems, allIngredients, avgRecipeCost }: ItemMappingTabProps) {
  // Aliased back to the names the markup already used, so this is a move
  // rather than a rewrite.
  const {
    selectedMenuItem,
    setSelectedMenuItem,
    ingredientMappings,
    setIngredientMappings,
    mappedItems,
    unmappedItems,
    handleAddMappingIngredient,
    handleSaveMapping,
    handleAISuggest,
    mappingLoading,
    aiSuggesting,
    totalRecipeCost,
    foodCostPercentage,
    margin,
  } = mapping;

  // The search box above the list. It rendered without value/onChange, so
  // typing into it filtered nothing. Matches on the dish name or its category.
  const [search, setSearch] = useState("");
  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return menuItems;
    return menuItems.filter(
      (item: any) =>
        String(item.name || "").toLowerCase().includes(q) ||
        String(item.category?.name || "").toLowerCase().includes(q),
    );
  }, [menuItems, search]);

  const SelectedIcon = iconMap[selectedMenuItem?.category?.icon] || MdRestaurant;

  // Only the two figures that are arithmetically wrong carry colour: a food
  // cost over 100% means the recipe costs more than the dish sells for, and a
  // negative margin is the same fact stated the other way. Everything else
  // stays neutral -- the old strip tinted Margin green and Food Cost red
  // unconditionally, so a 12% food cost and a 90% one looked identical.
  // `null` is the hook saying the dish has no selling price, so neither figure
  // exists; Number(null) would be 0 and would have tinted an unpriced dish as
  // though it had been measured.
  const foodCostNum = foodCostPercentage === null ? null : Number(foodCostPercentage);
  const marginNum = margin === null ? null : Number(margin);

  // Nothing on this tab can be saved or suggested for until a dish is picked,
  // and the request in flight is the other reason a button should not be
  // pressed again -- the save used to accept every click it was given.
  const noItem = !selectedMenuItem;
  const savePrevented = noItem || mappingLoading;
  const suggestPrevented = noItem || aiSuggesting;
  const selectFirst = noItem ? "Select a menu item first" : undefined;

  // The em dash the Cost column already uses for a line it cannot cost, reused
  // here for a figure that cannot be worked out at all.
  const notComputable = (
    <span
      className="text-gray-400"
      title="This dish has no selling price, so there is nothing to measure the recipe cost against."
    >
      —
    </span>
  );

  return (
            <div className="space-y-2">
              {/* ================= ACTION STRIP ================= */}
              {/* The tab's own hero -- red icon tile, 24px "Item Mapping"
                  title, four tinted KPI cards -- is gone; the page header
                  directly above already names the tab, and the block was
                  costing roughly a fifth of the screen. The subtitle line
                  survives as a caption because it is the only text that says
                  what this tab is *for*; the counts follow it inline. */}

              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border border-gray-200 bg-white px-3 py-1.5">
                <p className="text-[11px] text-gray-500">
                  Recipe costing & ingredient intelligence
                </p>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="flex items-center gap-1.5">
                    <MdRestaurantMenu className="h-3.5 w-3.5 text-gray-400" />
                    <span className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Menu</span>
                    <span className="text-[12px] font-bold tabular-nums text-gray-900">{menuItems.length}</span>
                  </span>

                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 shrink-0 bg-emerald-600" />
                    <span className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Mapped</span>
                    <span className="text-[12px] font-bold tabular-nums text-gray-900">{mappedItems.length}</span>
                  </span>

                  <span className="flex items-center gap-1.5">
                    {/* Grey when the count is zero: nothing unmapped is not a warning. */}
                    <span
                      className={`h-2 w-2 shrink-0 ${unmappedItems.length > 0 ? "bg-red-600" : "bg-gray-300"}`}
                    />
                    <span className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Unmapped</span>
                    <span
                      className={`text-[12px] font-bold tabular-nums ${
                        unmappedItems.length > 0 ? "text-red-600" : "text-gray-900"
                      }`}
                    >
                      {unmappedItems.length}
                    </span>
                  </span>

                  <span className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Avg Cost</span>
                    <span className="text-[12px] font-bold tabular-nums text-gray-900">₹{avgRecipeCost}</span>
                  </span>

                  <span className="flex items-center gap-1.5">
                    <button
                      onClick={handleAISuggest}
                      disabled={suggestPrevented}
                      title={selectFirst}
                      className="border border-gray-200 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {aiSuggesting ? "Suggesting…" : "AI Suggest"}
                    </button>

                    <button
                      onClick={handleSaveMapping}
                      disabled={savePrevented}
                      title={selectFirst}
                      className="bg-[#b10000] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {mappingLoading ? "Saving…" : "Save Changes"}
                    </button>
                  </span>
                </div>
              </div>

              {/* ================= MAIN ================= */}
              {/* Side by side from lg up rather than xl: the picker is a narrow
                  column of names and the editor is a wide table, so stacking
                  them wastes the whole right half of a laptop screen. */}

              <div className="grid grid-cols-1 gap-2 lg:grid-cols-[250px_1fr]">
                {/* ================= LEFT: PICKER ================= */}

                <Panel
                  title="Menu Items"
                  icon={MdRestaurantMenu}
                  trailing={<Tally>{visibleItems.length}</Tally>}
                >
                  {/* SEARCH */}

                  <div className="border-b border-gray-200 px-3 py-1.5">
                    <div className="relative">
                      <MagnifyingGlassIcon className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />

                      <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        aria-label="Search menu items"
                        placeholder="Search menu items..."
                        className="h-7 w-full border border-gray-200 bg-white pl-7 pr-2 text-[12px] text-gray-700 outline-none transition placeholder:text-gray-400 focus:border-red-300"
                      />
                    </div>
                  </div>

                  {/* MENU LIST — divided rows, not twenty bordered cards. */}

                  <div className="max-h-[560px] divide-y divide-gray-100 overflow-auto">
                    {visibleItems.map((item: any) => {
                      const selected = selectedMenuItem?.id === item.id;
                      const isMapped = item.menuItemIngredients?.length > 0;

                      return (
                        // A real button rather than a clickable div: the row is
                        // the tab's primary control and was unreachable by
                        // keyboard. aria-pressed carries the selection.
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            setSelectedMenuItem(item);
                            setIngredientMappings(
                              item.menuItemIngredients || [],
                            );
                          }}
                          className={`block w-full border-l-2 px-3 py-1.5 text-left transition ${
                            selected
                              ? "border-l-[#b10000] bg-gray-50"
                              : "border-l-transparent hover:bg-gray-50"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex min-w-0 items-center gap-1.5">
                              {/* Veg/non-veg as a dot; a filled chip on every
                                  row turned the column into a block of colour. */}
                              <span
                                className={`h-2 w-2 shrink-0 ${
                                  isVegType(item.type) ? "bg-emerald-600" : "bg-red-600"
                                }`}
                              />
                              <span className="truncate text-[12px] font-semibold text-gray-900">
                                {item.name}
                              </span>
                            </span>

                            <span className="shrink-0 text-[12px] font-bold tabular-nums text-gray-900">
                              ₹{item.price}
                            </span>
                          </div>

                          <div className="mt-0.5 flex items-center justify-between gap-2">
                            <span className="truncate text-[10px] text-gray-400">
                              {item.category?.name || "No Category"}
                              {item.type ? ` · ${item.type}` : ""}
                            </span>

                            <span
                              className={`shrink-0 text-[10px] font-semibold ${
                                isMapped ? "text-emerald-600" : "text-red-600"
                              }`}
                            >
                              {isMapped ? "Mapped" : "Unmapped"}
                            </span>
                          </div>
                        </button>
                      );
                    })}

                    {visibleItems.length === 0 && (
                      <EmptyState
                        title={
                          search.trim()
                            ? `No menu items match "${search.trim()}".`
                            : "No menu items yet."
                        }
                      />
                    )}
                  </div>
                </Panel>

                {/* ================= RIGHT: RECIPE EDITOR ================= */}

                <Panel
                  title={selectedMenuItem?.name || "Select Menu Item"}
                  icon={SelectedIcon}
                  iconClass="text-[#b10000]"
                  trailing={
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="text-[10px] text-gray-500">
                        {selectedMenuItem?.category?.name || "Category"}
                      </span>
                      {/* An unpriced dish is not a free one. The food cost and
                          margin beside this already report "—" when there is no
                          selling price to divide by; showing ₹0 here had the
                          same panel claiming a price and denying one at once. */}
                      {selectedMenuItem?.price == null || selectedMenuItem.price === "" ? (
                        <span
                          className="text-[12px] font-bold text-gray-400"
                          title="No selling price set for this dish"
                        >
                          —
                        </span>
                      ) : (
                        <span className="text-[12px] font-bold tabular-nums text-gray-900">
                          ₹{selectedMenuItem.price}
                        </span>
                      )}
                    </span>
                  }
                >
                  {/* COSTING STRIP */}

                  <div className="grid grid-cols-2 divide-x divide-gray-100 border-b border-gray-200 sm:grid-cols-4">
                    <div className="px-3 py-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Recipe</p>
                      <p className="text-[13px] font-bold tabular-nums text-gray-900">
                        ₹{totalRecipeCost.toFixed(2)}
                      </p>
                    </div>

                    <div className="px-3 py-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Margin</p>
                      <p
                        className={`text-[13px] font-bold tabular-nums ${
                          marginNum !== null && marginNum < 0 ? "text-red-600" : "text-gray-900"
                        }`}
                      >
                        {margin === null ? notComputable : `${margin}%`}
                      </p>
                    </div>

                    <div className="px-3 py-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Prep</p>
                      <p className="text-[13px] font-bold tabular-nums text-gray-900">
                        {selectedMenuItem?.prepTime || 0}m
                      </p>
                    </div>

                    <div className="px-3 py-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Food Cost</p>
                      <p
                        className={`text-[13px] font-bold tabular-nums ${
                          foodCostNum !== null && foodCostNum > 100 ? "text-red-600" : "text-gray-900"
                        }`}
                      >
                        {foodCostPercentage === null ? notComputable : `${foodCostPercentage}%`}
                      </p>
                    </div>
                  </div>

                  {/* TABLE */}

                  <div className="overflow-auto">
                    <MobileTableCards>
                    <table className="min-w-full">
                      <thead className="border-b border-gray-200 bg-gray-50">
                        <tr>
                          {COLUMNS.map((col) => (
                            <th
                              key={col.label}
                              className={`whitespace-nowrap px-3 py-2 text-[10px] font-bold uppercase tracking-wide text-gray-500 ${
                                col.align || "text-left"
                              }`}
                            >
                              {col.label}
                            </th>
                          ))}
                        </tr>
                      </thead>

                      <tbody>
                        {ingredientMappings.map((row, index) => (
                          // Keyed by the row's own identity rather than by its
                          // position: Delete filters by index, so removing a
                          // row shifted every key below it and React reused the
                          // mounted inputs under their old keys -- a quantity
                          // typed into the last row reappeared in the one above
                          // it. See mappingRowKey.
                          <tr
                            key={mappingRowKey(row)}
                            className="border-b border-gray-100 hover:bg-gray-50"
                          >
                            <td className="px-3 py-1.5">
                              <select
                                value={String(row.ingredientId || "")}
                                onChange={(e) =>
                                  setIngredientMappings((prev) =>
                                    prev.map((r, i) =>
                                      i === index
                                        ? { ...r, ingredientId: e.target.value }
                                        : r,
                                    ),
                                  )
                                }
                                className="h-7 w-full border border-gray-200 bg-white px-2 text-[12px] text-gray-700 outline-none focus:border-red-300"
                              >
                                <option value="">Select Ingredient</option>

                                {allIngredients.map((ingredient: any) => (
                                  <option
                                    key={ingredient.id}
                                    value={String(ingredient.id)}
                                  >
                                    {ingredient.name}
                                  </option>
                                ))}
                              </select>
                            </td>

                            <td className="px-3 py-1.5 text-right">
                              <input
                                type="number" {...nonNegative}
                                aria-label="Quantity"
                                value={row.quantity || ""}
                                onChange={(e) =>
                                  setIngredientMappings((prev) =>
                                    prev.map((r, i) =>
                                      i === index
                                        ? { ...r, quantity: e.target.value }
                                        : r,
                                    ),
                                  )
                                }
                                className="h-7 w-16 border border-gray-200 bg-white px-2 text-right text-[12px] tabular-nums text-gray-700 outline-none focus:border-red-300"
                              />
                            </td>

                            <td className="px-3 py-1.5">
                              <select
                                value={row.unit || "gm"}
                                aria-label="Unit"
                                onChange={(e) =>
                                  setIngredientMappings((prev) =>
                                    prev.map((r, i) =>
                                      i === index
                                        ? { ...r, unit: e.target.value }
                                        : r,
                                    ),
                                  )
                                }
                                className="h-7 border border-gray-200 bg-white px-2 text-[12px] text-gray-700 outline-none focus:border-red-300"
                              >
                                {UNITS.map((unit) => (
                                  <option key={unit} value={unit}>
                                    {unit}
                                  </option>
                                ))}
                              </select>
                            </td>

                            <td className="px-3 py-1.5 text-right">
                              <span className="text-[12px] font-bold tabular-nums text-gray-900">
                                {/* The same rowCost the Recipe total sums, so
                                    this column adds up to the figure printed
                                    above it. It did not before.

                                    A mass quantity against volume-priced stock
                                    (or the reverse) has no conversion without a
                                    density, so it shows as uncostable rather
                                    than as ₹0.00, which would read as free. */}
                                {isUnitMismatch(row, allIngredients) ? (
                                  <span
                                    className="text-amber-600"
                                    title={`Can't cost ${row.unit || "gm"} against stock priced per ${
                                      allIngredients.find(
                                        (i: any) => String(i.id) === String(row.ingredientId),
                                      )?.unit || "a different unit"
                                    } — change the unit to match.`}
                                  >
                                    —
                                  </span>
                                ) : (
                                  `₹${rowCost(row, allIngredients).toFixed(2)}`
                                )}
                              </span>
                            </td>

                            <td className="px-3 py-1.5 text-right">
                              <input
                                type="number" {...nonNegative}
                                aria-label="Wastage percentage"
                                value={row.wastage || ""}
                                onChange={(e) =>
                                  setIngredientMappings((prev) =>
                                    prev.map((r, i) =>
                                      i === index
                                        ? { ...r, wastage: e.target.value }
                                        : r,
                                    ),
                                  )
                                }
                                className="h-7 w-14 border border-gray-200 bg-white px-2 text-right text-[12px] tabular-nums text-gray-700 outline-none focus:border-red-300"
                              />
                            </td>

                            <td className="px-3 py-1.5 text-right">
                              <button
                                onClick={() =>
                                  setIngredientMappings((prev) =>
                                    prev.filter((_, i) => i !== index),
                                  )
                                }
                                className="border border-danger-200 px-1.5 py-0.5 text-[11px] font-semibold text-danger-600 transition hover:bg-danger-50"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))}

                        {ingredientMappings.length === 0 && (
                          <tr>
                            <td
                              colSpan={COLUMNS.length}
                              className="px-3 py-3 text-[11px] text-gray-400"
                            >
                              {selectedMenuItem
                                ? "No ingredients mapped yet."
                                : "Select a menu item to edit its recipe."}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                    </MobileTableCards>

                    {/* FOOTER */}

                    <div className="flex items-center justify-between gap-2 border-t border-gray-200 bg-gray-50 px-3 py-1.5">
                      <button
                        onClick={handleAddMappingIngredient}
                        className="border border-gray-200 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-gray-700 transition hover:bg-gray-50"
                      >
                        + Add Ingredient
                      </button>

                      <button
                        onClick={handleSaveMapping}
                        disabled={savePrevented}
                        title={selectFirst}
                        className="bg-[#b10000] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {mappingLoading ? "Saving…" : "Save Mapping"}
                      </button>
                    </div>
                  </div>
                </Panel>
              </div>
            </div>
  );
}
