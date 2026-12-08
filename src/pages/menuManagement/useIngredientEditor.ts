import { useState } from "react";
import { saveAs } from "file-saver";
import ExcelJS from "exceljs";
import { loadWorkbook, sheetToJson } from "@/utils/readExcel";
import { useAppDispatch, useAppSelector } from "@/store";
import {
  ingredientsApi,
  useSaveIngredientsMutation,
  useGenerateIngredientsMutation,
  useUpdateIngredientPriceMutation,
  useUploadVendorDataMutation,
  useGetVendorsQuery,
} from "@/store/api/ingredientsApi";
import { notify, notifySuccess } from "@/utils/notify";
import { confirmAction } from "@/utils/confirmAction";

/**
 * The ingredient stock editor: the draft rows people type into, the categories
 * they are grouped under, the vendor price history, and everything that saves.
 *
 * The Ingredients tab borrowed twenty-three values from the page. Unlike Item
 * Mapping these are not one workflow but four -- editing rows, managing
 * categories, importing from a vendor sheet, and the price-history modal -- yet
 * they all read and write the same `ingredients` draft, so splitting them into
 * four hooks would give four hooks sharing one piece of state. They stay
 * together.
 *
 * The page keeps `ingredients` in view because allIngredients is flattened from
 * it and three other tabs read that.
 */

/**
 * A figure someone actually entered, or null. `Number("")` is 0 and `Number(null)`
 * is 0, so every "is this priced?" check in here has to rule the blanks out
 * before it converts — the whole family of bugs below came from not doing that.
 */
function enteredNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * The unit price cell printed `₹{item.pricePerUnit || 0}`, so an ingredient
 * nobody has priced yet read as "this is free" — and the same `||` turned a
 * genuine ₹0 into the identical string, so the two could not be told apart.
 * Absent renders a dash; a real 0 renders ₹0.
 */
export function formatUnitPrice(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return `₹${value}`;
}

export type VendorSelection = {
  /** What the `<select>` should show as its value. */
  value: string;
  /** A vendor id is attached to this row. */
  attached: boolean;
  /** ...and that id is one of the branch's vendors. */
  known: boolean;
  /** Text for the stand-in option when it is not. */
  label: string;
};

/**
 * The vendor `<select>` fell back to "" whenever the saved id was missing from
 * the branch-scoped vendor list — which is exactly what happens after a branch
 * switch. The row still carried the old id and saving preserved it, so the
 * screen said "no vendor" while the draft said otherwise. The drift now gets an
 * option of its own so the select shows what is actually attached.
 */
export function resolveVendorSelection(item: any, vendors: any[]): VendorSelection {
  const savedId = item?.vendorId ?? item?.vendor?.[0]?.vendor?.id ?? "";
  const value =
    savedId === null || savedId === undefined ? "" : String(savedId);
  if (!value) return { value: "", attached: false, known: true, label: "" };

  // Option values are stringified by the DOM, so the comparison is too.
  const known = (vendors ?? []).some((v: any) => String(v?.id) === value);
  const name = item?.vendor?.[0]?.vendor?.name;
  return {
    value,
    attached: true,
    known,
    label: known ? "" : `${name || `Vendor #${value}`} — not in this branch`,
  };
}

/**
 * Reorder At was write-only: editable on the one screen where stock is actually
 * typed in, and compared against nothing. A row at or below its level is worth
 * a mark here more than anywhere else in the app.
 *
 * Both sides have to be entered figures — a blank quantity is not "0 in stock",
 * and a blank reorder level is not "reorder at 0".
 */
export function isBelowReorderLevel(item: any): boolean {
  const qty = enteredNumber(item?.quantity);
  const level = enteredNumber(item?.reorderLevel);
  if (qty === null || level === null) return false;
  return qty <= level;
}

/**
 * Whether a category's ingredients came from the AI generator.
 *
 * The header badge claimed "AI Generated" unconditionally, over inventories
 * typed in entirely by hand. Making it conditional on `manualCategories` fixed
 * the contradiction with the per-category badges but not the claim: that set is
 * session state, so everything reverted to "AI Generated" on the next reload.
 *
 * `isAiGenerated` is a real column on Ingredient and has always been on the
 * wire — it was never read, and `saveIngredients` stamped every row it created
 * as AI-generated regardless of who typed it, so it could not have been trusted
 * anyway. Both are fixed; this reads the server's answer, and falls back to the
 * session set only for rows that have not been saved yet and so have no answer.
 *
 * A category nobody has saved makes no claim in either direction.
 */
export function isGeneratedCategory(
  rows: unknown,
  category: string,
  manualCategories: Set<string>,
): boolean {
  if (manualCategories.has(category)) return false;
  const saved = (Array.isArray(rows) ? rows : []).filter(
    (r: any) => r?.id != null,
  );
  if (!saved.length) return false;
  return saved.some((r: any) => r.isAiGenerated !== false);
}

/**
 * Rows were keyed by array index while removal filters by index, so deleting a
 * mid-list row made React reuse the inputs one row up — focus, selection and a
 * half-finished IME composition all landed on the wrong ingredient. Rows loaded
 * from the server have an id to key on; rows created here get this instead.
 * It is stripped back out before saving so the payload is unchanged.
 */
let nextRowKey = 0;
const ROW_KEY = "__rowKey";
const stampRowKey = (row: any) => ({ ...row, [ROW_KEY]: `row-${++nextRowKey}` });

/** The draft as the API expects it — without the client-only row keys. */
function forPayload(draft: any) {
  return Object.fromEntries(
    Object.entries(draft || {}).map(([category, rows]: [string, any]) => [
      category,
      (Array.isArray(rows) ? rows : []).map((row: any) => {
        const { [ROW_KEY]: _key, ...rest } = row ?? {};
        return rest;
      }),
    ]),
  );
}

export function useIngredientEditor(setLoading: (on: boolean) => void) {
  const { user } = useAppSelector((s) => s.auth);
  const dispatch = useAppDispatch();

  const [saveIngredients] = useSaveIngredientsMutation();
  const [generateIngredients] = useGenerateIngredientsMutation();
  const [updateIngredientPrice] = useUpdateIngredientPriceMutation();
  const [uploadVendorData] = useUploadVendorDataMutation();
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const API_URL = import.meta.env.VITE_API_URL;

  const [ingredients, setIngredients] = useState<any>({});

  const [uploadingVendor, setUploadingVendor] = useState(false);
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [manualCategories, setManualCategories] = useState<Set<string>>(
    new Set(),
  );

  const [priceHistoryModal, setPriceHistoryModal] = useState<{
    open: boolean;
    ingredientId: number | null;
    ingredientName: string;
    category: string;
    index: number;
    history: any[];
    newPrice: string;
    loading: boolean;
  }>({
    open: false,
    ingredientId: null,
    ingredientName: "",
    category: "",
    index: -1,
    history: [],
    newPrice: "",
    loading: false,
  });

  const handleGenerate = async () => {
    try {
      setLoading(true);
      const suggested = await generateIngredients({
        restaurantId: user.restaurantId,
      }).unwrap();
      const formatted = Object.fromEntries(
        Object.entries(suggested).map(([category, items]) => [
          category,
          (items as string[]).map((item) =>
            stampRowKey({
              name: item,
              quantity: "",
              unit: "Kg",
              purchasePrice: "",
              pricePerUnit: "",
            }),
          ),
        ]),
      );
      setIngredients(formatted);
    } catch {
      notify("Couldn't generate an ingredient list");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    // Nothing checked this before, so saving with no branch selected threw
    // while building the request body — the ingredients were silently not
    // saved and the swallowed catch below meant no error was shown either.
    if (!selectedBranch?.id) {
      notify("Please select a branch", "warning");
      return;
    }
    try {
      await saveIngredients({
        restaurantId: user.restaurantId,
        branchId: selectedBranch.id,
        // Client-only row keys are dropped here, so what goes over the wire is
        // exactly the draft the server already knows how to read.
        ingredients: forPayload(ingredients),
      }).unwrap();
      notifySuccess("Ingredients saved successfully");
    } catch {
      // Success alerted; failure did not. Pressing Save and getting no response
      // at all is indistinguishable from the click missing.
      notify("Failed to save these ingredients");
    }
  };

  const openPriceHistory = async (
    category: string,
    index: number,
    ingredient: any,
  ) => {
    if (!ingredient?.id) return;
    setPriceHistoryModal({
      open: true,
      ingredientId: ingredient.id,
      ingredientName: ingredient.name,
      category,
      index,
      history: [],
      newPrice: "",
      loading: true,
    });
    try {
      // Imperative rather than a hook query: it is per-ingredient and only
      // wanted while the modal is open. `initiate` uses the same cache, so
      // reopening the same ingredient is free — it was a fresh request every
      // time before.
      const history = await dispatch(
        ingredientsApi.endpoints.getIngredientPriceHistory.initiate(ingredient.id),
      ).unwrap();
      setPriceHistoryModal((prev) => ({ ...prev, history, loading: false }));
    } catch {
      setPriceHistoryModal((prev) => ({ ...prev, loading: false }));
    }
  };

  const handleUpdateIngredientPrice = async () => {
    const { ingredientId, newPrice, category, index } = priceHistoryModal;
    if (!ingredientId || !newPrice || Number(newPrice) <= 0) return;
    try {
      await updateIngredientPrice({
        ingredientId,
        restaurantId: user.restaurantId,
        newPrice: Number(newPrice),
      }).unwrap();
      // Patch just the one price. Re-seeding the whole draft from the server
      // would discard any other rows being edited — see the note on this
      // mutation's invalidatesTags.
      setIngredients((prev: any) => {
        const rows = prev?.[category];
        if (!Array.isArray(rows) || !rows[index]) return prev;
        // A new array, not `rows[index] = …`: the array came out of the
        // previous state and writing into it is the same in-place edit that
        // throws on frozen data — see handleFieldChange.
        // Two-decimal string, matching what handleFieldChange derives. This
        // wrote a raw Number while the other writer wrote `.toFixed(2)`, so
        // the same field reached the save payload as a number from one path
        // and a string from the other, and the cell rendered 66.66666666666667
        // next to 66.67 depending on which had touched it last.
        const settled = Number(newPrice);
        return {
          ...prev,
          [category]: rows.map((r: any, i: number) =>
            i === index
              ? {
                  ...r,
                  pricePerUnit: Number.isFinite(settled) ? settled.toFixed(2) : "",
                }
              : r,
          ),
        };
      });
      openPriceHistory(category, index, {
        id: ingredientId,
        name: priceHistoryModal.ingredientName,
      });
    } catch {
      // An ingredient price feeds every recipe's food cost, so a change that
      // silently didn't take leaves margins computed on the old figure.
      notify("Failed to record that price change");
    }
  };

  const handleRemoveIngredient = (category: string, index: number) => {
    setIngredients((prev: any) => {
      const updated = { ...prev };
      updated[category] = updated[category].filter(
        (_: any, i: number) => i !== index,
      );
      return updated;
    });
  };

  const handleAddCategory = () => {
    const name = newCategoryName.trim();
    if (!name) return;
    if (ingredients[name] !== undefined) {
      notify("Category already exists", "warning");
      return;
    }
    setIngredients((prev: any) => ({ ...prev, [name]: [] }));
    setManualCategories((prev) => new Set(prev).add(name));
    setNewCategoryName("");
    setShowAddCategory(false);
  };

  const handleDeleteCategory = async (category: string) => {
    const confirmed = await confirmAction({
      title: `Delete the "${category}" category?`,
      message: "Every ingredient in it will be removed from this draft.",
      confirmLabel: "Delete",
    });
    if (!confirmed) return;
    setIngredients((prev: any) => {
      const updated = { ...prev };
      delete updated[category];
      return updated;
    });
  };

  // The blank row goes at the top of the category, directly under the Add
  // Ingredient button that created it. Appended at the bottom, a category with
  // a long list meant scrolling past every existing row to find the empty one.
  const handleAddIngredient = (category: string) => {
    setIngredients((prev: any) => ({
      ...prev,
      [category]: [
        stampRowKey({
          name: "",
          quantity: "",
          unit: "Kg",
          purchasePrice: "",
          pricePerUnit: "",
          // Typed by hand, so it is not AI-generated, and this now travels to
          // the server rather than being remembered only for this session.
          // saveIngredients used to hardcode isAiGenerated: true for every row
          // it created — the same endpoint the AI generator posts to — so a
          // hand-entered ingredient came back claiming to be AI-generated and
          // the badge reverted to a lie on the next reload.
          isAiGenerated: false,
        }),
        ...(prev[category] ?? []),
      ],
    }));
  };

  const handleFieldChange = (
    category: string,
    index: number,
    field: string,
    value: any,
  ) => {
    setIngredients((prev: any) => {
      const rows = prev?.[category];
      if (!Array.isArray(rows) || !rows[index]) return prev;

      // `updated[category][index][field] = value` on a shallow copy of `prev`
      // wrote straight into the previous state's row object and its array —
      // both are the same references. It only ever worked because the page
      // seeds fresh row objects instead of handing RTK Query's cache in; the
      // day that changes it throws on frozen data, which is how a blank page
      // was shipped elsewhere in this app. Row, array and map are all replaced.
      const next = { ...rows[index], [field]: value };

      // The recompute used to be guarded on `qty > 0 && price > 0`, so clearing
      // either input left the last derived figure on screen *and in the saved
      // payload* — a price per unit that its own two numbers no longer produce,
      // feeding every recipe cost downstream. Either input changing now settles
      // the unit price, including by blanking it.
      if (field === "quantity" || field === "purchasePrice") {
        const qty = enteredNumber(next.quantity);
        const price = enteredNumber(next.purchasePrice);
        next.pricePerUnit =
          qty !== null && qty > 0 && price !== null && price > 0
            ? (price / qty).toFixed(2)
            : "";
      }

      return {
        ...prev,
        [category]: rows.map((r: any, i: number) => (i === index ? next : r)),
      };
    });
  };

  const downloadVendorTemplate = async () => {
    const workbook = new ExcelJS.Workbook();

    const worksheet = workbook.addWorksheet("Vendors");

    worksheet.columns = [
      {
        header: "Vendor Name",
        key: "name",
        width: 30,
      },
      {
        header: "Address",
        key: "address",
        width: 40,
      },
      {
        header: "Phone Number",
        key: "phone",
        width: 20,
      },
    ];

    worksheet.getRow(1).font = {
      bold: true,
    };

    worksheet.addRow({
      name: "ABC Traders",
      address: "Chennai",
      phone: "9876543210",
    });

    const buffer = await workbook.xlsx.writeBuffer();

    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    saveAs(blob, "vendor-template.xlsx");
  };
  const handleVendorUpload = (e: any) => {
    // Held before the input is reset below — `e.target` is pooled and the
    // handler continues asynchronously.
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) return;

    setUploadingVendor(true);

    const reader = new FileReader();

    reader.onload = async (evt: any) => {
      try {
        const data = new Uint8Array(evt.target.result);

        const workbook = await loadWorkbook(data);

        const worksheet = workbook.worksheets[0];

        const jsonData: any = sheetToJson(worksheet);

        await uploadVendorData({
          restaurantId: user.restaurantId,
          branchId: selectedBranch?.id,
          vendors: jsonData,
        }).unwrap();
        // The vendor list refreshes from the tag; no hand-written refetch.
        notifySuccess(`Vendor upload successful (${jsonData.length} vendors)`);
      } catch {
        notify("Couldn't read that sheet — check it's the vendor template");
      } finally {
        setUploadingVendor(false);
      }
    };

    // Without this a file the browser itself can't read — gone from disk,
    // permission denied — left the spinner saying "Uploading..." for good, with
    // nothing on screen to say it had stopped.
    reader.onerror = () => {
      setUploadingVendor(false);
      notify("Couldn't read that file");
    };

    reader.readAsArrayBuffer(file);

    // Cleared so picking the SAME file again still fires a change event. After
    // a failed upload the obvious next move is to retry with the same file,
    // and that used to do nothing at all.
    input.value = "";
  };

  // Was fetched in an effect with an empty dependency array, so switching
  // branches left the previous branch's vendors on screen. The query is keyed
  // on the branch, so it follows the selection.
  const { data: vendors = [] } = useGetVendorsQuery(
    { restaurantId: user?.restaurantId as number, branchId: selectedBranch?.id as number },
    { skip: !user?.restaurantId || !selectedBranch?.id },
  );

  return {
    ingredients,
    setIngredients,
    uploadingVendor,
    setUploadingVendor,
    showAddCategory,
    setShowAddCategory,
    newCategoryName,
    setNewCategoryName,
    manualCategories,
    setManualCategories,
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
  };
}

export type UseIngredientEditor = ReturnType<typeof useIngredientEditor>;
