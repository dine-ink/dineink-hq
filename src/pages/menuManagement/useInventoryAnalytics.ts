import { useMemo } from "react";
import { recipeCost, rowCost } from "./recipeCost";

/**
 * Every figure Menu Management derives from its bills, menu items, ingredient
 * stock and item-to-ingredient mappings.

 * These were eight `const`s scattered down a 5,400-line component -- one at
 * line 561, the next at 1702, two more past 2000 -- and three different tabs
 * read them. Restock shows the inventory turnover, Analytics charts the
 * consumption, Item Mapping prints the average recipe cost, and the AI alerts
 * in between use the same numbers again. Extracting any one of those tabs meant
 * either duplicating the arithmetic or threading half a dozen props down.
 *
 * Pure, like useReportFinancials: no fetching, no state, no effects. The page
 * still owns loading; this only shapes what it loaded. That is also what makes
 * it testable without mounting anything, which none of this arithmetic was
 * before.
 *
 * The recipe arithmetic is NOT here. The same unit conversion was copy-pasted
 * three times inside this file alone -- and each copy had drifted: one knew
 * about "piece", the others did not; all three fell through to qty x price for
 * a pairing they could not convert, which overstates grams-against-a-Litre-
 * price by a thousand. Counting the Item Mapping tab's two, the app had five
 * copies of "what does this recipe cost" and they disagreed. They now all call
 * ./recipeCost.
 */

export interface InventoryAnalytics {
  /** Per-ingredient consumption and cost, aggregated across every bill. */
  ingredientAnalytics: any[];
  /**
   * Pre-formatted strings, not numbers -- `.toFixed(...)`, or `0` when there is
   * nothing to average over. They are rendered directly, so returning numbers
   * here would print 63.33333333333333% where the page shows 63.
   */
  avgFoodCost: string | number;
  avgRecipeCost: string | number;
  avgProfitMargin: string;
  totalConsumptionValue: number;
  inventoryValue: number;
  /**
   * Also pre-formatted: `.toFixed(2)`, or `TURNOVER_NOT_COMPUTABLE` when there
   * is no stock to divide by. See `formatTurnover`.
   */
  inventoryTurnover: string;
}

/**
 * What the turnover tile shows when the ratio has no meaning.
 *
 * Exported so a caller can tell "not computable" from a real figure without
 * string-matching an em dash it did not write.
 */
export const TURNOVER_NOT_COMPUTABLE = "—";

/**
 * Consumption against stock on hand.
 *
 * The divisor was `Math.max(inventoryValue, 1)`. A branch holding no stock
 * therefore divided by a fictional ₹1 and reported its entire consumption as a
 * multiple -- an empty store room reading "12.00x" -- because the floor was
 * there to avoid Infinity, not to answer the question. No stock is not
 * computable, which is not the same as no turnover: consumption of nothing
 * against real stock is a genuine `0.00` and still prints as one.
 */
export function formatTurnover(
  consumptionValue: number,
  stockValue: number,
): string {
  return stockValue > 0
    ? (consumptionValue / stockValue).toFixed(2)
    : TURNOVER_NOT_COMPUTABLE;
}

/**
 * Each row's share of the set it is charted beside, as `usage`.
 *
 * Analytics computed this across every tracked ingredient and only then
 * filtered the list by category, while Recharts renormalises whatever slices
 * it is handed to 100%. With a category selected, the legend quoted share of
 * everything and the wedge next to it drew share of the category -- two
 * different numbers for the same ingredient, side by side. The share is always
 * of the rows passed in, so the caller filters first and the two agree.
 */
export function usageShares(rows: any[]): any[] {
  const totalUsage = rows.reduce(
    (sum: number, row: any) => sum + Number(row.consumed || 0),
    0,
  );
  return rows.map((row: any) => ({
    ...row,
    // Deliberately unrounded. Rounding here sent every ingredient under half a
    // percent to exactly 0, which drew a zero-width slice that still held a
    // legend row reading "0%". Rounding belongs in formatUsagePct, where the
    // number is printed.
    usage: totalUsage > 0 ? (Number(row.consumed || 0) / totalUsage) * 100 : 0,
  }));
}

/**
 * A `usage` share as it is printed, to one decimal.
 *
 * A slice that exists must not read as nothing, so anything below the decimal
 * floor says it is small rather than rounding itself out of existence.
 */
export function formatUsagePct(pct: number): string {
  const n = Number(pct) || 0;
  if (n > 0 && n < 0.1) return "<0.1";
  return n.toFixed(1);
}

export function useInventoryAnalytics(
  bills: any[],
  menuItems: any[],
  allIngredients: any[],
  mappedItems: any[],
): InventoryAnalytics {
  const mappedMenuItems = menuItems.filter(
    (item: any) => item.menuItemIngredients?.length > 0,
  );

  const ingredientAnalytics = useMemo(() => {
    if (!menuItems.length || !bills.length) {
      return [];
    }
    const ingredientConsumptionMap: Record<string, any> = {};
    bills?.forEach((bill: any) => {
      bill.items?.forEach((billItem: any) => {
        const menuItem = menuItems.find(
          (m: any) => m.id === billItem.menuItemId,
        );

        if (!menuItem) return;
        const quantitySold = Number(billItem.quantity || 0);
        menuItem.menuItemIngredients?.forEach((mapping: any) => {
          const ingredient = mapping.ingredient;
          if (!ingredient) return;
          const key = ingredient.id;
          if (!ingredientConsumptionMap[key]) {
            ingredientConsumptionMap[key] = {
              ingredient: ingredient.name,
              category: ingredient.category?.name || "Other",
              unit: mapping.unit,
              consumed: 0,
              totalCost: 0,
            };
          }
          const mappingQty = Number(mapping.quantity || 0);
          const usedQty = mappingQty * quantitySold;
          const cost = rowCost(
            { ...mapping, quantity: usedQty, ingredient },
            allIngredients,
          );
          ingredientConsumptionMap[key].consumed += usedQty;
          ingredientConsumptionMap[key].totalCost += cost;
        });
      });
    });
    return Object.values(ingredientConsumptionMap);
    // allIngredients belongs here now that costing prices against the live
    // list: without it, repricing an ingredient would leave every consumption
    // figure on the Analytics tab costed at the old price until a bill or a
    // menu item happened to change.
  }, [bills, menuItems, allIngredients]);

  const avgFoodCost = (() => {
    // Items with no price set contribute nothing to the sum, so they must
    // also be excluded from the divisor — dividing by the full item count
    // (including unpriced items) silently understated the average.
    let totalFoodCostPct = 0;
    let pricedItemCount = 0;
    mappedMenuItems.forEach((item: any) => {
      const sellingPrice = Number(item.price || 0);
      if (sellingPrice <= 0) return;
      const cost = recipeCost(item.menuItemIngredients || [], allIngredients);
      totalFoodCostPct += (cost / sellingPrice) * 100;
      pricedItemCount++;
    });
    return pricedItemCount > 0
      ? (totalFoodCostPct / pricedItemCount).toFixed(1)
      : "0";
  })();

  const avgRecipeCost =
    mappedItems.length > 0
      ? (
          mappedItems.reduce(
            (acc: number, item: any) =>
              acc + recipeCost(item.menuItemIngredients || [], allIngredients),
            0,
          ) / mappedItems.length
        ).toFixed(0)
      : 0;

  const avgProfitMargin = (100 - Number(avgFoodCost)).toFixed(1);

  const totalConsumptionValue = ingredientAnalytics.reduce(
    (acc: number, item: any) => {
      return acc + Number(item.totalCost || 0);
    },
    0,
  );

  const inventoryValue = allIngredients.reduce((acc: number, item: any) => {
    return acc + Number(item.quantity || 0) * Number(item.pricePerUnit || 0);
  }, 0);

  const inventoryTurnover = formatTurnover(
    totalConsumptionValue,
    inventoryValue,
  );

  return {
    ingredientAnalytics,
    avgFoodCost,
    avgRecipeCost,
    avgProfitMargin,
    totalConsumptionValue,
    inventoryValue,
    inventoryTurnover,
  };
}
