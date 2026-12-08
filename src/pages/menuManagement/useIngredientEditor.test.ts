import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { authenticatedState, hookWrapper } from "@/test/test-utils";
import { confirmAction } from "@/utils/confirmAction";
import { notify } from "@/utils/notify";
import {
  formatUnitPrice,
  isBelowReorderLevel,
  isGeneratedCategory,
  resolveVendorSelection,
  useIngredientEditor,
} from "./useIngredientEditor";

vi.mock("@/utils/confirmAction", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/utils/confirmAction")>()),
  confirmAction: vi.fn(),
}));

vi.mock("@/utils/notify", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/utils/notify")>()),
  notify: vi.fn(),
}));

/**
 * The ingredient stock draft: a map of category name to a list of editable
 * rows, and the handlers that add, remove and edit them.
 *
 * The one piece of real business logic in here is the unit price. Someone types
 * what they paid and how much they got, and pricePerUnit is derived from the
 * two — which then feeds every recipe cost, every food-cost percentage and
 * every margin in the app. It is worth knowing exactly when it recomputes and
 * when it does not.
 */

const render = () => {
  const { Wrapper } = hookWrapper(authenticatedState());
  return renderHook(() => useIngredientEditor(() => {}), { wrapper: Wrapper });
};

const row = (over: Record<string, unknown> = {}) => ({
  name: "Rice",
  quantity: "",
  unit: "Kg",
  purchasePrice: "",
  pricePerUnit: "",
  ...over,
});

/** Seeds the draft, then runs `act`ions against it. */
const withDraft = (draft: Record<string, any[]>) => {
  const hook = render();
  act(() => hook.result.current.setIngredients(draft));
  return hook;
};

/**
 * Stands in for the frozen objects RTK Query hands out. The editor used to
 * write into its own previous state, which only survived because the page
 * happens to seed fresh row objects — freezing is how that assumption gets
 * tested rather than relied on.
 */
const deepFreeze = (value: any): any => {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(notify).mockClear();
  vi.mocked(confirmAction).mockReset();
});

describe("useIngredientEditor — rows", () => {
  it("puts a blank row at the top of the category, defaulting to Kg", () => {
    const hook = withDraft({ Grains: [row()] });
    act(() => hook.result.current.handleAddIngredient("Grains"));

    const rows = hook.result.current.ingredients.Grains;
    expect(rows).toHaveLength(2);
    expect(rows[1]).toEqual(row());
    expect(rows[0]).toMatchObject({
      name: "",
      quantity: "",
      unit: "Kg",
      purchasePrice: "",
      pricePerUnit: "",
    });
  });

  it("stamps a new row with a key of its own, distinct from its neighbours'", () => {
    // Rows are keyed by this in the table because removal filters by index:
    // keyed by index, deleting a mid-list row hands the row above's inputs —
    // focus, selection, a half-typed IME composition — to a different
    // ingredient. Rows loaded from the server key on their id instead.
    const hook = withDraft({ Grains: [row()] });
    act(() => hook.result.current.handleAddIngredient("Grains"));
    act(() => hook.result.current.handleAddIngredient("Grains"));

    const rows = hook.result.current.ingredients.Grains;
    expect(typeof rows[0].__rowKey).toBe("string");
    expect(rows[0].__rowKey).not.toBe(rows[1].__rowKey);
  });

  it("removes the row at an index and leaves the rest in order", () => {
    const hook = withDraft({
      Grains: [row({ name: "Rice" }), row({ name: "Wheat" }), row({ name: "Ragi" })],
    });
    act(() => hook.result.current.handleRemoveIngredient("Grains", 1));

    expect(hook.result.current.ingredients.Grains.map((r: any) => r.name)).toEqual([
      "Rice",
      "Ragi",
    ]);
  });

  it("leaves other categories alone when removing", () => {
    const hook = withDraft({ Grains: [row()], Dairy: [row({ name: "Milk" })] });
    act(() => hook.result.current.handleRemoveIngredient("Grains", 0));

    expect(hook.result.current.ingredients.Grains).toEqual([]);
    expect(hook.result.current.ingredients.Dairy).toHaveLength(1);
  });
});

describe("useIngredientEditor — categories", () => {
  it("adds a category as an empty list and clears the input", () => {
    const hook = withDraft({ Grains: [row()] });
    act(() => hook.result.current.setNewCategoryName("  Spices  "));
    act(() => hook.result.current.handleAddCategory());

    // Trimmed, so the key is not "  Spices  ".
    expect(hook.result.current.ingredients.Spices).toEqual([]);
    expect(hook.result.current.newCategoryName).toBe("");
    expect(hook.result.current.showAddCategory).toBe(false);
  });

  it("records it as manually added, which is how the UI tells them apart", () => {
    const hook = withDraft({});
    act(() => hook.result.current.setNewCategoryName("Spices"));
    act(() => hook.result.current.handleAddCategory());

    expect(hook.result.current.manualCategories.has("Spices")).toBe(true);
  });

  it("ignores a blank or whitespace-only name", () => {
    const hook = withDraft({});
    act(() => hook.result.current.setNewCategoryName("   "));
    act(() => hook.result.current.handleAddCategory());

    expect(Object.keys(hook.result.current.ingredients)).toEqual([]);
  });

  it("refuses a duplicate rather than replacing the rows under it", () => {
    const hook = withDraft({ Grains: [row({ name: "Rice" })] });
    act(() => hook.result.current.setNewCategoryName("Grains"));
    act(() => hook.result.current.handleAddCategory());

    // The existing row survives; without the guard this would have blanked it.
    expect(hook.result.current.ingredients.Grains).toHaveLength(1);
    // A warning rather than an error: nothing broke, the name is just taken.
    expect(notify).toHaveBeenCalledWith("Category already exists", "warning");
  });

  it("also refuses a duplicate of an *empty* category", () => {
    // The guard is `ingredients[name] !== undefined`, not a truthiness check,
    // because an empty category still exists.
    //
    // Asserting on the keys alone would not catch a regression here — adding
    // "Grains" again would set it to [] and the keys would look identical. What
    // distinguishes the two is the early return: it leaves the typed name in
    // the input, where a successful add clears it.
    const hook = withDraft({ Grains: [] });
    act(() => hook.result.current.setNewCategoryName("Grains"));
    act(() => hook.result.current.handleAddCategory());

    expect(Object.keys(hook.result.current.ingredients)).toEqual(["Grains"]);
    expect(hook.result.current.newCategoryName).toBe("Grains");
    expect(hook.result.current.manualCategories.has("Grains")).toBe(false);
  });

  it("deletes a category and its rows once confirmed", async () => {
    vi.mocked(confirmAction).mockResolvedValue(true);
    const hook = withDraft({ Grains: [row()], Dairy: [row()] });
    await act(() => hook.result.current.handleDeleteCategory("Grains"));

    expect(Object.keys(hook.result.current.ingredients)).toEqual(["Dairy"]);
  });

  it("keeps everything when the confirmation is declined", async () => {
    // The whole point of the guard: declining must leave the draft untouched.
    vi.mocked(confirmAction).mockResolvedValue(false);
    const hook = withDraft({ Grains: [row()], Dairy: [row()] });
    await act(() => hook.result.current.handleDeleteCategory("Grains"));

    expect(Object.keys(hook.result.current.ingredients)).toEqual(["Grains", "Dairy"]);
  });

  it("asks before deleting, naming the category", async () => {
    vi.mocked(confirmAction).mockResolvedValue(false);
    const hook = withDraft({ Grains: [row()] });
    await act(() => hook.result.current.handleDeleteCategory("Grains"));

    expect(confirmAction).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Delete the "Grains" category?' }),
    );
  });
});

describe("useIngredientEditor — the derived unit price", () => {
  it("works out price per unit from what was paid and how much arrived", () => {
    // ₹1,200 for 20 Kg is ₹60/Kg, and that figure is what every recipe cost in
    // the app is computed from.
    const hook = withDraft({ Grains: [row()] });
    act(() => hook.result.current.handleFieldChange("Grains", 0, "quantity", "20"));
    act(() => hook.result.current.handleFieldChange("Grains", 0, "purchasePrice", "1200"));

    expect(hook.result.current.ingredients.Grains[0].pricePerUnit).toBe("60.00");
  });

  it("rounds to two decimals", () => {
    const hook = withDraft({ Grains: [row()] });
    act(() => hook.result.current.handleFieldChange("Grains", 0, "quantity", "3"));
    act(() => hook.result.current.handleFieldChange("Grains", 0, "purchasePrice", "100"));

    expect(hook.result.current.ingredients.Grains[0].pricePerUnit).toBe("33.33");
  });

  it("recomputes when either input changes", () => {
    const hook = withDraft({ Grains: [row({ quantity: "20", purchasePrice: "1200" })] });
    act(() => hook.result.current.handleFieldChange("Grains", 0, "quantity", "10"));

    expect(hook.result.current.ingredients.Grains[0].pricePerUnit).toBe("120.00");
  });

  it("clears the derived price when an input goes to zero", () => {
    // The recompute used to be guarded on both being > 0, so a zeroed quantity
    // kept the last derived figure — on screen *and* in the save payload,
    // where it went on feeding every recipe cost in the app. A figure that no
    // longer follows from its inputs is worse than no figure.
    const hook = withDraft({ Grains: [row({ quantity: "20", purchasePrice: "1200" })] });
    act(() => hook.result.current.handleFieldChange("Grains", 0, "quantity", "20"));
    expect(hook.result.current.ingredients.Grains[0].pricePerUnit).toBe("60.00");

    act(() => hook.result.current.handleFieldChange("Grains", 0, "quantity", "0"));
    expect(hook.result.current.ingredients.Grains[0].pricePerUnit).toBe("");
  });

  it("clears it when the quantity is emptied outright", () => {
    // Emptying the box is the commonest way to get there — the old guard read
    // `Number("")` as 0 and simply skipped the recompute.
    const hook = withDraft({ Grains: [row({ quantity: "20", purchasePrice: "1200" })] });
    act(() => hook.result.current.handleFieldChange("Grains", 0, "quantity", "20"));
    act(() => hook.result.current.handleFieldChange("Grains", 0, "quantity", ""));

    expect(hook.result.current.ingredients.Grains[0].pricePerUnit).toBe("");
  });

  it("clears it when the purchase price is emptied", () => {
    const hook = withDraft({ Grains: [row({ quantity: "20", purchasePrice: "1200" })] });
    act(() => hook.result.current.handleFieldChange("Grains", 0, "purchasePrice", "1200"));
    act(() => hook.result.current.handleFieldChange("Grains", 0, "purchasePrice", ""));

    expect(hook.result.current.ingredients.Grains[0].pricePerUnit).toBe("");
  });

  it("leaves a price the server supplied alone when an unrelated field is edited", () => {
    // Only the two inputs it is derived from settle the unit price. A stocked-
    // out ingredient the server priced at ₹60 must not lose that price because
    // someone corrected its spelling.
    const hook = withDraft({
      Grains: [row({ name: "Rce", quantity: "0", pricePerUnit: "60.00" })],
    });
    act(() => hook.result.current.handleFieldChange("Grains", 0, "name", "Rice"));

    expect(hook.result.current.ingredients.Grains[0].pricePerUnit).toBe("60.00");
  });

  it("does not derive anything from a non-numeric entry", () => {
    const hook = withDraft({ Grains: [row()] });
    act(() => hook.result.current.handleFieldChange("Grains", 0, "quantity", "abc"));
    act(() => hook.result.current.handleFieldChange("Grains", 0, "purchasePrice", "1200"));

    expect(hook.result.current.ingredients.Grains[0].pricePerUnit).toBe("");
  });

  it("writes the field it was given, price or not", () => {
    const hook = withDraft({ Grains: [row()] });
    act(() => hook.result.current.handleFieldChange("Grains", 0, "name", "Basmati"));
    act(() => hook.result.current.handleFieldChange("Grains", 0, "unit", "gram"));

    expect(hook.result.current.ingredients.Grains[0]).toMatchObject({
      name: "Basmati",
      unit: "gram",
    });
  });

  it("edits only the row it was pointed at", () => {
    const hook = withDraft({ Grains: [row({ name: "Rice" }), row({ name: "Wheat" })] });
    act(() => hook.result.current.handleFieldChange("Grains", 1, "name", "Atta"));

    expect(hook.result.current.ingredients.Grains.map((r: any) => r.name)).toEqual([
      "Rice",
      "Atta",
    ]);
  });
});

describe("useIngredientEditor — editing does not write into the previous state", () => {
  /**
   * `updated[category][index][field] = value` on a shallow copy edited the
   * previous state's row object and its array in place — both are the same
   * references. It survived only because the page seeds fresh row objects
   * rather than handing RTK Query's frozen cache straight in; hand it frozen
   * data and it throws, which is how a blank page was shipped elsewhere here.
   */
  it("edits a frozen draft without throwing or mutating it", () => {
    const draft = deepFreeze({
      Grains: [row({ name: "Rice" }), row({ name: "Wheat" })],
    });
    const hook = withDraft(draft);

    expect(() =>
      act(() => hook.result.current.handleFieldChange("Grains", 0, "name", "Basmati")),
    ).not.toThrow();

    // The draft handed in is untouched...
    expect(draft.Grains[0].name).toBe("Rice");
    // ...and the new state is a different row in a different array.
    expect(hook.result.current.ingredients.Grains[0].name).toBe("Basmati");
    expect(hook.result.current.ingredients.Grains).not.toBe(draft.Grains);
    expect(hook.result.current.ingredients.Grains[0]).not.toBe(draft.Grains[0]);
  });

  it("keeps the identity of the rows it did not touch", () => {
    // Copying every row on every keystroke would re-render the whole category.
    const draft = deepFreeze({
      Grains: [row({ name: "Rice" }), row({ name: "Wheat" })],
      Dairy: [row({ name: "Milk" })],
    });
    const hook = withDraft(draft);
    act(() => hook.result.current.handleFieldChange("Grains", 0, "name", "Basmati"));

    expect(hook.result.current.ingredients.Grains[1]).toBe(draft.Grains[1]);
    expect(hook.result.current.ingredients.Dairy).toBe(draft.Dairy);
  });

  it("derives the unit price on a frozen row too", () => {
    // The old code assigned `item.pricePerUnit` straight onto the frozen row.
    const draft = deepFreeze({ Grains: [row({ purchasePrice: "1200" })] });
    const hook = withDraft(draft);

    expect(() =>
      act(() => hook.result.current.handleFieldChange("Grains", 0, "quantity", "20")),
    ).not.toThrow();
    expect(hook.result.current.ingredients.Grains[0].pricePerUnit).toBe("60.00");
    expect(draft.Grains[0].pricePerUnit).toBe("");
  });

  it("removes from a frozen draft without mutating it", () => {
    const draft = deepFreeze({ Grains: [row({ name: "Rice" }), row({ name: "Wheat" })] });
    const hook = withDraft(draft);

    expect(() =>
      act(() => hook.result.current.handleRemoveIngredient("Grains", 0)),
    ).not.toThrow();
    expect(draft.Grains).toHaveLength(2);
    expect(hook.result.current.ingredients.Grains).toHaveLength(1);
  });

  it("ignores a row index that is not there rather than creating one", () => {
    const hook = withDraft({ Grains: [row()] });
    act(() => hook.result.current.handleFieldChange("Grains", 4, "name", "Ghost"));

    expect(hook.result.current.ingredients.Grains).toHaveLength(1);
  });
});

describe("formatUnitPrice", () => {
  /**
   * `₹{item.pricePerUnit || 0}` said ₹0 for an ingredient nobody had priced
   * yet — which reads as "this one is free" — and printed a genuine ₹0 as
   * exactly the same string, so the two could not be told apart on screen.
   */
  it("shows a dash when nobody has priced the ingredient", () => {
    expect(formatUnitPrice("")).toBe("—");
    expect(formatUnitPrice(null)).toBe("—");
    expect(formatUnitPrice(undefined)).toBe("—");
  });

  it("shows a real zero as ₹0", () => {
    // Not a dash: somebody entered this figure and it is worth seeing.
    expect(formatUnitPrice(0)).toBe("₹0");
    expect(formatUnitPrice("0")).toBe("₹0");
  });

  it("prints a priced figure exactly as it was derived", () => {
    // Two decimals from the toFixed above; no reformatting on the way out.
    expect(formatUnitPrice("60.00")).toBe("₹60.00");
    expect(formatUnitPrice(60)).toBe("₹60");
  });

  it("treats an unreadable value as unpriced rather than printing ₹NaN", () => {
    expect(formatUnitPrice("abc")).toBe("—");
  });
});

describe("resolveVendorSelection", () => {
  const vendors = [
    { id: 1, name: "ABC Traders" },
    { id: 2, name: "Chennai Supplies" },
  ];

  it("selects nothing when no vendor is attached", () => {
    expect(resolveVendorSelection({ name: "Rice" }, vendors)).toMatchObject({
      value: "",
      attached: false,
    });
  });

  it("selects the saved vendor when the branch has it", () => {
    const selection = resolveVendorSelection({ vendorId: 2 }, vendors);
    expect(selection).toMatchObject({ value: "2", attached: true, known: true });
  });

  it("falls back to the vendor the row was loaded with", () => {
    const selection = resolveVendorSelection(
      { vendor: [{ vendor: { id: 1, name: "ABC Traders" } }] },
      vendors,
    );
    expect(selection).toMatchObject({ value: "1", known: true });
  });

  /**
   * The bug this exists for: the vendor list is branch-scoped, so switching
   * branches leaves rows carrying an id that is not in it. The select fell back
   * to "Select Vendor" while the draft kept the id and saving preserved it —
   * the user saw no vendor and had no way to know one was still attached.
   */
  it("still reports a saved vendor the branch does not have", () => {
    const selection = resolveVendorSelection({ vendorId: 99 }, vendors);
    expect(selection.value).toBe("99");
    expect(selection.attached).toBe(true);
    expect(selection.known).toBe(false);
    // Labelled so the drift is legible in the dropdown, not silent.
    expect(selection.label).toContain("not in this branch");
  });

  it("names the drifting vendor when the row carries its name", () => {
    const selection = resolveVendorSelection(
      { vendor: [{ vendor: { id: 99, name: "Old Mill Foods" } }] },
      vendors,
    );
    expect(selection.known).toBe(false);
    expect(selection.label).toContain("Old Mill Foods");
  });

  it("treats an empty vendor list as having nothing, not as a match", () => {
    expect(resolveVendorSelection({ vendorId: 1 }, []).known).toBe(false);
  });

  it("matches on the stringified id, which is what the DOM compares", () => {
    // `<option value={1}>` is value="1"; a number id must still select it.
    expect(resolveVendorSelection({ vendorId: "1" }, vendors).known).toBe(true);
    expect(resolveVendorSelection({ vendorId: 1 }, vendors).known).toBe(true);
  });
});

describe("isBelowReorderLevel", () => {
  it("flags a row at or under its reorder level", () => {
    expect(isBelowReorderLevel({ quantity: "5", reorderLevel: "5" })).toBe(true);
    expect(isBelowReorderLevel({ quantity: "2", reorderLevel: "5" })).toBe(true);
    // Nothing left is the loudest case of all.
    expect(isBelowReorderLevel({ quantity: "0", reorderLevel: "5" })).toBe(true);
  });

  it("leaves a well-stocked row unmarked", () => {
    expect(isBelowReorderLevel({ quantity: "20", reorderLevel: "5" })).toBe(false);
  });

  it("says nothing when either figure was never entered", () => {
    // A blank quantity is not "0 in stock", and a blank level is not
    // "reorder at 0" — `Number("")` being 0 would have claimed both.
    expect(isBelowReorderLevel({ quantity: "", reorderLevel: "5" })).toBe(false);
    expect(isBelowReorderLevel({ quantity: "0", reorderLevel: "" })).toBe(false);
    expect(isBelowReorderLevel({ quantity: "0" })).toBe(false);
    expect(isBelowReorderLevel({})).toBe(false);
  });
});

/**
 * Provenance used to be session-only, so "AI Generated" reverted to a lie on
 * every reload — and the column it should have read was stamped `true` by the
 * save endpoint whoever typed the row, so reading it would not have helped
 * until that was fixed too. Both ends are fixed; these pin the frontend half.
 */
describe("isGeneratedCategory", () => {
  const none = new Set<string>();

  it("reads the server's answer rather than assuming", () => {
    const rows = [{ id: 1, isAiGenerated: true }];
    expect(isGeneratedCategory(rows, "Grains", none)).toBe(true);
  });

  it("does not call a hand-entered category AI-generated", () => {
    const rows = [
      { id: 1, isAiGenerated: false },
      { id: 2, isAiGenerated: false },
    ];
    expect(isGeneratedCategory(rows, "Grains", none)).toBe(false);
  });

  it("calls a mixed category generated — some of it was", () => {
    const rows = [
      { id: 1, isAiGenerated: false },
      { id: 2, isAiGenerated: true },
    ];
    expect(isGeneratedCategory(rows, "Grains", none)).toBe(true);
  });

  it("makes no claim about a category nobody has saved yet", () => {
    // Unsaved rows have no id and so no server answer. Claiming either origin
    // here is guessing; the badge shows "Manual" because that is what the
    // person in front of it just did.
    expect(isGeneratedCategory([{ name: "Rice" }], "Grains", none)).toBe(false);
    expect(isGeneratedCategory([], "Grains", none)).toBe(false);
    expect(isGeneratedCategory(undefined, "Grains", none)).toBe(false);
  });

  it("lets a category created in this session override the default", () => {
    // Ingredient.isAiGenerated defaults to true, so a row saved before the
    // backend fix shipped still reads as generated. A category the user added
    // by hand in this session is known-manual regardless.
    const rows = [{ id: 1, isAiGenerated: true }];
    expect(isGeneratedCategory(rows, "Spices", new Set(["Spices"]))).toBe(false);
  });

  it("treats a row with no isAiGenerated field as generated, matching the column default", () => {
    expect(isGeneratedCategory([{ id: 1 }], "Grains", none)).toBe(true);
  });
});
