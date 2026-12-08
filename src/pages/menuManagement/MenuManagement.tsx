import { useEffect, useMemo, useRef, useState } from "react";
import { useTabParam } from "@/hooks/useTabParam";
import { useGetMenuCategoriesQuery } from "@/store/api/menuApi";
import { useAppDispatch, useAppSelector } from "@/store";
import { useAddOns } from "./useAddOns";
import {
  inventoryApi,
  useGetMenuManagementQuery,
  useGetDailyAuditCountQuery,
  useSaveRestockHistoryMutation,
} from "@/store/api/inventoryApi";
import { billsApi, useGetBillsQuery } from "@/store/api/billsApi";
import {
  useAttachAddOnGroupMutation,
  useDetachAddOnGroupMutation,
  addonsApi,
} from "@/store/api/addonsApi";
import MenuTab from "./tabs/MenuTab";
import IngredientsTab from "./tabs/IngredientsTab";
import ItemMappingTab from "./tabs/ItemMappingTab";
import AnalyticsTab from "./tabs/AnalyticsTab";
import RestockTab from "./tabs/RestockTab";
import { useInventoryAnalytics } from "./useInventoryAnalytics";
import { useIngredientMapping } from "./useIngredientMapping";
import { useIngredientEditor } from "./useIngredientEditor";
import { useMenuItemsEditor } from "./useMenuItemsEditor";
import OperationsTab from "./tabs/OperationsTab";
import AddOnsTab from "./tabs/AddOnsTab";
import { saveAs } from "file-saver";
import ExcelJS from "exceljs";
import { loadWorkbook, sheetToJson } from "@/utils/readExcel";
import {
  ArrowPathRoundedSquareIcon,
  BanknotesIcon,
  CakeIcon,
  ChartBarIcon,
  ChartPieIcon,
  ChevronDownIcon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentListIcon,
  CloudArrowUpIcon,
  CubeIcon,
  CurrencyRupeeIcon,
  ExclamationTriangleIcon,
  FireIcon,
  FolderIcon,
  MagnifyingGlassIcon,
  PencilSquareIcon,
  PlusIcon,
  PuzzlePieceIcon,
  SparklesIcon,
  Squares2X2Icon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import React from "react";
import {
  ShoppingCartIcon,
  ArrowTrendingDownIcon,
  ArchiveBoxIcon,
  CubeTransparentIcon,
} from "@heroicons/react/24/solid";
import {
  MdRestaurant,
  MdLocalCafe,
  MdLocalBar,
  MdWineBar,
  MdBakeryDining,
  MdLocalPizza,
  MdFastfood,
  MdCoffee,
  MdCake,
  MdIcecream,
  MdRiceBowl,
  MdDinnerDining,
  MdRamenDining,
  MdSoupKitchen,
  MdOutdoorGrill,
  MdSetMeal,
  MdKebabDining,
  MdEmojiFoodBeverage,
  MdLiquor,
  MdTakeoutDining,
  MdDeliveryDining,
  MdLocalDining,
  MdStorefront,
  MdBrunchDining,
  MdTapas,
  MdRestaurantMenu,
  MdFlatware,
  MdLunchDining,
  MdBreakfastDining,
} from "react-icons/md";
import {
  GiNoodles,
  GiSandwich,
  GiSteak,
  GiChickenLeg,
  GiWok,
  GiTacos,
  GiHotDog,
  GiCupcake,
  GiShrimp,
  GiSushis,
  GiDumpling,
} from "react-icons/gi";
import {
  FaLeaf,
  FaEgg,
  FaCocktail,
  FaBeer,
  FaCheese,
  FaFish,
} from "react-icons/fa";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import MobileTableCards from "@/components/common/MobileTableCards";
import MenuEngineeringMatrixTab from "./tabs/MenuEngineeringMatrixTab";
import TabStrip from "@/components/common/TabStrip";
import { Dialog as HeadlessDialog, DialogTitle } from "@headlessui/react";
import { notify } from "@/utils/notify";


const tabs = [
  {
    id: "menu",
    name: "Menu",
    icon: ClipboardDocumentListIcon,
    description: "Manage all menu items, categories and pricing",
  },

  {
    id: "addons",
    name: "Add-Ons",
    icon: PuzzlePieceIcon,
    description: "Extra toppings and options — extra cheese, paneer, etc.",
  },

  {
    id: "ingredients",
    name: "Ingredients",
    icon: CubeIcon,
    description: "Manage inventory ingredients and stock",
  },

  {
    id: "restock",
    name: "Restock",
    icon: ArrowPathRoundedSquareIcon,
    description: "Track restocking and purchase entries",
  },

  {
    id: "mapping",
    name: "Item Mapping",
    icon: Squares2X2Icon,
    description: "Map ingredients and quantities for menu items",
  },

  {
    id: "analytics",
    name: "Analytics",
    icon: ChartBarIcon,
    description: "Inventory ageing, wastage and operational analytics",
  },

  {
    id: "engineering",
    name: "Menu Engineering",
    icon: ChartBarIcon,
    description: "Classify dishes by popularity and profit margin",
  },

  {
    id: "operations",
    name: "Operations",
    icon: ClipboardDocumentCheckIcon,
    // Not "checklists": nothing on that tab is checkable. The steps are
    // read-only text with no completion state and nowhere to persist one, so
    // the word promised a feature that does not exist.
    description: "Standard operating procedures for prep, portioning and hygiene",
  },
];

const TAB_IDS = tabs.map((t) => t.id);

// TabStrip's {id, label, icon} form: the id stays the value in the `?tab=`
// param, so existing links keep working while the strip shows the name.
const TAB_STRIP = tabs.map((t) => ({ id: t.id, label: t.name, icon: t.icon }));

export default function MenuManagement() {
  const [activeTab, setActiveTab] = useTabParam(TAB_IDS, "menu");
  // The per-tab description used to be printed on all eight tab cards at once.
  // Only the active one tells you anything, so it moves to the subtitle.
  const activeTabMeta = tabs.find((t) => t.id === activeTab);

  const [menuItems, setMenuItems] = useState<any[]>([]);
  const [restocks, setRestocks] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  // Week-keyed sheets ({ week1: [...], week2: [...] }), not a list — it was
  // typed `any[]` and only ever assigned from an `any`, so the mismatch never
  // surfaced.
  const [restockHistory, setRestockHistory] = useState<Record<string, any[]>>({});
  const [attachModal, setAttachModal] = useState<{
    open: boolean;
    item: any | null;
    attachedIds: Set<number>;
  }>({
    open: false,
    item: null,
    attachedIds: new Set(),
  });
  const [uploadingRestock, setUploadingRestock] = useState(false);
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);
  const dispatch = useAppDispatch();

  // Whether a closing-stock audit has been filed today. The query returns null
  // when the check itself failed, which is not the same as "none filed" — the
  // page nags only for the second.
  const today = new Date().toISOString().split("T")[0];
  const { data: todayAuditCount = null } = useGetDailyAuditCountQuery(
    { branchId: selectedBranch?.id as number, date: today },
    { skip: !selectedBranch?.id },
  );
  const [selectedWeek, setSelectedWeek] = useState("week1");
  // Which month's sheets the Restock tab is showing. `menuManagement.restocks`
  // has always carried every month the branch has uploaded, but the tab pinned
  // itself to `new Date()` and could never show any of them. null means "the
  // current month", so the default follows the calendar over.
  const [selectedRestockMonth, setSelectedRestockMonth] = useState<string | null>(null);

  // Menu categories come from their own endpoint. The menu-management
  // payload also carries a `categories` field, but that is the ingredient
  // category table; feeding it to the Menu tab gave its dropdowns Grains and
  // Dairy and saved dishes against ingredient-category ids.
  const { data: menuCategories = [] } = useGetMenuCategoriesQuery(
    user?.restaurantId as number,
    { skip: !user?.restaurantId },
  );

  // The menu list: filters, sort, and the create/edit/delete of items and
  // categories. Nothing outside the Menu tab reads any of it.
  const menuEditor = useMenuItemsEditor(menuItems, menuCategories);

  // The ingredient stock editor. The page keeps `ingredients` in view because
  // allIngredients is flattened from it and three other tabs read that.
  const ingredientEditor = useIngredientEditor(setLoading);
  const { ingredients, setIngredients } = ingredientEditor;

  const allIngredients: any[] = Object.values(
    ingredients || {},
  ).flat() as any[];


  /**
   * Bounded to the current month — matches Insights.tsx's own Inventory
   * Turnover scope (also hardcoded to the current month, not the global
   * date-range picker). Before that bound existed this pulled every
   * non-cancelled bill ever placed at the branch, so the turnover figure grew
   * with restaurant age instead of being comparable.
   */
  const monthRange = (() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const lastDay = new Date(y, now.getMonth() + 1, 0).getDate();
    return { from: `${y}-${m}-01`, to: `${y}-${m}-${String(lastDay).padStart(2, "0")}` };
  })();

  const { data: bills = [] } = useGetBillsQuery(
    {
      restaurantId: user?.restaurantId as number,
      branchId: selectedBranch?.id,
      from: monthRange.from,
      to: monthRange.to,
    },
    { skip: !user?.restaurantId || !selectedBranch?.id },
  );






  // The eight derived figures Restock, Analytics, Item Mapping and the AI
  // alerts all read. See useInventoryAnalytics for why they are not inline.
  // The Item Mapping editor -- selection, mappings, recipe cost. The page
  // reads three of these for its AI alerts and its load effect, and hands the
  // whole object to the tab.
  const mapping = useIngredientMapping(menuItems, setMenuItems, allIngredients);
  const { mappedItems, ingredientMappings, setSelectedMenuItem } = mapping;
  const fetchMenuItemMappings = mapping.refresh;

  const analytics = useInventoryAnalytics(bills, menuItems, allIngredients, mappedItems);
  // Restock and Analytics take the whole object; the AI alerts and the Item
  // Mapping tab, both still on this page, read these two by name.
  const { ingredientAnalytics, avgRecipeCost } = analytics;


  const downloadInventoryTemplate = async () => {
    const workbook = new ExcelJS.Workbook();

    const now = new Date();
    const currentMonth = now.toLocaleString("default", { month: "long" });
    const currentYear = now.getFullYear();
    const currentMonthNum = now.getMonth() + 1;

    /* =========================================================
     DATA SOURCE — fetch fresh from backend in parallel so we always
     have the latest data with no stale-state or race-condition issues
  ========================================================= */

    const monthStart = `${currentYear}-${String(currentMonthNum).padStart(2, "0")}-01`;
    const lastDay = new Date(currentYear, currentMonthNum, 0).getDate();
    const monthEnd = `${currentYear}-${String(currentMonthNum).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

    let savedWeeks: Record<string, any[]> = {};
    let freshMenuItems: any[] = [];
    let monthBills: any[] = [];

    try {
      // `forceRefetch` on all three, on purpose. The template is a file someone
      // is about to work from offline, and the comment above is right that it
      // must not be built from stale state. Going through the cache layer still
      // buys the shared auth and envelope handling; it just declines the cache.
      const [restockRecords, mapped, monthBillRows] = await Promise.all([
        dispatch(
          inventoryApi.endpoints.getRestockHistory.initiate(
            { restaurantId: user.restaurantId, branchId: selectedBranch?.id },
            { forceRefetch: true },
          ),
        ).unwrap(),
        dispatch(
          inventoryApi.endpoints.getMappedMenu.initiate(user.restaurantId, {
            forceRefetch: true,
          }),
        ).unwrap(),
        dispatch(
          billsApi.endpoints.getBills.initiate(
            {
              restaurantId: user.restaurantId,
              branchId: selectedBranch?.id,
              from: monthStart,
              to: monthEnd,
            },
            { forceRefetch: true },
          ),
        ).unwrap(),
      ]);

      const record = restockRecords.find(
        (r: any) => r.month === currentMonthNum && r.year === currentYear,
      );
      if (record?.data && !Array.isArray(record.data)) {
        savedWeeks = record.data;
      }
      freshMenuItems = mapped || [];
      monthBills = monthBillRows || [];
    } catch {
      // silent — fall back to baseRows / zero consumption
    }

    // Normalize small units to human-friendly larger units in the template
    const normalizeIngUnit = (unit: string): string => {
      const u = (unit || "").toLowerCase();
      if (u === "gram" || u === "gm" || u === "g") return "Kg";
      if (u === "ml" || u === "millilitre" || u === "milliliter")
        return "Litre";
      return unit || "Kg";
    };
    // Multiplier to convert a saved quantity to the normalized unit (gram→Kg = /1000, etc.)
    const ingUnitMult = (unit: string): number => {
      const u = (unit || "").toLowerCase();
      return u === "gram" ||
        u === "gm" ||
        u === "g" ||
        u === "ml" ||
        u === "millilitre" ||
        u === "milliliter"
        ? 1 / 1000
        : 1;
    };

    const baseRows = Object.entries(ingredients).flatMap(
      ([category, items]: any) =>
        items.map((item: any) => ({
          Category: category,
          Ingredient: item.name,
          Unit: normalizeIngUnit(item.unit || "Kg"),
        })),
    );

    /* =========================================================
     CONSUMPTION CALCULATION — deduct orders from stock per week
  ========================================================= */

    // Build menuItemId → ingredient mappings from freshly fetched data
    const itemIngMap = new Map<number, any[]>();
    for (const mi of freshMenuItems) {
      if (mi.id && mi.menuItemIngredients?.length) {
        itemIngMap.set(mi.id, mi.menuItemIngredients);
      }
    }

    // weekConsumed[weekIndex][ingredientName.lower] = qty consumed in that calendar week (always in Kg/Litre)
    // Week 0 = days 1-7, Week 1 = days 8-14, etc. — use day-of-month to avoid timezone edge cases
    const weekConsumed: Record<number, Record<string, number>> = {};
    for (const bill of monthBills) {
      if (!bill.createdAt) continue;
      const dayOfMonth = new Date(bill.createdAt).getDate();
      const wIdx = Math.floor((dayOfMonth - 1) / 7);
      if (wIdx > 4) continue;
      if (!weekConsumed[wIdx]) weekConsumed[wIdx] = {};
      for (const item of bill.items || []) {
        if (!item.menuItemId) continue;
        const mappings = itemIngMap.get(item.menuItemId);
        if (!mappings) continue;
        const soldQty = Number(item.quantity || 0);
        for (const m of mappings) {
          const key = (m.ingredient?.name || "").toLowerCase().trim();
          let consumed = Number(m.quantity || 0) * soldQty;
          const mUnit = (m.unit || "").toLowerCase();
          // Always normalize consumed to Kg/Litre regardless of ingredient base unit
          if (mUnit === "gram" || mUnit === "gm" || mUnit === "g")
            consumed /= 1000;
          else if (
            mUnit === "ml" ||
            mUnit === "millilitre" ||
            mUnit === "milliliter"
          )
            consumed /= 1000;
          weekConsumed[wIdx][key] = (weekConsumed[wIdx][key] || 0) + consumed;
        }
      }
    }

    // closing stock of week N carries forward as opening stock of week N+1
    const prevClosing: Record<string, number> = {};

    /* =========================================================
     CREATE 5 WEEK SHEETS
  ========================================================= */

    for (let week = 1; week <= 5; week++) {
      const weekKey = `week${week}`;
      const weekRows: any[] = savedWeeks[weekKey] || [];
      const sourceData = weekRows.length > 0 ? weekRows : baseRows;

      const worksheet = workbook.addWorksheet(
        `Week-${week}-${currentMonth}-${currentYear}`,
      );

      /* =========================================================
       HEADERS
    ========================================================= */

      const headers: string[] = [
        "Category",
        "Ingredient",
        "Unit",

        "Opening Qty",
        "Opening Price",
        "Opening Value",
      ];

      /* =========================================================
       7 DAYS
    ========================================================= */

      for (let day = 1; day <= 7; day++) {
        headers.push(`Day ${day} Qty`, `Day ${day} Price`, `Day ${day} Total`);
      }

      /* =========================================================
       WEEK SUMMARY
    ========================================================= */

      headers.push(
        "Week Purchase",
        "Week Inventory",
        "Week Inventory Cost",
        "Closing Qty",
        "Closing Value",
        "Expense",
      );

      worksheet.addRow(headers);

      /* =========================================================
       HEADER STYLE
    ========================================================= */

      const headerRow = worksheet.getRow(1);

      headerRow.height = 42;

      headerRow.eachCell((cell) => {
        cell.font = {
          bold: true,
          color: {
            argb: "FFFFFF",
          },
        };

        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: {
            argb: "EF4444",
          },
        };

        cell.alignment = {
          vertical: "middle",
          horizontal: "center",
          wrapText: true,
        };

        cell.border = {
          top: {
            style: "thin",
          },
          left: {
            style: "thin",
          },
          bottom: {
            style: "thin",
          },
          right: {
            style: "thin",
          },
        };
      });

      /* =========================================================
       COLUMN WIDTHS
    ========================================================= */

      worksheet.columns.forEach((column, index) => {
        if (index <= 2) {
          column.width = 24;
        } else {
          column.width = 16;
        }
      });

      /* =========================================================
       ADD DATA ROWS
    ========================================================= */

      let rowNumber = 2;

      sourceData.forEach((rowData: any) => {
        const row = worksheet.getRow(rowNumber);
        const ingName = (rowData.Ingredient || "").toLowerCase().trim();

        // If saved data was in gram/ml, convert quantities to Kg/Litre for consistent display
        const mult = ingUnitMult(rowData.Unit || "Kg");

        // Week 1: use stored/entered opening qty; weeks 2-5: carry forward prev week's closing
        const openingQty =
          week === 1
            ? Number(rowData["Opening Qty"] || 0) * mult
            : (prevClosing[ingName] ??
              Number(rowData["Opening Qty"] || 0) * mult);

        /* =====================================================
         BASIC INFO
      ===================================================== */

        row.getCell(1).value = rowData.Category || "";

        row.getCell(2).value = rowData.Ingredient || "";

        row.getCell(3).value = normalizeIngUnit(rowData.Unit || "Kg");

        /* =====================================================
         OPENING STOCK
      ===================================================== */

        row.getCell(4).value = openingQty;

        row.getCell(5).value = Number(rowData["Opening Price"] || 0);

        row.getCell(6).value = {
          formula: `D${rowNumber}*E${rowNumber}`,
        };

        /* =====================================================
         DAILY PURCHASES
      ===================================================== */

        let currentCol = 7;

        const dailyTotals: string[] = [];

        const dailyQtys: string[] = [];

        for (let day = 1; day <= 7; day++) {
          const qtyCol = worksheet.getColumn(currentCol).letter;

          const priceCol = worksheet.getColumn(currentCol + 1).letter;

          const totalCol = worksheet.getColumn(currentCol + 2).letter;

          // Restore saved values, converting gram/ml → Kg/Litre if needed

          row.getCell(currentCol).value =
            Number(rowData[`Day ${day} Qty`] || 0) * mult;

          row.getCell(currentCol + 1).value = Number(
            rowData[`Day ${day} Price`] || 0,
          );

          // DAILY TOTAL

          row.getCell(currentCol + 2).value = {
            formula: `${qtyCol}${rowNumber}*${priceCol}${rowNumber}`,
          };

          dailyQtys.push(`${qtyCol}${rowNumber}`);

          dailyTotals.push(`${totalCol}${rowNumber}`);

          currentCol += 3;
        }

        /* =====================================================
         WEEK SUMMARY
      ===================================================== */

        const purchaseCol = worksheet.getColumn(currentCol).letter;

        const inventoryQtyCol = worksheet.getColumn(currentCol + 1).letter;

        const inventoryCostCol = worksheet.getColumn(currentCol + 2).letter;

        const closingQtyCol = worksheet.getColumn(currentCol + 3).letter;

        const closingValueCol = worksheet.getColumn(currentCol + 4).letter;

        // PURCHASE TOTAL

        row.getCell(currentCol).value = {
          formula: dailyTotals.join("+"),
        };

        // INVENTORY QTY

        row.getCell(currentCol + 1).value = {
          formula: `D${rowNumber}+${dailyQtys.join("+")}`,
        };

        // INVENTORY COST

        row.getCell(currentCol + 2).value = {
          formula: `F${rowNumber}+${purchaseCol}${rowNumber}`,
        };

        // CLOSING STOCK QTY — opening + purchases - consumption (all values normalized to Kg/Litre)
        const weekPurchaseQty = [1, 2, 3, 4, 5, 6, 7].reduce(
          (sum, d) => sum + Number(rowData[`Day ${d} Qty`] || 0) * mult,
          0,
        );
        const consumed = weekConsumed[week - 1]?.[ingName] || 0;
        const closingQty = Math.max(0, openingQty + weekPurchaseQty - consumed);
        prevClosing[ingName] = closingQty;

        row.getCell(currentCol + 3).value = closingQty;

        // CLOSING VALUE

        row.getCell(currentCol + 4).value = {
          formula: `IF(${inventoryQtyCol}${rowNumber}=0,0,(${closingQtyCol}${rowNumber}/${inventoryQtyCol}${rowNumber})*${inventoryCostCol}${rowNumber})`,
        };

        // EXPENSE

        row.getCell(currentCol + 5).value = {
          formula: `${inventoryCostCol}${rowNumber}-${closingValueCol}${rowNumber}`,
        };

        /* =====================================================
         ROW STYLE
      ===================================================== */

        row.eachCell((cell) => {
          cell.border = {
            top: {
              style: "thin",
              color: {
                argb: "E5E7EB",
              },
            },
            left: {
              style: "thin",
              color: {
                argb: "E5E7EB",
              },
            },
            bottom: {
              style: "thin",
              color: {
                argb: "E5E7EB",
              },
            },
            right: {
              style: "thin",
              color: {
                argb: "E5E7EB",
              },
            },
          };

          cell.alignment = {
            vertical: "middle",
            horizontal: "center",
          };
        });

        rowNumber++;
      });

      /* =========================================================
       FREEZE PANES
    ========================================================= */

      worksheet.views = [
        {
          state: "frozen",
          xSplit: 3,
          ySplit: 1,
        },
      ];

      /* =========================================================
       AUTO FILTER
    ========================================================= */

      worksheet.autoFilter = {
        from: "A1",
        to: `${worksheet.getColumn(worksheet.columnCount).letter}1`,
      };
    }

    /* =========================================================
     DOWNLOAD
  ========================================================= */

    const buffer = await workbook.xlsx.writeBuffer();

    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    saveAs(blob, `${currentMonth}-${currentYear}-inventory-template.xlsx`);
  };
  const handleUploadRestockSheet = (e: any) => {
    // Held before the input is reset below — `e.target` is pooled and the
    // handler continues asynchronously.
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) return;

    const reader = new FileReader();

    // `onload` was an async function with no try/catch, so anything
    // loadWorkbook threw on — a corrupt file, an .xls the parser can't read —
    // became an unhandled rejection: no message, no spinner, nothing on
    // screen. The user was left looking at an unchanged page.
    reader.onload = async (evt: any) => {
      // The spinner belongs around the parse too. It used to start inside
      // saveRestockHistory, i.e. only after the whole workbook had already
      // been read client-side — which is the slow part.
      setUploadingRestock(true);
      try {
        const data = new Uint8Array(evt.target.result);

        const workbook = await loadWorkbook(data);

        const allWeeks: any = {};

        workbook.worksheets.forEach((worksheet, index) => {
          allWeeks[`week${index + 1}`] = sheetToJson(worksheet);
        });

        setRestockHistory(allWeeks);

        await saveRestockHistory(allWeeks);
      } catch {
        notify("Couldn't read that sheet — check it's the inventory template");
      } finally {
        setUploadingRestock(false);
      }
    };

    reader.onerror = () => {
      setUploadingRestock(false);
      notify("Couldn't read that file");
    };

    reader.readAsArrayBuffer(file);

    // Cleared so picking the SAME file again still fires a change event. After
    // a failed upload the obvious next move is to retry with the same file,
    // and that used to do nothing at all.
    input.value = "";
  };

  // Its only caller already owns the spinner and the catch, so this no longer
  // sets `uploadingRestock` itself — it used to turn it on after the parse had
  // finished, which is the part worth showing a spinner for.
  const saveRestockHistory = async (uploadedData?: any) => {
    try {
      // `user.restaurantId` below was unguarded while the branch beside it was
      // checked, so a missing user threw a TypeError before the request and
      // landed in the generic catch as "Failed to save restock history".
      if (!user?.restaurantId || !selectedBranch?.id) {
        notify("Please select branch", "warning");

        return;
      }

      // The month on screen, not whatever month it happens to be today. Now
      // that past months can be browsed, uploading a sheet while looking at
      // August would otherwise have silently overwritten September's.
      const currentDate = new Date();
      const month = activeRestockMonth?.month ?? currentDate.getMonth() + 1;
      const year = activeRestockMonth?.year ?? currentDate.getFullYear();

      await saveRestockHistoryMutation({
        restaurantId: user.restaurantId,
        branchId: selectedBranch.id,
        month,
        year,
        data: uploadedData || restockHistory,
      }).unwrap();
    } catch {
      notify("Failed to save restock history");
    }
  };

  const aiAlerts: any[] = [];

  /* HIGH FOOD COST */
  mappedItems.forEach((item: any) => {
    const totalRecipeCost =
      item.menuItemIngredients?.reduce((sum: number, mapping: any) => {
        const ingredient = mapping.ingredient;
        if (!ingredient) return sum;
        const qty = Number(mapping.quantity || 0);
        const price = Number(ingredient.pricePerUnit || 0);
        let cost = 0;
        const mappingUnit = mapping.unit?.toLowerCase();
        const ingredientUnit = ingredient.unit?.toLowerCase();
        if (mappingUnit === ingredientUnit) {
          cost = qty * price;
        } else if (
          ingredientUnit === "kg" &&
          (mappingUnit === "gram" || mappingUnit === "gm")
        ) {
          cost = (qty / 1000) * price;
        } else if (ingredientUnit === "litre" && mappingUnit === "ml") {
          cost = (qty / 1000) * price;
        } else {
          cost = qty * price;
        }
        return sum + cost;
      }, 0) || 0;

    const menuPrice = Number(item.price || 0);
    const foodCostPercent =
      menuPrice > 0 ? (totalRecipeCost / menuPrice) * 100 : 0;

    if (foodCostPercent > 45) {
      aiAlerts.push({
        title: "Over Portioning",
        desc: `${item.name} food cost is ${foodCostPercent.toFixed(0)}%`,
        color: "bg-orange-500",
        text: "text-orange-600",
      });
    }
  });

  /* STOCK MISMATCH — consumption exceeds recorded stock */

  ingredientAnalytics.forEach((item: any) => {
    const allIngredients = Object.values(ingredients || {}).flat() as any[];
    const ingredientData = allIngredients.find(
      (i: any) => i.name === item.ingredient,
    );
    if (!ingredientData) return;
    const remaining = Number(ingredientData.quantity || 0);
    const consumed = Number(item.consumed || 0);
    if (consumed > remaining) {
      aiAlerts.push({
        title: "Stock Mismatch",
        desc: `${item.ingredient} consumption exceeds stock`,
        color: "bg-[#b10000]",
        // `text` is the class for the description, rendered on the panel's own
        // white ground — it was "text-white", so the single most severe alert
        // was the one alert nobody could read. It was written for a filled red
        // card that no longer exists; the other five all use a -600 tone.
        text: "text-danger-600",
      });
    }
  });

  /* LOW STOCK — checked against every ingredient (not just ones with sales
     history), using each ingredient's own configurable reorder level. */

  Object.values(ingredients || {})
    .flat()
    .forEach((ingredientData: any) => {
      if (!ingredientData?.name) return;
      const remaining = Number(ingredientData.quantity ?? 0);
      const reorderLevel =
        ingredientData.reorderLevel != null &&
        ingredientData.reorderLevel !== ""
          ? Number(ingredientData.reorderLevel)
          : 2;
      if (remaining <= reorderLevel) {
        const linkedVendor = ingredientData.vendor?.[0]?.vendor;
        aiAlerts.push({
          title: "Low Stock Alert",
          desc: `${ingredientData.name} stock running low (${remaining} ${ingredientData.unit || ""} left)`,
          color: "bg-yellow-500",
          text: "text-yellow-600",
          vendorId: linkedVendor?.id,
          vendorName: linkedVendor?.name,
          ingredientName: ingredientData.name,
        });
      }
    });
  /* DAILY STOCK AUDIT REMINDER — after branch closing time, if today's
     closing-stock audit hasn't been submitted yet. */
  if (selectedBranch?.closingTime && todayAuditCount === 0) {
    const [closeH, closeM] = selectedBranch.closingTime.split(":").map(Number);
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const closingMinutes = (closeH || 0) * 60 + (closeM || 0);
    if (nowMinutes >= closingMinutes) {
      aiAlerts.push({
        title: "Daily Stock Pending",
        desc: `Closing time (${selectedBranch.closingTime}) has passed — submit today's closing stock audit`,
        color: "bg-orange-500",
        text: "text-orange-600",
      });
    }
  }

  /* HIGH WASTAGE */
  ingredientMappings.forEach((mapping: any) => {
    const waste = Number(mapping.wastage || 0);
    if (waste > 10) {
      aiAlerts.push({
        title: "Untracked Waste",
        desc: `${mapping.ingredient?.name} wastage at ${waste}%`,
        color: "bg-yellow-500",
        text: "text-yellow-600",
      });
    }
  });

  /* FALLBACK */

  if (!aiAlerts.length) {
    aiAlerts.push({
      title: "Inventory Healthy",
      desc: "No operational risks detected",
      color: "bg-emerald-500",
      text: "text-emerald-600",
    });
  }
  /**
   * One cached payload, two derivations.
   *
   * This used to be a single effect keyed on `[selectedBranch?.id,
   * selectedWeek]`, which meant picking a different week refetched this
   * payload, the mappings and the month's bills. Only the restock formatting
   * depends on the week, and it needs no network at all — so the fetch is keyed
   * on the branch and the week-dependent shaping is a separate effect over the
   * cached result.
   */
  const { data: menuManagement } = useGetMenuManagementQuery(
    { restaurantId: user?.restaurantId as number, branchId: selectedBranch?.id },
    { skip: !user?.restaurantId || !selectedBranch?.id },
  );

  /**
   * Two kinds of assignment, and they cannot share an effect.
   *
   * `menuItems` is a read-only mirror of the payload, so it is safe to
   * overwrite whenever it refreshes.
   *
   * The ingredient rows are not: they are an editable draft, and the Item
   * Mapping selection is a choice someone made. Both used to be re-seeded here
   * on every payload change, which was harmless while the payload only
   * refetched on a branch or week change. It stopped being harmless the moment
   * menu-item writes began invalidating it — saving a menu item would have
   * discarded half-typed ingredient rows and jumped the mapping selection back
   * to the first item.
   *
   * So the draft and the selection are seeded once per branch, and the mirrors
   * follow the cache.
   */
  const seededBranch = useRef<number | null>(null);

  useEffect(() => {
    if (!menuManagement) return;
    setMenuItems(menuManagement.menuItems || []);
  }, [menuManagement]);

  useEffect(() => {
    if (!menuManagement) return;
    const branchId = selectedBranch?.id ?? null;
    if (seededBranch.current === branchId) return;
    seededBranch.current = branchId;

    if (menuManagement.menuItems?.length) {
      setSelectedMenuItem(menuManagement.menuItems[0]);
    }

    const groupedIngredients = (menuManagement.ingredients || []).reduce(
      (acc: any, item: any) => {
        const categoryName = item.category?.name || "Others";
        if (!acc[categoryName]) {
          acc[categoryName] = [];
        }
        acc[categoryName].push({
          id: item.id,
          name: item.name,
          quantity: item.quantity,
          unit: item.unit,
          purchasePrice: item.purchasePrice,
          pricePerUnit: item.pricePerUnit,
          reorderLevel: item.reorderLevel,
          vendor: item.ingredientVendors,
        });
        return acc;
      },
      {},
    );
    setIngredients(groupedIngredients);
  }, [menuManagement, selectedBranch?.id]);

  /**
   * Every month the branch has uploaded a sheet for, newest first, plus the
   * current month even when it has none yet — that is where an upload lands,
   * so it has to be selectable.
   */
  const restockMonths: { key: string; month: number; year: number; label: string }[] =
    useMemo(() => {
      const now = new Date();
      const seen = new Map<string, { month: number; year: number }>();
      seen.set(`${now.getFullYear()}-${now.getMonth() + 1}`, {
        month: now.getMonth() + 1,
        year: now.getFullYear(),
      });
      for (const entry of menuManagement?.restocks || []) {
        if (entry?.month && entry?.year) {
          seen.set(`${entry.year}-${entry.month}`, { month: entry.month, year: entry.year });
        }
      }
      return Array.from(seen.entries())
        .map(([key, v]) => ({
          key,
          ...v,
          label: new Date(v.year, v.month - 1, 1).toLocaleString("default", {
            month: "short",
            year: "numeric",
          }),
        }))
        .sort((a, b) => (b.year - a.year) || (b.month - a.month));
    }, [menuManagement]);

  const activeRestockMonth =
    restockMonths.find((m) => m.key === selectedRestockMonth) ?? restockMonths[0];

  const activeRestockSheets: Record<string, any[]> =
    (menuManagement?.restocks || []).find(
      (item: any) =>
        item.month === activeRestockMonth?.month && item.year === activeRestockMonth?.year,
    )?.data || {};

  /**
   * Only the weeks this month's upload actually contains. The tab offered
   * Week 1 through Week 5 unconditionally, so a month with three sheets showed
   * five buttons and two of them landed on "No inventory data available" with
   * no hint that the week simply does not exist.
   */
  const availableRestockWeeks = Object.keys(activeRestockSheets)
    .filter((k) => /^week\d+$/.test(k) && (activeRestockSheets[k]?.length ?? 0) > 0)
    .sort((a, b) => Number(a.slice(4)) - Number(b.slice(4)));

  // Week-dependent only. No request: the sheets are already in the payload
  // above, and this reshapes the chosen week's rows for the Restock tab.
  useEffect(() => {
    if (!menuManagement) return;

    const selectedWeekData = activeRestockSheets[selectedWeek] || [];
    const formattedRestocks =
      selectedWeekData.map((item: any) => {
        // TOTAL PURCHASE QTY
        const totalPurchaseQty =
          Number(item["Day 1 Qty"] || 0) +
          Number(item["Day 2 Qty"] || 0) +
          Number(item["Day 3 Qty"] || 0) +
          Number(item["Day 4 Qty"] || 0) +
          Number(item["Day 5 Qty"] || 0) +
          Number(item["Day 6 Qty"] || 0) +
          Number(item["Day 7 Qty"] || 0);

        /**
         * Every figure below maps to a column the uploaded sheet actually has.
         *
         * It used to claim more than that. `TotalWeeklyExpense` and
         * `MonthlyRMExpense` were both `item["Expense"]` — the same number as
         * `Week1Expense` — so the table printed one value under three
         * different headers and two of them were always identical. There is no
         * separate raw-material figure anywhere in this sheet to fill them
         * with, so the invented fields are gone rather than faked.
         *
         * Dropped with them: OpeningStockPrice, Week1Price (and the per-day
         * average that only fed it), Week1ClosingStock and MonthClosingValue —
         * computed on every row of every upload and rendered nowhere.
         *
         * `WeekPurchaseAmount` is the sheet's own "Week Purchase" column,
         * renamed from `TotalPurchaseAmount` because the table was labelling it
         * "Monthly Purchase". This sheet covers one week; there was never a
         * monthly figure in it.
         */
        return {
          Category: item.Category,
          Ingredient: item.Ingredient,
          Unit: item.Unit,
          // OPENING
          OpeningStockQty: Number(item["Opening Qty"] || 0),
          OpeningStockValue: Number(item["Opening Value"] || 0),
          // THE SELECTED WEEK
          Week1PurchaseQty: totalPurchaseQty,
          Week1Expense: Number(item["Expense"] || 0),
          Week1ClosingValue: Number(item["Closing Value"] || 0),
          WeekPurchaseAmount: Number(item["Week Purchase"] || 0),
        };
      }) || [];

    setRestocks(formattedRestocks);
    setRestockHistory(activeRestockSheets);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuManagement, selectedWeek, activeRestockMonth?.key]);

  /**
   * Keep the week selection inside the month being shown. Switching to a month
   * with three sheets while Week 5 was selected used to leave the table empty
   * with no explanation.
   */
  useEffect(() => {
    if (!availableRestockWeeks.length) return;
    if (!availableRestockWeeks.includes(selectedWeek)) {
      setSelectedWeek(availableRestockWeeks[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRestockMonth?.key, availableRestockWeeks.join(",")]);

  // Bills are a query now; only the mapping load is still imperative, because
  // it also reseeds the Item Mapping selection.
  useEffect(() => {
    fetchMenuItemMappings();
  }, [selectedBranch?.id]);



  // Owned by useAddOns: the list is read by this page's attach modal and
  // managed by the Add-Ons tab, so neither one can hold it.
  // The whole object goes to the Add-Ons tab, which manages it; the page
  // itself only needs the groups, for the per-item attach modal.
  const addOns = useAddOns();
  const [saveRestockHistoryMutation] = useSaveRestockHistoryMutation();
  const [attachAddOnGroup] = useAttachAddOnGroupMutation();
  const [detachAddOnGroup] = useDetachAddOnGroupMutation();
  const { addOnGroups } = addOns;

  /**
   * Which groups are already on this item. Fetched imperatively rather than as
   * a hook query because it is per-item and only wanted while the modal is
   * open — `initiate` still goes through the same cache, so opening the same
   * item twice in a row costs nothing.
   */
  const openAttachModal = async (item: any) => {
    setAttachModal({ open: true, item, attachedIds: new Set() });
    try {
      const groups = await dispatch(
        addonsApi.endpoints.getMenuItemAddOnGroups.initiate(item.id),
      ).unwrap();
      setAttachModal({
        open: true,
        item,
        attachedIds: new Set((groups || []).map((g: any) => g.id)),
      });
    } catch {
      /* silent */
    }
  };

  const handleToggleAttach = async (groupId: number) => {
    if (!attachModal.item) return;
    const menuItemId = attachModal.item.id;
    const isAttached = attachModal.attachedIds.has(groupId);
    // Optimistic update. Kept local rather than moved into an RTK Query cache
    // patch: the checkbox is the modal's own state, and a round trip per click
    // would be worse than what is here.
    setAttachModal((prev) => {
      const next = new Set(prev.attachedIds);
      if (isAttached) next.delete(groupId);
      else next.add(groupId);
      return { ...prev, attachedIds: next };
    });
    try {
      const run = isAttached ? detachAddOnGroup : attachAddOnGroup;
      await run({ menuItemId, addOnGroupId: groupId }).unwrap();
    } catch {
      // A checkbox that claims a group is attached when it isn't describes an
      // add-on customers cannot order. Put it back and say so.
      setAttachModal((prev) => {
        const next = new Set(prev.attachedIds);
        if (isAttached) next.add(groupId);
        else next.delete(groupId);
        return { ...prev, attachedIds: next };
      });
      notify("Failed to update the add-ons on this item");
    }
  };



  return (
    <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
      <div className="mx-auto flex h-full w-full flex-col gap-2 overflow-hidden">
        {/* ================= HEADER + TABS ================= */}
        <div className="border border-gray-200 bg-white">
          <div className="flex items-center gap-2.5 px-3 py-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-[#b10000]">
              <CakeIcon className="h-4 w-4 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[17px] font-bold leading-tight tracking-tight text-gray-900">
                Menu Operations
              </h1>
              <p className="truncate text-[11px] leading-tight text-gray-500">
                {activeTabMeta?.description}
              </p>
            </div>
          </div>

          {/* Eight tabs as a strip, not a 2×5 grid of 66px cards. Picking a tab
              was costing more of the first screen than the tab's own content
              got, and seven of the eight descriptions were never relevant. */}
          <div className="border-t border-gray-200 bg-gray-50/60 px-3 py-1.5">
            <TabStrip tabs={TAB_STRIP} value={activeTab} onChange={setActiveTab} />
          </div>
        </div>

        {/* ================= CONTENT ================= */}
        {/* No backdrop-blur here: a backdrop filter makes this element the
            containing block for position:fixed descendants, so every tab's
            fixed-overlay modal was centred on this (very tall) card instead of
            the viewport, and had to be scrolled to. */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* MENU */}
          {activeTab === "menu" && (
            <MenuTab editor={menuEditor} categories={menuCategories} openAttachModal={openAttachModal} />
          )}

          {/* INGREDIENTS */}
          {activeTab === "ingredients" && (
            <IngredientsTab editor={ingredientEditor} loading={loading} />
          )}
          {/* RESTOCK */}
          {activeTab === "restock" && (
            <RestockTab
              analytics={analytics}
              restocks={restocks}
              selectedWeek={selectedWeek}
              setSelectedWeek={setSelectedWeek}
              availableWeeks={availableRestockWeeks}
              months={restockMonths}
              selectedMonthKey={activeRestockMonth?.key ?? ""}
              setSelectedMonthKey={setSelectedRestockMonth}
              uploadingRestock={uploadingRestock}
              downloadInventoryTemplate={downloadInventoryTemplate}
              handleUploadRestockSheet={handleUploadRestockSheet}
            />
          )}
          {/* ITEM MAPPING */}
          {activeTab === "mapping" && (
            <ItemMappingTab mapping={mapping} menuItems={menuItems} allIngredients={allIngredients} avgRecipeCost={avgRecipeCost} />
          )}
          {/* ANALYTICS */}
          {activeTab === "analytics" && (
            <AnalyticsTab analytics={analytics} allIngredients={allIngredients} aiAlerts={aiAlerts} />
          )}

          {/* ================= MENU ENGINEERING ================= */}
          {activeTab === "engineering" && <MenuEngineeringMatrixTab />}

          {/* ================= ADD-ONS ================= */}
          {activeTab === "addons" && (
            <AddOnsTab addOns={addOns} />
          )}

          {/* ================= OPERATIONS (SOP CHECKLISTS) ================= */}
          {activeTab === "operations" && (
            <OperationsTab menuItems={menuItems} />
          )}

          {/* ================= ATTACH ADD-ON GROUPS TO ITEM ================= */}
          {/* Headless UI's Dialog, matching MenuTab's and OperationsTab's
              modals: this was a bare pair of divs with no role, no aria-modal,
              nothing naming it, no Escape, and focus free to tab out to the
              page behind it.

              No <DialogPanel>, deliberately — without one Headless UI treats
              the backdrop as inside the dialog, so a click there no longer
              closes it. Each checkbox here writes immediately, but the
              backdrop was still the easiest way to lose track of what had been
              toggled; closing is now Cancel, the close button, or Escape. */}
          <HeadlessDialog
            open={attachModal.open && !!attachModal.item}
            onClose={() =>
              setAttachModal({ open: false, item: null, attachedIds: new Set() })
            }
            className="relative z-50"
          >
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
              <div className="w-full max-w-sm border border-gray-200 bg-white p-3 shadow-xl max-h-[90vh] overflow-y-auto">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <DialogTitle className="text-[13px] font-bold text-gray-900">
                      Add-Ons for {attachModal.item?.name}
                    </DialogTitle>
                    <p className="text-[11px] text-gray-500">
                      Choose which groups apply to this dish
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setAttachModal({
                        open: false,
                        item: null,
                        attachedIds: new Set(),
                      })
                    }
                    aria-label="Close"
                    className="flex h-6 w-6 shrink-0 items-center justify-center border border-gray-200 text-gray-500 hover:bg-gray-50"
                  >
                    <XMarkIcon className="h-3.5 w-3.5" />
                  </button>
                </div>

                {addOnGroups.length === 0 ? (
                  <p className="text-[12px] text-gray-400">
                    No add-on groups yet — create one in the Add-Ons tab first.
                  </p>
                ) : (
                  <div className="max-h-80 divide-y divide-gray-100 overflow-y-auto border border-gray-200">
                    {addOnGroups.map((group: any) => {
                      const checked = attachModal.attachedIds.has(group.id);
                      return (
                        <label
                          key={group.id}
                          className={`flex cursor-pointer items-center justify-between gap-2 px-2.5 py-1.5 transition ${
                            checked ? "bg-gray-50" : "bg-white hover:bg-gray-50"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[12px] font-semibold text-gray-900">
                              {group.name}
                            </p>
                            <p className="text-[10px] text-gray-400">
                              {group.options?.length || 0} option
                              {group.options?.length === 1 ? "" : "s"}
                            </p>
                          </div>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleAttach(group.id)}
                            className="h-4 w-4 rounded border-gray-300 text-violet-600 focus:ring-violet-500"
                          />
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </HeadlessDialog>
        </div>
      </div>
    </main>
  );
}
