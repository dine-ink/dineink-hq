/**
 * What one line of a recipe costs.
 *
 * This existed twice on the same screen, and the two copies disagreed.
 *
 * The Item Mapping table's Cost cell converted the ingredient's stored price
 * into the mapping's unit by comparing `ingredient.unit` against `row.unit`
 * (Kg-priced stock, grams in the recipe -> divide by 1000). The hook's
 * `totalRecipeCost` reduce ignored `ingredient.unit` entirely and hardcoded
 * "gm means qty/1000" for every ingredient. For stock priced per gram rather
 * than per kilo the two answers differed by a factor of a thousand -- so the
 * Cost column did not sum to the Recipe total printed directly above it, on a
 * screen whose entire job is costing a dish.
 *
 * Comparing the two units is the rule that survives, because it is also what
 * useInventoryAnalytics (Analytics, Reports) already does. That makes one rule
 * across the app instead of three.
 *
 * What it will not do is invent a conversion. Grams against a per-Litre price
 * needs a density nobody has recorded; the old pair of implementations
 * answered that case 1000x apart (one divided, one multiplied) and neither was
 * right. Such a line is reported as uncostable rather than guessed -- see
 * `isUnitMismatch`.
 */

/** A row of the mapping editor: how much of an ingredient goes into a dish. */
export interface RecipeRow {
  ingredientId?: number | string;
  /** Present on rows that came back from the server; absent on fresh rows. */
  ingredient?: { id?: number | string; unit?: string; pricePerUnit?: unknown } | null;
  quantity?: unknown;
  unit?: string;
  /** Percentage of this line lost to trimming, peeling, spillage. */
  wastage?: unknown;
}

export interface CostedIngredient {
  id?: number | string;
  unit?: string;
  pricePerUnit?: unknown;
}

const num = (value: unknown): number => {
  const n = typeof value === "number" ? value : parseFloat(String(value ?? ""));
  return Number.isFinite(n) ? n : 0;
};

/**
 * Units are free text on the ingredient record, so the same unit arrives
 * spelled several ways ("gm", "gram", "g"). Matching on the raw string made
 * "gram" against "gm" look like two different units.
 *
 * Each entry is [dimension, size in that dimension's base unit].
 */
const UNITS: Record<string, [dimension: string, perBase: number]> = {
  gm: ["mass", 1],
  gram: ["mass", 1],
  grams: ["mass", 1],
  g: ["mass", 1],
  kg: ["mass", 1000],
  kilo: ["mass", 1000],
  kilogram: ["mass", 1000],
  kilograms: ["mass", 1000],
  ml: ["volume", 1],
  millilitre: ["volume", 1],
  milliliter: ["volume", 1],
  litre: ["volume", 1000],
  liter: ["volume", 1000],
  l: ["volume", 1000],
  pc: ["count", 1],
  pcs: ["count", 1],
  piece: ["count", 1],
  pieces: ["count", 1],
  unit: ["count", 1],
  nos: ["count", 1],
};

const unitInfo = (unit: string | undefined) =>
  UNITS[String(unit ?? "").trim().toLowerCase()];

/**
 * How many recipe-units make up one stock-unit — i.e. what to multiply the
 * stock's price by to get the price of one recipe-unit.
 *
 * `null` means the two units are not comparable and no factor exists.
 */
const conversionFactor = (stockUnit?: string, recipeUnit?: string): number | null => {
  const stock = unitInfo(stockUnit);
  const recipe = unitInfo(recipeUnit);

  // An unrecognised unit on either side is taken at face value: the two are
  // assumed to be the same thing, which is what a bespoke unit ("packet",
  // "bunch") priced and cooked in itself actually is.
  if (!stock || !recipe) return 1;

  const [stockDim, stockSize] = stock;
  const [recipeDim, recipeSize] = recipe;

  if (stockDim !== recipeDim) return null;
  return recipeSize / stockSize;
};

/**
 * The ingredient a row refers to.
 *
 * Looked up in the live ingredient list by id FIRST, falling back to the copy
 * the server embedded on the row. That order is deliberate: a row the user has
 * just added, or one the AI suggested, has `ingredient: null` and only an id.
 * The old reduce did `if (!ingredient) return acc` against the embedded copy
 * alone, so those rows silently counted as zero toward Recipe cost, Food Cost %
 * and Margin -- understating the cost of exactly the rows being edited, until a
 * save and refetch quietly corrected the figure.
 *
 * Preferring the list also means an ingredient repriced on the Ingredients tab
 * costs the recipe at its new price, not at the snapshot taken when the mapping
 * was fetched.
 */
export const resolveIngredient = (
  row: RecipeRow,
  allIngredients: CostedIngredient[],
): CostedIngredient | null => {
  const id = row.ingredientId ?? row.ingredient?.id;
  if (id != null && id !== "") {
    const found = allIngredients.find((i) => String(i?.id) === String(id));
    if (found) return found;
  }
  return row.ingredient ?? null;
};

/**
 * True when the row's unit cannot be converted to the ingredient's — mass
 * against volume. The cost of such a line is unknowable, so the UI marks it
 * rather than printing a number that is out by three orders of magnitude.
 */
export const isUnitMismatch = (
  row: RecipeRow,
  allIngredients: CostedIngredient[],
): boolean => {
  const ingredient = resolveIngredient(row, allIngredients);
  if (!ingredient) return false;
  return conversionFactor(ingredient.unit, row.unit) === null;
};

/**
 * What this line adds to the dish, wastage included.
 *
 * Wastage is applied as a surcharge on the line: you buy, and pay for, the
 * portion that gets trimmed away. The column was previously stored, edited and
 * saved but used in no calculation at all, under a header that implies it
 * raises the cost.
 */
export const rowCost = (row: RecipeRow, allIngredients: CostedIngredient[]): number => {
  const ingredient = resolveIngredient(row, allIngredients);
  if (!ingredient) return 0;

  const factor = conversionFactor(ingredient.unit, row.unit);
  if (factor === null) return 0;

  const qty = num(row.quantity);
  const pricePerStockUnit = num(ingredient.pricePerUnit);

  // Clamped at 0: a negative wastage would be a discount for spilling things.
  const wastage = Math.max(0, num(row.wastage));

  return qty * pricePerStockUnit * factor * (1 + wastage / 100);
};

/** The dish. Sums exactly the lines the table prints, by the same rule. */
export const recipeCost = (rows: RecipeRow[], allIngredients: CostedIngredient[]): number =>
  rows.reduce((total, row) => total + rowCost(row, allIngredients), 0);
