import { describe, expect, it } from "vitest";
import { recipeCost, resolveIngredient, rowCost } from "./recipeCost";

/**
 * The Item Mapping tab costed a recipe twice, by two different rules, and
 * printed both answers on the same screen: the Cost column per row, and the
 * Recipe total above it. These pin the one rule that replaced them.
 *
 * The regression that motivated this is `sums to the printed total` plus
 * `per-gram stock`: the old reduce hardcoded "gm means qty/1000" without
 * consulting the ingredient's own unit, so for stock priced per gram the two
 * figures were a thousand times apart.
 */

const RICE_PER_KG = { id: 1, unit: "Kg", pricePerUnit: 60 };
const SAFFRON_PER_GM = { id: 2, unit: "gm", pricePerUnit: 500 };
const OIL_PER_LITRE = { id: 3, unit: "Litre", pricePerUnit: 120 };
const BUN_PER_PIECE = { id: 4, unit: "pc", pricePerUnit: 8 };

const ALL = [RICE_PER_KG, SAFFRON_PER_GM, OIL_PER_LITRE, BUN_PER_PIECE];

describe("rowCost", () => {
  it("scales stock priced per Kg down to a recipe written in grams", () => {
    // 200g of rice at ₹60/Kg.
    expect(rowCost({ ingredientId: 1, quantity: 200, unit: "gm" }, ALL)).toBeCloseTo(12);
  });

  it("does not apply the gram conversion to stock already priced per gram", () => {
    // 2g of saffron at ₹500/gm is ₹1000 — not ₹1. The old reduce divided by
    // 1000 for any row whose unit was "gm", whatever the stock was priced in.
    expect(rowCost({ ingredientId: 2, quantity: 2, unit: "gm" }, ALL)).toBeCloseTo(1000);
  });

  it("scales litres to millilitres the same way", () => {
    expect(rowCost({ ingredientId: 3, quantity: 50, unit: "ml" }, ALL)).toBeCloseTo(6);
  });

  it("leaves piece counts and matching units alone", () => {
    expect(rowCost({ ingredientId: 4, quantity: 3, unit: "pc" }, ALL)).toBeCloseTo(24);
    expect(rowCost({ ingredientId: 1, quantity: 2, unit: "Kg" }, ALL)).toBeCloseTo(120);
  });

  it("charges wastage as a surcharge on the line", () => {
    // 200g of rice is ₹12; at 10% waste you buy and pay for 10% more.
    expect(
      rowCost({ ingredientId: 1, quantity: 200, unit: "gm", wastage: 10 }, ALL),
    ).toBeCloseTo(13.2);
  });

  it("ignores a negative wastage rather than discounting the line", () => {
    expect(
      rowCost({ ingredientId: 1, quantity: 200, unit: "gm", wastage: -50 }, ALL),
    ).toBeCloseTo(12);
  });

  it("costs a row the user just added, which carries an id but no ingredient", () => {
    // These rows are what `handleAddMappingIngredient` and `handleAISuggest`
    // produce. The old reduce bailed on `if (!ingredient) return acc`, so they
    // counted as ₹0 toward the total while the Cost column showed a real
    // figure for them.
    const freshRow = { ingredientId: 1, ingredient: null, quantity: 200, unit: "gm" };
    expect(rowCost(freshRow, ALL)).toBeCloseTo(12);
  });

  it("falls back to the ingredient embedded on the row when the list has no match", () => {
    const orphan = { ingredientId: 99, ingredient: { unit: "Kg", pricePerUnit: 40 }, quantity: 500, unit: "gm" };
    expect(rowCost(orphan, ALL)).toBeCloseTo(20);
  });

  it("returns 0 for a row with no ingredient at all rather than NaN", () => {
    expect(rowCost({ quantity: 200, unit: "gm" }, ALL)).toBe(0);
    expect(rowCost({ ingredientId: 1, quantity: "", unit: "gm" }, ALL)).toBe(0);
    expect(rowCost({ ingredientId: 1, quantity: "abc", unit: "gm" }, ALL)).toBe(0);
  });
});

describe("resolveIngredient", () => {
  it("prefers the live list over the copy embedded on the row", () => {
    // The embedded copy is a snapshot from whenever the mapping was fetched;
    // the list is what the Ingredients tab has since edited.
    const row = { ingredientId: 1, ingredient: { id: 1, unit: "Kg", pricePerUnit: 999 } };
    expect(resolveIngredient(row, ALL)).toBe(RICE_PER_KG);
  });
});

describe("recipeCost", () => {
  it("sums to exactly what the Cost column prints, row by row", () => {
    const rows = [
      { ingredientId: 1, quantity: 200, unit: "gm" }, // ₹12
      { ingredientId: 2, quantity: 2, unit: "gm" }, // ₹1000
      { ingredientId: 3, quantity: 50, unit: "ml", wastage: 10 }, // ₹6.60
      { ingredientId: 4, ingredient: null, quantity: 3, unit: "pc" }, // ₹24
    ];

    const printedPerRow = rows.reduce((sum, r) => sum + rowCost(r, ALL), 0);
    expect(recipeCost(rows, ALL)).toBeCloseTo(printedPerRow);
    expect(recipeCost(rows, ALL)).toBeCloseTo(1042.6);
  });

  it("is 0 for an empty recipe", () => {
    expect(recipeCost([], ALL)).toBe(0);
  });
});
