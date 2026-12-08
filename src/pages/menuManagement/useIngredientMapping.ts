import { useCallback, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { useAppDispatch, useAppSelector } from "@/store";
import {
  inventoryApi,
  useSaveMenuItemMappingMutation,
} from "@/store/api/inventoryApi";
import { useAiSuggestIngredientsMutation } from "@/store/api/ingredientsApi";
import { notify, notifySuccess } from "@/utils/notify";
import { recipeCost } from "./recipeCost";

/**
 * Which ingredients go into which menu item, and what that recipe costs.
 *
 * The Item Mapping tab borrowed twelve values from the page -- three pieces of
 * state, three handlers, two filtered lists and three derived costs. That is
 * the same signal useAddOns gave: the tab is not the owner, but the page was
 * not either, and threading twelve props down would only have moved the mess.
 *
 * Unlike useInventoryAnalytics this hook is not pure. It holds the selection,
 * fetches the mappings and writes them back, on purpose -- the mapping editor
 * is one stateful workflow, and separating the arithmetic from the state it is
 * computed over would leave two halves that only make sense together.
 *
 * The page still reads mappedItems, ingredientMappings and totalRecipeCost for
 * its AI alerts, and calls refresh() from its own load effect.
 */

/**
 * A stable identity for a row of the mapping editor.
 *
 * The table used to key its rows by array index. Delete filters by index too,
 * so removing the second of five rows shifted every row below it up one key:
 * React reused the mounted inputs under the old keys, and the quantity someone
 * had typed into row 5 appeared to jump into row 4. A row the user just added
 * has no server id to key on -- and a blank row has nothing distinguishing
 * about its contents either -- so one is stamped on here, at the single point
 * every list of rows passes through on its way into state.
 */
const ROW_KEY = "__rowKey";
let rowKeySeq = 0;

/** The React key for a mapping row. Stamped by setIngredientMappings below. */
export const mappingRowKey = (row: any): string => String(row?.[ROW_KEY] ?? "");

const withRowKeys = (rows: any[]): any[] =>
  (Array.isArray(rows) ? rows : []).map((row: any) =>
    // Rows that already carry a key keep their object identity, so editing one
    // field does not look to React like a brand-new row.
    row && typeof row === "object" && row[ROW_KEY]
      ? row
      : { ...(row || {}), [ROW_KEY]: `row-${++rowKeySeq}` },
  );

export function useIngredientMapping(
  menuItems: any[],
  // The mapping fetch returns the menu items with their mappings attached, so
  // it refreshes the page's own list as a side effect. Passed in rather than
  // duplicated: one list, one owner.
  setMenuItems: (items: any[]) => void,
  // The live ingredient list, for pricing. The reduce below used to cost rows
  // from the copy the server embedded on each row, which a row the user just
  // added does not have -- see resolveIngredient in ./recipeCost.
  allIngredients: any[] = [],
) {
  const { user } = useAppSelector((s) => s.auth);
  const dispatch = useAppDispatch();

  const [saveMenuItemMapping] = useSaveMenuItemMappingMutation();
  const [aiSuggestIngredients] = useAiSuggestIngredientsMutation();

  const [selectedMenuItem, setSelectedMenuItem] = useState<any>(null);
  // Read by the tab now. It was set on every save and returned to nobody, so
  // the Save button looked idle for the whole round trip and took as many
  // clicks as it was given -- each one a second write of the same recipe.
  const [mappingLoading, setMappingLoading] = useState(false);
  // The AI suggestion is the slowest thing on the tab, and it replaces the
  // draft wholesale. Two in flight means whichever answers last wins.
  const [aiSuggesting, setAiSuggesting] = useState(false);
  const [ingredientMappings, setMappingRows] = useState<any[]>([]);

  /**
   * The setter the tab and the handlers below all use. It exists only to stamp
   * row keys (see withRowKeys) on whatever goes in -- rows from the server, the
   * blank row the + button adds, and a whole recipe from the AI -- so that every
   * row in state has an identity before it is ever rendered.
   */
  const setIngredientMappings = useCallback<Dispatch<SetStateAction<any[]>>>(
    (update) =>
      setMappingRows((prev) =>
        withRowKeys(typeof update === "function" ? update(prev) : update),
      ),
    [],
  );

  // `disabled` on the button is the first line of defence, but a click landing
  // in the same tick as the one that started the request sees the old state.
  // A ref is settled the moment the first click reads it.
  const savingRef = useRef(false);
  const suggestingRef = useRef(false);

  const mappedItems = menuItems.filter(
    (item: any) => item.menuItemIngredients?.length > 0,
  );
  const unmappedItems = menuItems.filter(
    (item: any) =>
      !item.menuItemIngredients || item.menuItemIngredients.length === 0,
  );

  const handleAddMappingIngredient = () => {
    setIngredientMappings([
      {
        ingredientId: "",
        ingredient: null,
        quantity: "",
        unit: "gm",
        wastage: 0,
      },
      ...ingredientMappings,
    ]);
  };

  const handleSaveMapping = async () => {
    // The payload read `selectedMenuItem.id` outright: with nothing picked it
    // threw a TypeError before any request was made and landed in the catch
    // below as "Failed to save this recipe mapping" -- a save that never
    // happened, reported as a save that failed. Same shape as handleSaveSop.
    if (!selectedMenuItem?.id) {
      notify("Select a menu item before saving its recipe mapping.", "warning");
      return;
    }
    if (savingRef.current) return;

    try {
      savingRef.current = true;
      setMappingLoading(true);

      const payload = {
        menuItemId: selectedMenuItem.id,
        ingredients: ingredientMappings.map((item: any) => ({
          ingredientId: Number(item.ingredientId || item.ingredient?.id),
          quantity: Number(item.quantity),
          unit: item.unit,
          wastage: Number(item.wastage || 0),
        })),
      };

      await saveMenuItemMapping(payload).unwrap();
      notifySuccess("Mapping saved");
      await fetchMenuItemMappings();
    } catch {
      notify("Failed to save this recipe mapping");
    } finally {
      savingRef.current = false;
      setMappingLoading(false);
    }
  };

  /**
   * Imperative rather than a hook query, because it is also the page's own load
   * step and it reseeds the selection. `initiate` goes through the same cache
   * as the mapping tag, so a save refetches once rather than twice.
   */
  const fetchMenuItemMappings = async () => {
    try {
      const mapped = await dispatch(
        inventoryApi.endpoints.getMappedMenu.initiate(user.restaurantId, {
          forceRefetch: true,
        }),
      ).unwrap();
      setMenuItems(mapped);
      if (mapped.length) {
        setSelectedMenuItem(mapped[0]);
        setIngredientMappings(mapped[0].menuItemIngredients || []);
      }
    } catch {
      // fetch error
    }
  };

  const handleAISuggest = async () => {
    // With no item picked this posted `menuItemId: undefined` and reported the
    // server's rejection as though the model had failed to think of anything.
    if (!selectedMenuItem?.id) {
      notify("Select a menu item before asking for ingredient suggestions.", "warning");
      return;
    }
    if (suggestingRef.current) return;

    try {
      suggestingRef.current = true;
      setAiSuggesting(true);
      setIngredientMappings(
        await aiSuggestIngredients({ menuItemId: selectedMenuItem.id }).unwrap(),
      );
    } catch {
      // The AI suggestion is a slow call behind a button. With nothing shown on
      // failure, the button simply appeared to do nothing.
      notify("Couldn't suggest ingredients for this item");
    } finally {
      suggestingRef.current = false;
      setAiSuggesting(false);
    }
  };

  // One costing rule, shared with the table's own Cost column. This reduce
  // used to carry a second, incompatible copy: it hardcoded "gm means
  // qty/1000" without ever looking at the ingredient's own unit, so for stock
  // priced per gram it disagreed with the column above it by a factor of a
  // thousand, and the Cost column did not sum to this total.
  const totalRecipeCost = recipeCost(ingredientMappings, allIngredients);

  /**
   * Both are `null` when there is no selling price to divide by, and the tab
   * prints that as an em dash.
   *
   * They used to fall back to the number 0, which the strip rendered as "0%
   * food cost" and "0% margin" -- two measurements of a dish nobody has priced
   * yet. Each was wrong on its own, and as a pair they contradicted each other:
   * a dish whose ingredients are free has 100% margin, not 0%. A genuine zero
   * still comes through as "0.0", so the two cases stay distinguishable.
   */
  const sellingPrice = Number(selectedMenuItem?.price || 0);
  const foodCostPercentage =
    sellingPrice > 0 ? ((totalRecipeCost / sellingPrice) * 100).toFixed(1) : null;
  const margin =
    foodCostPercentage === null ? null : (100 - Number(foodCostPercentage)).toFixed(1);

  return {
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
    refresh: fetchMenuItemMappings,
    totalRecipeCost,
    foodCostPercentage,
    margin,
  };
}

export type UseIngredientMapping = ReturnType<typeof useIngredientMapping>;
