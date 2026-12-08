import {
  CubeIcon,
  PlusIcon,
  SparklesIcon,
  FolderIcon,
  XMarkIcon,
  CloudArrowUpIcon,
} from "@heroicons/react/24/outline";
import MobileTableCards from "@/components/common/MobileTableCards";
import { Panel, Tally } from "@/components/common/dashboardUi";
import type { UseIngredientEditor } from "@/pages/menuManagement/useIngredientEditor";
import {
  formatUnitPrice,
  isBelowReorderLevel,
  isGeneratedCategory,
  resolveVendorSelection,
} from "@/pages/menuManagement/useIngredientEditor";
import { nonNegative } from "@/utils/numberInput";

/**
 * Ingredient stock — the editable rows, the categories they group under, the
 * vendor sheet import and the per-ingredient price history.
 *
 * Extracted from MenuManagement.tsx as part of breaking up a 6,000-line
 * component. It borrowed twenty-three values from the page. They are not one
 * workflow the way Item Mapping's were -- editing, categorising, importing and
 * price history are four -- but all four read and write the same `ingredients`
 * draft, so they became one hook rather than four sharing a piece of state.
 *
 * (The dependency scan also credited it with `categories`. That one appears
 * only in a sentence of on-screen help -- the scan blanks comments and string
 * literals, but JSX text is neither.)
 */

interface IngredientsTabProps {
  editor: UseIngredientEditor;
  loading: boolean;
}

export default function IngredientsTab({ editor, loading }: IngredientsTabProps) {
  // Aliased back to the names the markup already used, so this is a move
  // rather than a rewrite.
  const {
    ingredients,
    uploadingVendor,
    showAddCategory,
    setShowAddCategory,
    newCategoryName,
    setNewCategoryName,
    manualCategories,
    vendors,
    priceHistoryModal,
    setPriceHistoryModal,
    handleGenerate,
    handleSave,
    openPriceHistory,
    handleUpdateIngredientPrice,
    handleRemoveIngredient,
    handleAddCategory,
    handleDeleteCategory,
    handleAddIngredient,
    handleFieldChange,
    downloadVendorTemplate,
    handleVendorUpload,
  } = editor;

  const categoryCount = Object.keys(ingredients).length;
  const ingredientCount = Object.values(ingredients).flat().length;

  // Provenance comes from the server's own isAiGenerated now — see the helper
  // for what that replaced and why.
  const generated = (category: string) =>
    isGeneratedCategory(ingredients[category], category, manualCategories);

  const hasGeneratedCategory = Object.keys(ingredients).some(generated);

  return (
            <div className="space-y-2">
              {/* ================= TOOLBAR ================= */}
              {/* The tab's own icon / "Ingredients" / subtitle header block is
                  gone: the page header directly above already names the tab, and
                  repeating it cost about a fifth of the first screen. The one
                  sentence that said something the page header does not -- that
                  this tab covers vendors as well as stock -- survives as this
                  panel's heading, which is also what the characterisation suite
                  uses to prove the tab actually rendered. */}
              <Panel
                title="Ingredient inventory & vendor management"
                icon={CubeIcon}
                iconClass="text-[#b10000]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {hasGeneratedCategory && <Tally>AI Generated</Tally>}
                    <Tally>
                      <span className="tabular-nums">{ingredientCount}</span> Ingredients
                    </Tally>
                    <Tally>
                      <span className="tabular-nums">{categoryCount}</span> Categories
                    </Tally>
                  </div>

                  {/* ACTIONS */}

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() => {
                        setShowAddCategory((v) => !v);
                        setNewCategoryName("");
                      }}
                      className="flex items-center gap-1 border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-700 transition hover:bg-gray-50"
                    >
                      <PlusIcon className="h-3 w-3" />
                      Add Category
                    </button>

                    <button
                      onClick={downloadVendorTemplate}
                      className="border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-700 transition hover:bg-gray-50"
                    >
                      Vendor Template
                    </button>

                    <label className="cursor-pointer border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-700 transition hover:bg-gray-50">
                      {uploadingVendor ? "Uploading..." : "Upload Vendors"}

                      <input
                        type="file"
                        accept=".xlsx,.xls"
                        onChange={handleVendorUpload}
                        className="hidden"
                      />
                    </label>

                    <button
                      onClick={handleGenerate}
                      disabled={loading}
                      className="flex items-center gap-1 bg-[#b10000] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000] disabled:opacity-60"
                    >
                      <SparklesIcon className="h-3 w-3" />
                      {loading ? "Generating..." : "Generate"}
                    </button>
                  </div>
                </div>

                {/* ── INLINE ADD CATEGORY ── */}
                {/* A divided row inside the toolbar rather than a tinted block
                    of its own: it belongs to the button that opened it. */}
                {showAddCategory && (
                  <div className="flex items-center gap-2 border-t border-gray-200 bg-gray-50/60 px-3 py-1.5">
                    <FolderIcon className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                    <input
                      autoFocus
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleAddCategory();
                        if (e.key === "Escape") setShowAddCategory(false);
                      }}
                      placeholder="Category name (e.g. Vegetables, Dairy, Spices...)"
                      className="h-7 flex-1 border border-gray-200 bg-white px-2 text-[12px] outline-none focus:border-red-300"
                    />
                    <button
                      onClick={handleAddCategory}
                      className="flex h-7 items-center gap-1 bg-[#b10000] px-2 text-[11px] font-semibold text-white transition hover:bg-[#950000]"
                    >
                      <PlusIcon className="h-3 w-3" /> Add
                    </button>
                    <button
                      onClick={() => setShowAddCategory(false)}
                      aria-label="Cancel adding a category"
                      className="flex h-7 w-7 items-center justify-center border border-gray-200 bg-white text-gray-500 hover:bg-gray-50"
                    >
                      <XMarkIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </Panel>

              {/* ================= EMPTY ================= */}
              {categoryCount === 0 && (
                <Panel>
                  <div className="flex flex-wrap items-center gap-2 px-3 py-3">
                    <p className="text-[11px] text-gray-400">
                      No ingredients yet — generate them automatically from your
                      menu, or add categories manually.
                    </p>
                    <button
                      onClick={() => {
                        setShowAddCategory(true);
                        setNewCategoryName("");
                      }}
                      className="flex items-center gap-1 border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-700 transition hover:bg-gray-50"
                    >
                      <PlusIcon className="h-3 w-3" /> Add Category Manually
                    </button>
                    <button
                      onClick={handleGenerate}
                      disabled={loading}
                      className="flex items-center gap-1 bg-[#b10000] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000] disabled:opacity-60"
                    >
                      <SparklesIcon className="h-3 w-3" />
                      {loading ? "Generating..." : "Generate with AI"}
                    </button>
                  </div>
                </Panel>
              )}

              {/* ================= INVENTORY ================= */}

              {ingredients && categoryCount > 0 && (
                <div className="space-y-2">
                  {Object.entries(ingredients).map(
                    ([category, rawItems]: any) => {
                      const items = Array.isArray(rawItems) ? rawItems : [];
                      // Same test as the header tally, so the two can never
                      // disagree — and now sourced from the server's own
                      // isAiGenerated rather than from session state.
                      const isManual = !generated(category);

                      return (
                        <Panel
                          key={category}
                          title={category}
                          icon={FolderIcon}
                          iconClass="text-[#b10000]"
                          trailing={
                            <div className="flex shrink-0 items-center gap-1.5">
                              {/* Provenance as a dot plus a word, not a tinted
                                  pill: with one per category the pills were the
                                  loudest thing on the screen, and origin is the
                                  least of what you need from this header. */}
                              <span
                                className={`flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide ${isManual ? "text-emerald-700" : "text-[#b10000]"}`}
                              >
                                <span
                                  className={`h-2 w-2 shrink-0 ${isManual ? "bg-emerald-600" : "bg-[#b10000]"}`}
                                />
                                {isManual ? "Manual" : "AI Generated"}
                              </span>

                              <Tally>
                                <span className="tabular-nums">{items.length}</span> Ingredients
                              </Tally>

                              <button
                                type="button"
                                onClick={() => handleAddIngredient(category)}
                                className="bg-[#b10000] px-1.5 py-0.5 text-[11px] font-semibold text-white transition hover:bg-[#950000]"
                              >
                                + Add Ingredient
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDeleteCategory(category)}
                                className="flex h-5 w-5 items-center justify-center border border-danger-200 text-danger-600 transition hover:bg-danger-50"
                                title="Delete category"
                                aria-label={`Delete the ${category} category`}
                              >
                                <XMarkIcon className="h-3 w-3" />
                              </button>
                            </div>
                          }
                        >
                          {/* TABLE */}

                          <div className="overflow-x-auto">
                            <MobileTableCards>
                            <table className="min-w-full text-[12px]">
                              {/* HEAD */}

                              <thead className="border-b border-gray-200 bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                                <tr>
                                  <th className="px-3 py-1.5 text-left">Ingredient</th>
                                  {/* The four figure columns are right-aligned,
                                      header and input alike, so a category's
                                      quantities and prices can be read straight
                                      down the column. */}
                                  <th className="px-3 py-1.5 text-right">Qty</th>
                                  <th className="px-3 py-1.5 text-left">Unit</th>
                                  <th className="px-3 py-1.5 text-right">Purchase</th>
                                  <th className="px-3 py-1.5 text-right">Unit Price</th>
                                  <th className="px-3 py-1.5 text-right">Reorder At</th>
                                  <th className="px-3 py-1.5 text-left">Vendor</th>
                                  <th className="px-3 py-1.5 text-right">Action</th>
                                </tr>
                              </thead>

                              {/* BODY */}

                              <tbody>
                                {items.length > 0 ? (
                                  items.map((item: any, index: number) => {
                                    // Keyed by array index while removal filters
                                    // by index: deleting a mid-list row made
                                    // React reuse the row above's inputs, so
                                    // focus, selection and an in-flight IME
                                    // composition carried on in the wrong
                                    // ingredient. Server rows have an id; rows
                                    // created in the editor carry __rowKey.
                                    const rowKey =
                                      item?.__rowKey ??
                                      (item?.id != null
                                        ? `id-${item.id}`
                                        : `${category}-${index}`);
                                    const lowStock = isBelowReorderLevel(item);
                                    const unitPrice = formatUnitPrice(
                                      item?.pricePerUnit,
                                    );
                                    const vendorSelection =
                                      resolveVendorSelection(item, vendors);

                                    return (
                                    <tr
                                      key={rowKey}
                                      className="border-b border-gray-100 transition hover:bg-gray-50/70"
                                    >
                                      {/* INGREDIENT */}

                                      <td className="px-3 py-1.5">
                                        <input
                                          value={item?.name || ""}
                                          onChange={(e) =>
                                            handleFieldChange(
                                              category,
                                              index,
                                              "name",
                                              e.target.value,
                                            )
                                          }
                                          className="h-7 w-full border border-gray-200 bg-white px-2 text-[12px] font-medium outline-none focus:border-red-300"
                                        />
                                      </td>

                                      {/* QTY */}

                                      <td className="px-3 py-1.5 text-right">
                                        <div className="flex items-center justify-end gap-1.5">
                                          {/* The low-stock signal: Reorder At was
                                              editable here and compared against
                                              nothing, so the one screen where
                                              stock is actually typed in gave no
                                              warning at all. A dot and a red
                                              figure, like the provenance mark
                                              above — not a filled row. */}
                                          {lowStock && (
                                            <span
                                              role="img"
                                              aria-label={`${item?.name || "This ingredient"} is at or below its reorder level`}
                                              title="At or below reorder level"
                                              className="h-2 w-2 shrink-0 bg-[#b10000]"
                                            />
                                          )}
                                          <input
                                            type="number" {...nonNegative}
                                            /* `|| ""` blanked a genuine 0 —
                                               "none left" showed as "never
                                               counted". */
                                            value={item?.quantity ?? ""}
                                            onChange={(e) =>
                                              handleFieldChange(
                                                category,
                                                index,
                                                "quantity",
                                                e.target.value,
                                              )
                                            }
                                            className={`h-7 w-16 border border-gray-200 bg-white px-2 text-right text-[12px] tabular-nums outline-none focus:border-red-300 ${lowStock ? "font-semibold text-[#b10000]" : ""}`}
                                          />
                                        </div>
                                      </td>

                                      {/* UNIT */}

                                      <td className="px-3 py-1.5">
                                        <select
                                          value={item?.unit || "Kg"}
                                          onChange={(e) =>
                                            handleFieldChange(
                                              category,
                                              index,
                                              "unit",
                                              e.target.value,
                                            )
                                          }
                                          className="h-7 border border-gray-200 bg-white px-2 text-[12px] outline-none focus:border-red-300"
                                        >
                                          <option>Kg</option>
                                          <option>Gram</option>
                                          <option>Litre</option>
                                          <option>Ml</option>
                                          <option>Piece</option>
                                        </select>
                                      </td>

                                      {/* PURCHASE */}

                                      <td className="px-3 py-1.5 text-right">
                                        <input
                                          type="number" {...nonNegative}
                                          /* Same `||` as above: a purchase
                                             genuinely recorded as 0 must not
                                             read as an empty box. */
                                          value={item?.purchasePrice ?? ""}
                                          onChange={(e) =>
                                            handleFieldChange(
                                              category,
                                              index,
                                              "purchasePrice",
                                              e.target.value,
                                            )
                                          }
                                          className="h-7 w-20 border border-gray-200 bg-white px-2 text-right text-[12px] tabular-nums outline-none focus:border-red-300"
                                        />
                                      </td>

                                      {/* PRICE */}

                                      <td className="px-3 py-1.5 text-right">
                                        <div className="flex items-center justify-end gap-1.5">
                                          {/* Was `₹{item?.pricePerUnit || 0}`,
                                              which printed ₹0 for an ingredient
                                              nobody had priced — "this is free"
                                              rather than "unknown" — and made a
                                              real ₹0 indistinguishable from it.
                                              Unpriced is a dash. */}
                                          <span
                                            className={`text-[12px] font-bold tabular-nums ${unitPrice === "—" ? "text-gray-400" : "text-gray-900"}`}
                                          >
                                            {unitPrice}
                                          </span>
                                          {item?.id && (
                                            <button
                                              type="button"
                                              title="Update price / view history"
                                              onClick={() =>
                                                openPriceHistory(
                                                  category,
                                                  index,
                                                  item,
                                                )
                                              }
                                              className="border border-gray-200 px-1.5 py-0.5 text-[10px] font-semibold text-gray-700 transition hover:bg-gray-50"
                                            >
                                              History
                                            </button>
                                          )}
                                        </div>
                                      </td>

                                      {/* REORDER LEVEL */}

                                      <td className="px-3 py-1.5 text-right">
                                        <input
                                          type="number" {...nonNegative}
                                          placeholder="e.g. 5"
                                          value={item?.reorderLevel ?? ""}
                                          onChange={(e) =>
                                            handleFieldChange(
                                              category,
                                              index,
                                              "reorderLevel",
                                              e.target.value,
                                            )
                                          }
                                          className="h-7 w-20 border border-gray-200 bg-white px-2 text-right text-[12px] tabular-nums outline-none focus:border-red-300"
                                        />
                                      </td>

                                      {/* VENDOR */}

                                      <td className="px-3 py-1.5">
                                        {/* A saved vendor missing from the
                                            branch-scoped list — which is what a
                                            branch switch produces — used to fall
                                            back to "Select Vendor" while the row
                                            kept the id and saved it back. The
                                            drift gets an option of its own, so
                                            what is attached is on screen instead
                                            of only in the payload. */}
                                        <select
                                          value={vendorSelection.value}
                                          title={
                                            vendorSelection.attached &&
                                            !vendorSelection.known
                                              ? "This ingredient is still attached to a vendor that is not in the selected branch"
                                              : undefined
                                          }
                                          onChange={(e) =>
                                            handleFieldChange(
                                              category,
                                              index,
                                              "vendorId",
                                              e.target.value,
                                            )
                                          }
                                          className={`h-7 min-w-[160px] border bg-white px-2 text-[12px] outline-none focus:border-red-300 ${
                                            vendorSelection.attached &&
                                            !vendorSelection.known
                                              ? "border-amber-300 font-semibold text-amber-700"
                                              : "border-gray-200 text-gray-700"
                                          }`}
                                        >
                                          <option value="">
                                            Select Vendor
                                          </option>

                                          {vendorSelection.attached &&
                                            !vendorSelection.known && (
                                              <option
                                                value={vendorSelection.value}
                                              >
                                                {vendorSelection.label}
                                              </option>
                                            )}

                                          {vendors.map((vendor: any) => (
                                            <option
                                              key={vendor.id}
                                              value={vendor.id}
                                            >
                                              {vendor.name} •{" "}
                                              {vendor.phone || "No Phone"}
                                            </option>
                                          ))}
                                        </select>
                                      </td>

                                      {/* REMOVE */}

                                      <td className="px-3 py-1.5 text-right">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleRemoveIngredient(
                                              category,
                                              index,
                                            )
                                          }
                                          className="border border-danger-200 px-1.5 py-0.5 text-[11px] font-semibold text-danger-600 transition hover:bg-danger-50"
                                        >
                                          Remove
                                        </button>
                                      </td>
                                    </tr>
                                    );
                                  })
                                ) : (
                                  <tr>
                                    {/* colSpan was 7 against eight columns, so
                                        this line stopped short of the table's
                                        right edge. */}
                                    <td
                                      colSpan={8}
                                      className="px-3 py-3 text-center text-[11px] text-gray-400"
                                    >
                                      No ingredients found
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                            </MobileTableCards>
                          </div>
                        </Panel>
                      );
                    },
                  )}

                  {/* SAVE */}

                  <div className="flex justify-end">
                    <button
                      onClick={handleSave}
                      className="flex items-center gap-1.5 bg-[#b10000] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000]"
                    >
                      <CloudArrowUpIcon className="h-3.5 w-3.5" />
                      Save Ingredients
                    </button>
                  </div>
                </div>
              )}

              {/* PRICE HISTORY / UPDATE MODAL */}
              {priceHistoryModal.open && (
                <div
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
                  onClick={() =>
                    setPriceHistoryModal((prev) => ({ ...prev, open: false }))
                  }
                >
                  <div
                    className="w-full max-w-md border border-gray-200 bg-white p-3 shadow-xl max-h-[90vh] overflow-y-auto"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <h3 className="text-[13px] font-bold text-gray-900">
                        {priceHistoryModal.ingredientName} — Price
                      </h3>
                      <button
                        onClick={() =>
                          setPriceHistoryModal((prev) => ({
                            ...prev,
                            open: false,
                          }))
                        }
                        aria-label="Close price history"
                        className="flex h-6 w-6 items-center justify-center border border-gray-200 text-gray-500 hover:bg-gray-50"
                      >
                        <XMarkIcon className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="space-y-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-gray-500">
                          Update Price/Unit (₹)
                        </label>
                        <div className="flex gap-1.5">
                          <input
                            type="number" {...nonNegative}
                            value={priceHistoryModal.newPrice}
                            onChange={(e) =>
                              setPriceHistoryModal((prev) => ({
                                ...prev,
                                newPrice: e.target.value,
                              }))
                            }
                            placeholder="New price per unit"
                            className="h-7 flex-1 border border-gray-200 bg-white px-2 text-right text-[12px] tabular-nums outline-none focus:border-red-300"
                          />
                          <button
                            onClick={handleUpdateIngredientPrice}
                            className="h-7 bg-[#b10000] px-2 text-[11px] font-semibold text-white transition hover:bg-[#950000]"
                          >
                            Update
                          </button>
                        </div>
                      </div>

                      <div>
                        <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-gray-500">
                          History
                        </p>
                        {/* One divided list rather than a stack of separate
                            tinted cards, so a long history reads as a ledger. */}
                        <div className="max-h-56 divide-y divide-gray-100 overflow-y-auto border border-gray-200">
                          {priceHistoryModal.loading && (
                            <p className="px-2 py-1.5 text-[11px] text-gray-400">
                              Loading...
                            </p>
                          )}
                          {!priceHistoryModal.loading &&
                            priceHistoryModal.history.length === 0 && (
                              <p className="px-2 py-1.5 text-[11px] text-gray-400">
                                No price changes recorded yet
                              </p>
                            )}
                          {priceHistoryModal.history.map((h: any) => (
                            <div
                              key={h.id}
                              className="flex items-center justify-between gap-2 px-2 py-1.5 text-[11px]"
                            >
                              <span className="tabular-nums text-gray-500">
                                {new Date(h.createdAt).toLocaleDateString()}
                              </span>
                              <span className="font-semibold tabular-nums text-gray-900">
                                ₹{h.oldPrice ?? "—"} → ₹{h.newPrice}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
  );
}
