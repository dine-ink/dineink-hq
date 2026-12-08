import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import {
  authenticatedState,
  hookWrapper,
  jsonResponse,
  requestUrl,
} from "@/test/test-utils";
import { notify } from "@/utils/notify";
import { mappingRowKey, useIngredientMapping } from "./useIngredientMapping";

vi.mock("@/utils/notify", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/utils/notify")>()),
  notify: vi.fn(),
}));

/**
 * The recipe-cost arithmetic behind the Item Mapping tab.
 *
 * This is money: totalRecipeCost drives the food-cost percentage and the margin
 * shown against a menu item's selling price, and those are the numbers someone
 * prices a dish from.
 *
 * It used to be the second of three implementations of "what does this recipe
 * cost", and they did not agree: useInventoryAnalytics (Analytics, Reports)
 * compared the mapping's unit against the *ingredient's own*, the Item Mapping
 * table's Cost column did the same, and this hook switched on the mapping's
 * unit alone and assumed the price was per Kg or per Litre. The Cost column
 * therefore did not sum to the Recipe total printed above it.
 *
 * The arithmetic now lives in ./recipeCost and follows the unit-comparing rule,
 * so there is one answer. recipeCost.test.ts covers the conversions directly;
 * these cover the hook's own wiring on top of it.
 */

const render = (allIngredients: any[] = []) => {
  const { Wrapper } = hookWrapper(authenticatedState());
  return renderHook(() => useIngredientMapping([], () => {}, allIngredients), {
    wrapper: Wrapper,
  });
};

/** One mapping row: `unit` is the recipe's unit, `ingredient.unit` the stock's. */
const row = (over: Record<string, unknown> = {}) => ({
  quantity: 100,
  unit: "gm",
  ingredient: { id: 1, name: "Rice", unit: "Kg", pricePerUnit: 60 },
  ...over,
});

const withRows = (rows: any[], selected?: any, allIngredients: any[] = []) => {
  const hook = render(allIngredients);
  act(() => {
    hook.result.current.setIngredientMappings(rows);
    if (selected) hook.result.current.setSelectedMenuItem(selected);
  });
  return hook;
};

/**
 * A fetch whose POST never settles until the test says so, which is the only
 * way to observe the window the busy state exists for: between the click and
 * the response, where the second click used to land.
 */
let settlePost: ((response: Response | PromiseLike<Response>) => void) | null = null;
const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
  const url = requestUrl(input);
  const method = (input instanceof Request ? input.method : init?.method) || "GET";
  if (method === "POST") {
    return new Promise<Response>((resolve) => {
      settlePost = resolve;
    });
  }
  // The save refetches the mapped menu on success; answer it so the handler
  // gets all the way to its finally block.
  if (url.includes("/get-mapped-menu")) return jsonResponse({ success: true, data: [] });
  return jsonResponse({ success: true, data: [] });
});

/** Requests that actually reached the network, by method. */
const posted = () =>
  fetchMock.mock.calls.filter(([input, init]) => {
    const method = (input instanceof Request ? input.method : init?.method) || "GET";
    return method === "POST";
  });

beforeEach(() => {
  settlePost = null;
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(notify).mockClear();
});

describe("useIngredientMapping — recipe cost", () => {
  it("converts grams against a per-Kg price", () => {
    // 100g of rice at ₹60/Kg is ₹6.
    const { result } = withRows([row()]);
    expect(result.current.totalRecipeCost).toBeCloseTo(6, 5);
  });

  it("converts millilitres the same way", () => {
    const { result } = withRows([
      row({ unit: "ml", ingredient: { unit: "Litre", pricePerUnit: 200 } }),
    ]);
    expect(result.current.totalRecipeCost).toBeCloseTo(20, 5);
  });

  it("multiplies straight through for Kg and Litre", () => {
    const { result } = withRows([
      row({ quantity: 2, unit: "Kg" }),
      row({ quantity: 3, unit: "Litre", ingredient: { unit: "Litre", pricePerUnit: 100 } }),
    ]);
    expect(result.current.totalRecipeCost).toBeCloseTo(2 * 60 + 3 * 100, 5);
  });

  it("multiplies straight through for anything else, which is the piece case", () => {
    const { result } = withRows([
      row({ quantity: 4, unit: "piece", ingredient: { unit: "piece", pricePerUnit: 12 } }),
    ]);
    expect(result.current.totalRecipeCost).toBeCloseTo(48, 5);
  });

  it("skips a row with no ingredient attached", () => {
    const { result } = withRows([row({ ingredient: null }), row()]);
    expect(result.current.totalRecipeCost).toBeCloseTo(6, 5);
  });

  it("treats a missing quantity or price as zero", () => {
    const { result } = withRows([
      row({ quantity: null }),
      row({ ingredient: { unit: "Kg", pricePerUnit: null } }),
    ]);
    expect(result.current.totalRecipeCost).toBe(0);
  });

  it("sums every row", () => {
    const { result } = withRows([row(), row({ quantity: 200 }), row({ quantity: 50 })]);
    expect(result.current.totalRecipeCost).toBeCloseTo(6 + 12 + 3, 5);
  });
});

describe("useIngredientMapping — food cost and margin", () => {
  it("expresses the recipe cost as a percentage of the selling price", () => {
    // ₹6 of rice in a ₹100 dish.
    const { result } = withRows([row()], { id: 11, price: 100 });
    expect(result.current.foodCostPercentage).toBe("6.0");
    expect(result.current.margin).toBe("94.0");
  });

  it("returns a one-decimal string, not a number", () => {
    // Rendered directly, so a number here would print 6.000000000000001%.
    const { result } = withRows([row()], { id: 11, price: 100 });
    expect(typeof result.current.foodCostPercentage).toBe("string");
    expect(typeof result.current.margin).toBe("string");
  });

  /**
   * These two used to pin `0` for both figures — the fallback for "there is no
   * selling price to divide by". That is what the tab printed: "0% food cost"
   * and "0% margin" on a dish nobody has priced yet, as though both had been
   * measured. Each was wrong alone, and together they contradicted each other —
   * a recipe that costs nothing has a 100% margin, not 0%.
   *
   * `null` now means "not computable", and the tab renders it as an em dash.
   * The zero case below keeps the two apart: a recipe that genuinely costs
   * nothing against a real price still reports 0.0%.
   */
  it("gives null rather than dividing by an unpriced item", () => {
    const { result } = withRows([row()], { id: 11, price: 0 });
    expect(result.current.foodCostPercentage).toBeNull();
    expect(result.current.margin).toBeNull();
  });

  it("gives null when no item is selected at all", () => {
    const { result } = withRows([row()]);
    expect(result.current.foodCostPercentage).toBeNull();
    expect(result.current.margin).toBeNull();
  });

  it("still reports a real zero as 0.0, not as not-computable", () => {
    // A priced dish whose recipe is empty costs 0% of its price to make, and
    // keeps the whole ₹100 as margin. That is a measurement, not a blank.
    const { result } = withRows([], { id: 11, price: 100 });
    expect(result.current.foodCostPercentage).toBe("0.0");
    expect(result.current.margin).toBe("100.0");
  });
});

describe("useIngredientMapping — saving a mapping", () => {
  it("refuses to save with nothing selected, and says which precondition failed", async () => {
    // The payload dereferenced `selectedMenuItem.id`, so this threw a
    // TypeError into the catch and announced "Failed to save this recipe
    // mapping" — an error about the request, for a request never made.
    const { result } = withRows([row()]);

    await act(async () => {
      await result.current.handleSaveMapping();
    });

    expect(posted()).toHaveLength(0);
    expect(notify).toHaveBeenCalledWith(
      "Select a menu item before saving its recipe mapping.",
      "warning",
    );
    expect(result.current.mappingLoading).toBe(false);
  });

  it("reports itself busy while the save is in flight", async () => {
    const { result } = withRows([row()], { id: 11, price: 100 });

    let save: Promise<void> | undefined;
    await act(async () => {
      save = result.current.handleSaveMapping();
    });
    // The flag the Save button disables itself on. It was set here before and
    // returned to nobody, so the button stayed live for the whole round trip.
    expect(result.current.mappingLoading).toBe(true);

    await act(async () => {
      settlePost?.(await jsonResponse({ success: true, data: {} }));
      await save;
    });
    expect(result.current.mappingLoading).toBe(false);
  });

  it("drops a second save that lands while the first is still going", async () => {
    const { result } = withRows([row()], { id: 11, price: 100 });

    let save: Promise<void> | undefined;
    await act(async () => {
      save = result.current.handleSaveMapping();
    });
    await act(async () => {
      // The impatient second click. It used to post the same recipe again.
      await result.current.handleSaveMapping();
    });

    expect(posted()).toHaveLength(1);

    await act(async () => {
      settlePost?.(await jsonResponse({ success: true, data: {} }));
      await save;
    });
    // And once it has finished, saving is available again.
    expect(result.current.mappingLoading).toBe(false);
  });
});

describe("useIngredientMapping — AI suggestions", () => {
  it("refuses to suggest with nothing selected", async () => {
    // It posted `menuItemId: undefined` and reported the server's rejection as
    // though the model had failed to come up with a recipe.
    const { result } = withRows([]);

    await act(async () => {
      await result.current.handleAISuggest();
    });

    expect(posted()).toHaveLength(0);
    expect(notify).toHaveBeenCalledWith(
      "Select a menu item before asking for ingredient suggestions.",
      "warning",
    );
  });

  it("reports itself busy, and drops a second click, while suggesting", async () => {
    // Described in the hook as "a slow call behind a button" — long enough
    // that a second press is the natural thing to do, and each answer replaces
    // the whole draft, so two in flight means the slower one wins.
    const { result } = withRows([], { id: 11, price: 100 });

    let suggest: Promise<void> | undefined;
    await act(async () => {
      suggest = result.current.handleAISuggest();
    });
    expect(result.current.aiSuggesting).toBe(true);

    await act(async () => {
      await result.current.handleAISuggest();
    });
    expect(posted()).toHaveLength(1);

    await act(async () => {
      settlePost?.(await jsonResponse({ success: true, data: [] }));
      await suggest;
    });
    expect(result.current.aiSuggesting).toBe(false);
  });
});

describe("useIngredientMapping — row identity", () => {
  /**
   * The table keyed its rows by array index while Delete filtered by index, so
   * removing a row shifted every key below it: React kept the mounted inputs
   * and the values appeared to move up a row. Every row now carries a key of
   * its own, stamped as it goes into state.
   */
  it("gives every row a key, and a different one per row", () => {
    const { result } = withRows([row(), row(), row()]);
    const keys = result.current.ingredientMappings.map(mappingRowKey);
    expect(keys.every(Boolean)).toBe(true);
    expect(new Set(keys).size).toBe(3);
  });

  it("keeps a row's key when another row is deleted", () => {
    const { result } = withRows([row(), row({ quantity: 200 }), row({ quantity: 50 })]);
    const [, , third] = result.current.ingredientMappings.map(mappingRowKey);

    act(() => {
      result.current.setIngredientMappings((prev) => prev.filter((_, i) => i !== 0));
    });

    // The surviving row is the same row, at a new index. Keyed by index it
    // would have inherited the deleted row's key instead.
    expect(result.current.ingredientMappings.map(mappingRowKey)[1]).toBe(third);
  });

  it("keeps a row's key when one of its fields is edited", () => {
    const { result } = withRows([row()]);
    const before = mappingRowKey(result.current.ingredientMappings[0]);

    act(() => {
      result.current.setIngredientMappings((prev) =>
        prev.map((r) => ({ ...r, quantity: 250 })),
      );
    });

    expect(mappingRowKey(result.current.ingredientMappings[0])).toBe(before);
  });
});

/**
 * These two used to pin the divergence described at the top of this file, as
 * known-wrong behaviour that nobody had decided how to resolve. It is resolved
 * now: the arithmetic moved to ./recipeCost, which compares the recipe's unit
 * against the ingredient's own — the rule useInventoryAnalytics and the Item
 * Mapping table's Cost column were both already using. They pin the new answers
 * so the old ones cannot come back.
 */
describe("useIngredientMapping — the divergence with useInventoryAnalytics, resolved", () => {
  it("no longer divides by 1000 for an ingredient priced per gram", () => {
    // Stock priced per *gram*, recipe asks for 100 gm: the cost is 100 × price.
    // The old reduce switched on the recipe's unit alone, saw "gm", divided,
    // and reported a thousandth of the real cost — disagreeing with the Cost
    // column beside it and with Analytics.
    //
    // "gram" against "gm" is also the spelling case: units are free text on
    // the ingredient record, and matching the raw strings made these look like
    // two different units.
    const { result } = withRows([
      row({ quantity: 100, unit: "gm", ingredient: { unit: "gram", pricePerUnit: 0.06 } }),
    ]);
    expect(result.current.totalRecipeCost).toBeCloseTo(6, 5);
  });

  it("refuses to cost grams against a per-Litre price instead of guessing", () => {
    // Mass against volume needs a density nobody has recorded. The old pair of
    // implementations answered this 1000x apart — one divided, one multiplied
    // — and neither was right. It contributes nothing to the total now, and
    // the table marks the row rather than printing ₹0.00 as though it were
    // free.
    const { result } = withRows([
      row({ quantity: 100, unit: "gm", ingredient: { unit: "Litre", pricePerUnit: 60 } }),
    ]);
    expect(result.current.totalRecipeCost).toBe(0);
  });
});
