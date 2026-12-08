/**
 * The Getting Started guide — the game-style tutorial that walks a new
 * owner through everything the dashboard can do, screen by screen.
 *
 * The restaurant setup modal collects the bare minimum (a restaurant, one
 * branch, a menu). Nearly every screen after that expects more: tables and
 * billing on Shops, ingredients and recipe mappings under Operations, fixed
 * expenses on Insights Setup, vendors, dues, bank accounts, compliance. And
 * once the data is in, twenty-eight sidebar items and sixty-odd tabs of
 * analytics are waiting with no explanation of what EBITDA, a Plowhorse or a
 * forecast accuracy score are asking the owner to do.
 *
 * This file is the pure model: what the tasks are, which chapter each belongs
 * to, how many pts it is worth, and how to tell from live data whether it is
 * done. Nothing here touches React, the store or the network; the hook in
 * useOnboardingSignals.ts gathers the signals, and OnboardingProvider turns the
 * result into UI. Keeping the model pure is what makes it testable on its own.
 *
 * Three kinds of task:
 *   - `data` (Do) tasks are complete when the account actually has the thing
 *     (a table, an ingredient, a bank account). They cannot be ticked by hand,
 *     which is the point: a checklist you can tick without doing the work
 *     teaches nothing.
 *   - `visit` (Discover) tasks are complete once the person has opened the
 *     page — or, when the href names a `?tab=`, that tab. They exist so the
 *     owner knows every screen exists and what it is for.
 *   - `lesson` (Learn) tasks teach one metric or screen in a few lines and
 *     then ask one question about it. Answering correctly completes the task.
 *     A number you can define is a number you will act on.
 */

export type TaskKind = "data" | "visit" | "lesson";

export type Role = string;

/** Everything the completion checks look at. `null` means "not loaded yet". */
export interface TaskSignals {
  branchCount: number | null;
  menuItemCount: number | null;
  tableCount: number | null;
  billingConfigured: boolean | null;
  staffCount: number | null;
  ingredientCount: number | null;
  mappedItemCount: number | null;
  /** How many of the key Insights Setup expense/target fields hold a value. */
  insightsFilledFields: number | null;
  duesCount: number | null;
  vendorCount: number | null;
  equipmentCount: number | null;
  complianceCount: number | null;
  bankAccountCount: number | null;
  upiConfigured: boolean | null;
  budgetCount: number | null;
  addOnGroupCount: number | null;
  sopCount: number | null;
  discountCodeCount: number | null;
  scenarioCount: number | null;
  investmentCount: number | null;
}

export const EMPTY_SIGNALS: TaskSignals = {
  branchCount: null,
  menuItemCount: null,
  tableCount: null,
  billingConfigured: null,
  staffCount: null,
  ingredientCount: null,
  mappedItemCount: null,
  insightsFilledFields: null,
  duesCount: null,
  vendorCount: null,
  equipmentCount: null,
  complianceCount: null,
  bankAccountCount: null,
  upiConfigured: null,
  budgetCount: null,
  addOnGroupCount: null,
  sopCount: null,
  discountCodeCount: null,
  scenarioCount: null,
  investmentCount: null,
};

export interface Chapter {
  id: number;
  name: string;
  /** The title the owner earns on finishing the chapter. */
  badge: string;
  blurb: string;
}

export interface Lesson {
  /** The teaching, three or four short lines. */
  points: string[];
  question: string;
  options: string[];
  /** Index into `options`. */
  answer: number;
  /** Shown after a correct answer, and as the hint after a wrong one. */
  explanation: string;
}

export interface TaskProgress {
  current: number;
  target: number;
  /** Plural noun for the thing being counted: "dishes", "tables". */
  noun: string;
}

export interface Task {
  id: string;
  chapter: number;
  kind: TaskKind;
  title: string;
  /** Why this matters — what it unlocks or fixes. One or two sentences. */
  summary: string;
  /** Where "Go" takes you. May carry a `?tab=` so the right tab opens. */
  href: string;
  points: number;
  /** Who can do it. Omit for everyone who sees the guide. */
  roles?: Role[];
  /** The in-page walkthrough, in the order the person should do things. */
  steps: string[];
  /** Data tasks only. `null` while the signal is still loading. */
  check?: (s: TaskSignals) => boolean | null;
  /**
   * Count-based tasks: how far along the person is, so the tracker can say
   * "2 of 5 dishes" instead of leaving them to guess why nothing has ticked.
   * `null` while loading.
   */
  progress?: (s: TaskSignals) => TaskProgress | null;
  /** Lesson tasks only. */
  lesson?: Lesson;
}

/** The roles the guide is shown to at all. Staff logins have nothing to set up. */
export const GUIDE_ROLES: Role[] = ["OWNER", "MANAGER"];

const MANAGEMENT: Role[] = ["OWNER", "MANAGER"];

export const CHAPTERS: Chapter[] = [
  {
    id: 1,
    name: "Open the doors",
    badge: "Apprentice",
    blurb: "The essentials for taking your first order: branch, tables, menu, billing and staff.",
  },
  {
    id: 2,
    name: "Know your costs",
    badge: "Sous Chef",
    blurb: "Ingredients, recipes, vendors and fixed expenses — this is what turns sales into profit figures.",
  },
  {
    id: 3,
    name: "Run a tight ship",
    badge: "Head Chef",
    blurb: "Bank accounts, UPI at checkout, equipment, licences and a budget to measure against.",
  },
  {
    id: 4,
    name: "The daily floor",
    badge: "Floor Manager",
    blurb: "Bills, customers, kitchen, cash drawer, stock count and attendance — the screens you will open every day.",
  },
  {
    id: 5,
    name: "Menu intelligence",
    badge: "Menu Engineer",
    blurb: "Add-ons, restocking, wastage, the menu engineering matrix, SOPs and discounts — squeezing margin out of the menu.",
  },
  {
    id: 6,
    name: "Money in, money out",
    badge: "Finance Controller",
    blurb: "Insights, statements, dues, cash flow, banking and the reports your accountant asks for.",
  },
  {
    id: 7,
    name: "Plan ahead",
    badge: "Strategist",
    blurb: "Budgets, what-if scenarios, forecasts, investment appraisal and staffing plans.",
  },
  {
    id: 8,
    name: "Command centre",
    badge: "Executive",
    blurb: "The executive view, branch comparison, the AI advisor and the rest of the back office.",
  },
];

export const FINAL_BADGE = "Master Restaurateur";
export const STARTING_BADGE = "Newcomer";

const count = (n: number | null, atLeast = 1) => (n === null ? null : n >= atLeast);

/** A `progress` for a counted signal: capped at the target once it is met. */
const tally =
  (key: keyof TaskSignals, noun: string, target = 1) =>
  (s: TaskSignals): TaskProgress | null => {
    const value = s[key];
    if (value === null || typeof value !== "number") return null;
    return { current: Math.min(value, target), target, noun };
  };

// ── Compact constructors ─────────────────────────────────────────────────
// Sixty-odd tasks read better as one line of intent each than as sixty
// object literals with the same seven keys.

type Base = Pick<Task, "id" | "chapter" | "title" | "summary" | "href" | "steps"> & {
  points?: number;
  roles?: Role[];
};

const visit = (q: Base): Task => ({ kind: "visit", points: 20, ...q });

const learn = (q: Base & { lesson: Lesson }): Task => ({ kind: "lesson", points: 40, ...q });

const doIt = (
  q: Base & { check: Task["check"]; progress?: Task["progress"] },
): Task => ({ kind: "data", points: 50, ...q });

export const TASKS: Task[] = [
  // ══ Chapter 1 · Open the doors ═════════════════════════════════════════════
  doIt({
    id: "setup-restaurant",
    chapter: 1,
    title: "Set up your restaurant",
    summary:
      "Your restaurant, first branch and menu. Everything else in DineInk hangs off a branch, so nothing opens until this is done.",
    href: "/dashboard",
    points: 100,
    steps: [
      "Fill in Restaurant Details — name, contact, address and GSTIN.",
      "Add at least one branch with its city and pincode.",
      "Add a few menu categories and dishes with prices.",
      "Set the GST percentage and service charge for billing.",
      "Add your staff, then press Finish Setup.",
    ],
    check: (s) => count(s.branchCount),
  }),
  doIt({
    id: "add-tables",
    chapter: 1,
    title: "Add your tables",
    summary:
      "Dine-in orders are placed against a table. Tables also drive turn-time and occupancy on the Kitchen and Insights screens.",
    href: "/dashboard/shops",
    steps: [
      "Open Shops and make sure the right branch is selected at the top.",
      "Scroll to the Tables section and press Add Table.",
      "Name each table the way your floor staff say it (T1, Window 2) and set the seats.",
      "Press Save Changes at the top of the page.",
    ],
    check: (s) => count(s.tableCount),
    progress: tally("tableCount", "tables"),
  }),
  doIt({
    id: "billing-settings",
    chapter: 1,
    title: "Configure billing",
    summary:
      "GST rate, service charge, the order types you offer and the payment methods you accept. Every bill the POS prints reads these.",
    href: "/dashboard/shops",
    steps: [
      "Open Shops and scroll to Billing Settings.",
      "Tick the order types you serve — dine-in, takeaway, delivery.",
      "Enter your GST percentage and service charge, and choose whether prices include GST.",
      "Tick the payment methods your counter accepts, then Save Changes.",
    ],
    check: (s) => s.billingConfigured,
  }),
  doIt({
    id: "add-menu",
    chapter: 1,
    title: "Build out your menu",
    summary:
      "At least five dishes with prices. Menu Engineering, forecasts and the kitchen load all work per dish, so a thin menu means thin insights.",
    href: "/dashboard/menu-management?tab=menu",
    points: 75,
    steps: [
      "Open Operations — it lands on the Menu tab.",
      "Press Add Item; pick a category, name the dish and enter its price and prep time.",
      "Mark vegetarian or non-vegetarian so the POS can filter.",
      "Repeat until your everyday menu is in. You can bulk-import from Excel later.",
    ],
    check: (s) => count(s.menuItemCount, 5),
    progress: tally("menuItemCount", "dishes", 5),
  }),
  doIt({
    id: "add-staff",
    chapter: 1,
    title: "Add your team",
    summary:
      "Staff with salaries and shifts power Attendance, payroll, labour cost and the staffing plan. Give login access to whoever runs the counter.",
    href: "/dashboard/shops",
    steps: [
      "Open Shops and scroll to the Staff section.",
      "Press Add Staff; enter name, phone, department, monthly salary and shift.",
      "Turn on Login Access and set a password for anyone who will use the POS.",
      "Save Changes. Attendance picks them up immediately.",
    ],
    check: (s) => count(s.staffCount),
    progress: tally("staffCount", "staff"),
  }),

  // ══ Chapter 2 · Know your costs ════════════════════════════════════════════
  doIt({
    id: "add-ingredients",
    chapter: 2,
    title: "Stock your ingredients",
    summary:
      "Ingredients with a unit price are the base of food cost. Without them every dish shows 100% margin, which is a nice lie.",
    href: "/dashboard/menu-management?tab=ingredients",
    points: 75,
    steps: [
      "Open Operations and switch to the Ingredients tab.",
      "Press Add Ingredient; enter the name, unit (kg, litre, piece) and price per unit.",
      "Set the current quantity in stock and a reorder level so alerts fire before you run out.",
      "Link a vendor if you already know who supplies it.",
    ],
    check: (s) => count(s.ingredientCount),
    progress: tally("ingredientCount", "ingredients"),
  }),
  doIt({
    id: "map-recipes",
    chapter: 2,
    title: "Map recipes to dishes",
    summary:
      "Tell DineInk what goes into each dish. This is what makes food cost, wastage, stock depletion and reorder forecasts real.",
    href: "/dashboard/menu-management?tab=mapping",
    points: 100,
    steps: [
      "Open Operations and switch to Item Mapping.",
      "Pick a dish, then add each ingredient and the quantity one plate uses.",
      "Watch the recipe cost update as you go — that is your true cost per plate.",
      "Start with your ten best sellers; they carry most of your food cost.",
    ],
    check: (s) => count(s.mappedItemCount),
    progress: tally("mappedItemCount", "dishes mapped"),
  }),
  doIt({
    id: "add-vendors",
    chapter: 2,
    title: "Add your vendors",
    summary:
      "Who you buy from, what you owe them and when. Vendors feed Cash Flow, dues and the price-history comparison.",
    href: "/dashboard/vendors",
    steps: [
      "Open Vendors and press Add Vendor.",
      "Enter the name, phone, vendor type and payment terms.",
      "Record an invoice against the vendor when the next delivery arrives.",
      "Use Reorder to message them over WhatsApp straight from the row.",
    ],
    check: (s) => count(s.vendorCount),
    progress: tally("vendorCount", "vendors"),
  }),
  doIt({
    id: "insights-setup",
    chapter: 2,
    title: "Enter your fixed expenses",
    summary:
      "Rent, EMIs, utilities and your targets. EBITDA, break-even and the AI advisor are all computed from these — leave them empty and the screens show zero.",
    href: "/dashboard/insights?tab=Insights%20Setup",
    points: 100,
    steps: [
      "Open Insights and switch to the Insights Setup tab.",
      "Fill in Fixed Expenses — rent, loan EMI, internet, insurance, licences.",
      "Fill in Variable Expenses — electricity, gas, packaging, aggregator commission.",
      "Set your Financial Targets and press Save. The readiness bar shows how far you have got.",
    ],
    check: (s) => count(s.insightsFilledFields, 3),
    progress: tally("insightsFilledFields", "fields filled", 3),
  }),
  doIt({
    id: "monthly-dues",
    chapter: 2,
    title: "Record this month's dues",
    summary:
      "Rent, salaries, electricity and EMIs with their due dates. The payment calendar and Cash Flow warn you before a shortfall.",
    href: "/dashboard/dues?tab=Monthly%20Expenses",
    points: 75,
    roles: MANAGEMENT,
    steps: [
      "Open Dues — it lands on Monthly Expenses for the current month.",
      "Press Add Expense; pick a category, the amount due and the date it falls on.",
      "Do this for each recurring bill. They roll into the Payment Day Tracker automatically.",
      "Mark each one paid when the money goes out.",
    ],
    check: (s) => count(s.duesCount),
    progress: tally("duesCount", "dues"),
  }),

  // ══ Chapter 3 · Run a tight ship ═══════════════════════════════════════════
  doIt({
    id: "bank-account",
    chapter: 3,
    title: "Add a bank account",
    summary:
      "Your settlement account. Transactions and reconciliation sit under it, and the primary account is what reports quote.",
    href: "/dashboard/banking?tab=Bank%20Accounts",
    roles: MANAGEMENT,
    steps: [
      "Open Banking on the Bank Accounts tab and press Add Account.",
      "Enter the bank, account number, IFSC and which branch it belongs to.",
      "Mark one account as Primary.",
    ],
    check: (s) => count(s.bankAccountCount),
    progress: tally("bankAccountCount", "accounts"),
  }),
  doIt({
    id: "upi",
    chapter: 3,
    title: "Set up UPI at checkout",
    summary:
      "Your UPI ID becomes a QR code that appears on the POS payment screen the moment you save it.",
    href: "/dashboard/banking?tab=UPI",
    roles: MANAGEMENT,
    steps: [
      "Open Banking and switch to the UPI tab.",
      "Enter your UPI ID and the name customers should see.",
      "Press Save and check the generated QR code scans on your phone.",
    ],
    check: (s) => s.upiConfigured,
  }),
  doIt({
    id: "equipment",
    chapter: 3,
    title: "List your equipment",
    summary:
      "Ovens, fridges, the espresso machine — with purchase dates, warranties and EMIs. You get maintenance reminders and EMI outflows in Cash Flow.",
    href: "/dashboard/equipment",
    roles: MANAGEMENT,
    steps: [
      "Open Equipment and press Add Equipment.",
      "Enter the name, purchase date and price, and the warranty end date.",
      "If it is on EMI, add the monthly amount and tenure.",
      "Set a maintenance interval so the reminder fires.",
    ],
    check: (s) => count(s.equipmentCount),
    progress: tally("equipmentCount", "items"),
  }),
  doIt({
    id: "compliance",
    chapter: 3,
    title: "Track your licences",
    summary:
      "FSSAI, fire safety, pest control and GST filing dates. Expiry warnings arrive weeks ahead instead of as a notice on the door.",
    href: "/dashboard/compliance",
    points: 75,
    roles: MANAGEMENT,
    steps: [
      "Open Compliance. There is one card per licence type.",
      "On each card press Add and enter the licence number, issue and expiry dates.",
      "Upload a scan of the certificate so it is always to hand.",
      "For GST Filing, the next due date is worked out for you.",
    ],
    check: (s) => count(s.complianceCount),
    progress: tally("complianceCount", "licences"),
  }),
  doIt({
    id: "budget",
    chapter: 3,
    title: "Create your first budget",
    summary:
      "A monthly plan for revenue and each cost line. Budget vs Actual then shows where the month is drifting while you can still act.",
    href: "/dashboard/budget?tab=Budgets",
    points: 75,
    steps: [
      "Open Budget vs Actual and switch to the Budgets tab.",
      "Press Create Budget and choose the branch and month.",
      "Accept the suggested fixed costs (they come from your dues) or type your own.",
      "Set the revenue target and save. The Overview tab starts comparing immediately.",
    ],
    check: (s) => count(s.budgetCount),
    progress: tally("budgetCount", "budgets"),
  }),

  // ══ Chapter 4 · The daily floor ════════════════════════════════════════════
  visit({
    id: "visit-bills",
    chapter: 4,
    title: "Explore Bills",
    summary: "Every bill the POS has raised, filterable by date, order type and status, with a detail drawer per bill.",
    href: "/dashboard/bills",
    steps: [
      "Use the date pills in the top bar to change the range — they apply to every page.",
      "Click a bill to open its items, taxes, discount and payment method.",
    ],
  }),
  learn({
    id: "learn-bill-anatomy",
    chapter: 4,
    title: "Read a bill",
    summary: "Subtotal, discount, GST, service charge and packing charge — where each rupee on a bill goes.",
    href: "/dashboard/bills",
    steps: ["Open any bill's detail drawer and find the Subtotal, Discount, GST and Service Charge lines."],
    lesson: {
      points: [
        "Subtotal is the menu price of everything ordered, before anything is added or taken off.",
        "Discount comes off first. GST is then charged on the discounted amount at the rate set on Shops.",
        "Service charge is yours to keep; GST is collected on the government's behalf and paid out in your filing.",
        "Revenue on the Dashboard and in reports is the net figure — after discounts, without GST.",
      ],
      question: "A bill shows Subtotal ₹1,000, Discount ₹100 and GST 5%. How much GST is charged?",
      options: ["₹50", "₹45", "₹55", "₹100"],
      answer: 1,
      explanation: "GST is charged on the discounted amount: 5% of ₹900 is ₹45.",
    },
  }),
  visit({
    id: "visit-customers",
    chapter: 4,
    title: "Explore Customers",
    summary: "Every diner the POS has seen, with spend, visits, and a segment: Champion, Loyal, Potential, At Risk, Lost.",
    href: "/dashboard/customers",
    steps: [
      "Scan the KPI row: Customers, Repeat Rate, Avg Spend, Visit Frequency.",
      "Use the Message action on a row to reach a diner over WhatsApp.",
    ],
  }),
  learn({
    id: "learn-repeat-rate",
    chapter: 4,
    title: "Repeat rate and churn",
    summary: "The two numbers that say whether people come back, and the segment labels that tell you who to message.",
    href: "/dashboard/customers",
    steps: ["Find Repeat Rate and Churn Rate in the KPI row, then look at the segment counts."],
    lesson: {
      points: [
        "Repeat Rate is the share of customers who have visited more than once. Below about 30% means you are paying to acquire every meal.",
        "Churn Rate is the share who used to visit and have stopped. At Risk is the warning stage before Lost.",
        "Lifetime Value is what an average customer spends with you over their whole relationship; CAC is what it cost to win them.",
        "LTV : CAC above 3 is healthy. Below 1 means each new customer loses money.",
      ],
      question: "Which segment should a win-back WhatsApp message go to first?",
      options: ["Champion", "Loyal", "At Risk", "Potential"],
      answer: 2,
      explanation: "At Risk customers still remember you and have not yet left. Lost is harder and Champions do not need it.",
    },
  }),
  visit({
    id: "visit-kitchen",
    chapter: 4,
    title: "Explore Kitchen",
    summary: "Peak hour, hourly load, average completion time, SLA compliance and the slowest dishes — the operational view of the day.",
    href: "/dashboard/kitchen",
    steps: [
      "Look at the hourly load chart to see when the kitchen is under pressure.",
      "The Peak Hour Depletion section shows queue depth, utilisation and the ETA per order type.",
    ],
  }),
  learn({
    id: "learn-peak-hour",
    chapter: 4,
    title: "Peak hour and queue depth",
    summary: "What the kitchen numbers mean and which one tells you to add a pair of hands.",
    href: "/dashboard/kitchen",
    steps: ["Find Peak Hour, Current Queue Depth and Current Utilization on the Kitchen screen."],
    lesson: {
      points: [
        "Peak Hour is the hour with the most orders in the selected range. Staff it first.",
        "Queue Depth is how many orders are waiting right now. Utilisation is how much of the kitchen's capacity they take.",
        "Above roughly 85% utilisation, completion time climbs fast and the ETA shown at the POS stretches.",
        "Bottleneck Right Now names the station holding everything up — that is where the extra hands go.",
      ],
      question: "Utilisation reads 95% and queue depth is rising. What is the right first move?",
      options: [
        "Add more dishes to the menu",
        "Add hands at the bottleneck station or hold new orders",
        "Increase prices",
        "Nothing, 95% means the kitchen is efficient",
      ],
      answer: 1,
      explanation: "Past 85% the queue grows faster than it clears. Relieve the named bottleneck or pause intake.",
    },
  }),
  visit({
    id: "visit-cash",
    chapter: 4,
    title: "Explore Cash sessions",
    summary: "Each cash drawer shift: opening float, expected cash, counted cash, and the shortfall or surplus.",
    href: "/dashboard/cash",
    steps: [
      "Each session shows what the drawer should hold against what was counted.",
      "Total Shortfall and Total Surplus across the range are in the KPI row.",
    ],
  }),
  learn({
    id: "learn-cash-shortfall",
    chapter: 4,
    title: "Shortfall and surplus",
    summary: "How the drawer is reconciled and what a pattern of small differences means.",
    href: "/dashboard/cash",
    steps: ["Look at Net Difference in the KPI row and at one session's expected vs counted cash."],
    lesson: {
      points: [
        "Expected cash is opening float plus cash sales minus cash paid out. Counted cash is what was in the drawer.",
        "A shortfall means less was counted than expected; a surplus means more. Both are errors.",
        "One-off differences happen. The same cashier short every shift is a pattern worth a conversation.",
        "Net Difference sums the range: a large negative means cash is leaking.",
      ],
      question: "Opening float ₹2,000, cash sales ₹8,500, paid out ₹500, counted ₹9,800. What is the result?",
      options: ["Surplus ₹200", "Shortfall ₹200", "Balanced", "Shortfall ₹700"],
      answer: 1,
      explanation: "Expected is 2,000 + 8,500 − 500 = ₹10,000. Counted ₹9,800 is ₹200 short.",
    },
  }),
  visit({
    id: "visit-stock-audit",
    chapter: 4,
    title: "Explore Stock Audit",
    summary: "The daily closing count. Doing it each night is what makes wastage and theft visible.",
    href: "/dashboard/daily-stock-audit",
    steps: [
      "Each evening enter the closing quantity for the ingredients you count.",
      "The gap between expected and actual stock is your variance.",
    ],
  }),
  learn({
    id: "learn-stock-variance",
    chapter: 4,
    title: "Stock variance",
    summary: "Expected closing stock comes from your recipes; the count comes from the shelf. The gap is the story.",
    href: "/dashboard/daily-stock-audit",
    steps: ["Open Stock Audit and compare an expected closing figure with the counted one."],
    lesson: {
      points: [
        "Expected closing = opening + restocked − what the mapped recipes say you sold.",
        "If recipes are not mapped, expected stock cannot move, so the audit only works after Item Mapping.",
        "A negative variance is stock that left without a bill: wastage, over-portioning or theft.",
        "A positive variance usually means a recipe quantity is set too high.",
      ],
      question: "Chicken shows a consistent negative variance every day. What is the most likely cause?",
      options: [
        "The recipe quantity for chicken dishes is too low or portions are heavier than mapped",
        "Customers are ordering less chicken",
        "The vendor delivered too much",
        "GST was set wrong",
      ],
      answer: 0,
      explanation: "Stock leaving faster than the recipes account for means the recipe under-states what a plate really uses, or plates are over-portioned.",
    },
  }),
  visit({
    id: "visit-attendance",
    chapter: 4,
    title: "Explore the Attendance Register",
    summary: "Who clocked in, hours worked, overtime and the monthly salary total per person.",
    href: "/dashboard/attendance?tab=register",
    steps: [
      "Pick a date to see who was in and their hours.",
      "Edit hours or overtime inline when the POS clock-in was missed.",
    ],
  }),
  visit({
    id: "visit-leave",
    chapter: 4,
    title: "Explore Leave Management",
    summary: "Leave requests with approve and reject, so payroll knows which days were unpaid.",
    href: "/dashboard/attendance?tab=leave",
    steps: ["Filter by status and approve or reject. Approved leave flows into the payroll run."],
  }),
  learn({
    id: "learn-payroll",
    chapter: 4,
    title: "Run payroll",
    summary: "What a payroll run reads: salary, attendance, overtime, approved leave and deductions.",
    href: "/dashboard/attendance?tab=payroll",
    steps: ["Open Payroll Processing, pick a month and look at how a line is built up."],
    lesson: {
      points: [
        "A line starts from the monthly salary set on Shops, pro-rated by days present in the Attendance Register.",
        "Overtime is paid from the hourly rate: salary divided by 30 days and the shift's standard hours.",
        "Unpaid approved leave reduces the line. Record Deduction takes off advances or fines.",
        "Run Payroll locks the month; the Excel and PDF exports are what you hand to the bank or accountant.",
      ],
      question: "Where does the salary figure a payroll line starts from come from?",
      options: ["Insights Setup", "The staff record on Shops", "The Dues page", "Typed in when running payroll"],
      answer: 1,
      explanation: "Each staff member's monthly salary and shift live on their record on Shops; payroll reads them from there.",
    },
  }),

  // ══ Chapter 5 · Menu intelligence ══════════════════════════════════════════
  doIt({
    id: "add-ons",
    chapter: 5,
    title: "Create an add-on group",
    summary: "Extra cheese, extra paneer, choice of bread — options the POS offers on a dish, each with its own price.",
    href: "/dashboard/menu-management?tab=addons",
    steps: [
      "Open Operations and switch to Add-Ons.",
      "Create a group (Toppings, Bread choice) and add options with prices.",
      "Attach the group to the dishes it applies to. The POS shows it when that dish is ordered.",
    ],
    check: (s) => count(s.addOnGroupCount),
    progress: tally("addOnGroupCount", "groups"),
  }),
  visit({
    id: "visit-restock",
    chapter: 5,
    title: "Explore Restock",
    summary: "Purchase entries per week: what came in, from whom, at what price. Stock levels and price history are built from these.",
    href: "/dashboard/menu-management?tab=restock",
    steps: [
      "Pick the week and enter quantities received per ingredient.",
      "Each entry raises stock and, if the price changed, updates the vendor's price history.",
    ],
  }),
  learn({
    id: "learn-inventory-analytics",
    chapter: 5,
    title: "Ageing and wastage",
    summary: "The Analytics tab under Operations: what moves fastest, what costs most, and what is sitting too long.",
    href: "/dashboard/menu-management?tab=analytics",
    steps: ["Open the Analytics tab and find Fastest Moving, Highest Cost and Highest Usage."],
    lesson: {
      points: [
        "Fastest Moving is the ingredient that turns over quickest — never let this one run out.",
        "Highest Cost is where a small price rise hurts most; watch its vendor price history.",
        "Ageing shows stock that has sat since it was restocked. Old perishable stock is tomorrow's wastage.",
        "Wastage is recorded stock that left without a sale. Total Consumption is everything that left, sold or not.",
      ],
      question: "An ingredient is high cost and slow moving. What should you do first?",
      options: [
        "Order more so you never run out",
        "Order smaller, more frequent quantities to cut ageing and tied-up cash",
        "Remove it from every dish",
        "Raise the price of every dish",
      ],
      answer: 1,
      explanation: "Expensive and slow means cash sitting on a shelf and turning into wastage. Buy less, more often.",
    },
  }),
  learn({
    id: "learn-menu-engineering",
    chapter: 5,
    title: "Stars, Plowhorses, Puzzles, Dogs",
    summary: "The menu engineering matrix sorts every dish by popularity and margin into four boxes, each with its own action.",
    href: "/dashboard/menu-management?tab=engineering",
    steps: ["Open Menu Engineering and find which dishes sit in each of the four boxes."],
    lesson: {
      points: [
        "Stars: popular and high margin. Protect them — keep quality up and never discount them.",
        "Plowhorses: popular but low margin. Nudge the price up, or trim the recipe cost.",
        "Puzzles: high margin but few orders. Promote them — better spot on the menu, staff recommendations.",
        "Dogs: unpopular and low margin. Rework or remove them.",
      ],
      question: "A dish sells a lot but its margin is thin. Which box, and what do you do?",
      options: [
        "Star — promote it",
        "Plowhorse — raise the price a little or cut its recipe cost",
        "Puzzle — remove it",
        "Dog — discount it",
      ],
      answer: 1,
      explanation: "Popular plus low margin is a Plowhorse. It carries volume, so a small price rise or a cheaper recipe adds a lot of profit.",
    },
  }),
  doIt({
    id: "sop-checklist",
    chapter: 5,
    title: "Write an SOP checklist",
    summary: "Opening, closing, prep, portioning and hygiene checklists the kitchen ticks through on the POS.",
    href: "/dashboard/menu-management?tab=operations",
    steps: [
      "Open the Operations tab under Operations.",
      "Create a checklist — Opening, Closing or Hygiene — and add its steps in order.",
      "The kitchen sees it on the POS and ticks each step off.",
    ],
    check: (s) => count(s.sopCount),
    progress: tally("sopCount", "checklists"),
  }),
  doIt({
    id: "discount-code",
    chapter: 5,
    title: "Create a discount code",
    summary: "A code the cashier applies at checkout — percentage or flat, with limits. Discount Analysis in Reports then tells you if it paid off.",
    href: "/dashboard/settings?tab=Discounts",
    steps: [
      "Open Account Settings and switch to Discounts.",
      "Press Add Code; choose percentage or flat, the value, and any minimum bill or expiry.",
      "Large manual discounts at the POS still need a manager's password — codes do not.",
    ],
    check: (s) => count(s.discountCodeCount),
    progress: tally("discountCodeCount", "codes"),
  }),

  // ══ Chapter 6 · Money in, money out ════════════════════════════════════════
  visit({
    id: "visit-insights-overview",
    chapter: 6,
    title: "Explore Insights",
    summary: "The profit picture: EBITDA, gross margin, break-even, labour cost, inventory turnover and the cash conversion cycle.",
    href: "/dashboard/insights?tab=Overview",
    steps: [
      "The top row is the month so far. Each card names its target from Insights Setup.",
      "Break-Even At and Gap tell you how much more you must sell this month to cover fixed costs.",
    ],
  }),
  learn({
    id: "learn-ebitda",
    chapter: 6,
    title: "EBITDA",
    summary: "The one profit number every screen keeps returning to, and why it is not the same as cash in the bank.",
    href: "/dashboard/insights?tab=Overview",
    steps: ["Find the EBITDA card on Insights Overview and its target."],
    lesson: {
      points: [
        "EBITDA is revenue minus food cost, labour and operating expenses — before interest, tax, depreciation and amortisation.",
        "It measures how well the restaurant itself runs, ignoring how it was financed or what the equipment is worth on paper.",
        "Loan EMIs and interest come out after EBITDA. A healthy EBITDA can still leave no cash if EMIs are heavy.",
        "The Tax & Finance section of Insights Setup is what turns EBITDA into Net Profit on the P&L.",
      ],
      question: "Which of these is NOT subtracted when working out EBITDA?",
      options: ["Food cost", "Staff salaries", "Loan interest", "Electricity"],
      answer: 2,
      explanation: "Interest is the I in EBITDA — it is added back. Food, labour and utilities are operating costs and come out.",
    },
  }),
  learn({
    id: "learn-break-even",
    chapter: 6,
    title: "Break-even and contribution margin",
    summary: "How many orders it takes each month before you make a rupee of profit.",
    href: "/dashboard/insights?tab=Overview",
    steps: ["Find Contribution Margin, Break-Even Orders and Gap on Insights Overview."],
    lesson: {
      points: [
        "Contribution margin is what one order leaves after its variable costs — mainly ingredients, packaging and aggregator commission.",
        "Fixed costs — rent, salaries, EMIs, insurance — are the same whether you serve one plate or a thousand.",
        "Break-even orders = fixed costs ÷ contribution per order. Every order past that number is profit.",
        "Gap is how far this month still is from break-even. Once it reads zero the rest of the month is yours.",
      ],
      question: "Fixed costs are ₹3,00,000 a month and each order contributes ₹150. How many orders to break even?",
      options: ["1,500", "2,000", "3,000", "20,000"],
      answer: 1,
      explanation: "₹3,00,000 ÷ ₹150 = 2,000 orders. Everything after order 2,000 is profit.",
    },
  }),
  learn({
    id: "learn-prime-cost",
    chapter: 6,
    title: "Food cost and prime cost",
    summary: "The two percentages restaurant operators watch above all others, and where the healthy ranges sit.",
    href: "/dashboard/insights?tab=Overview",
    steps: ["Find Food Cost and Labour Cost on Insights Overview and compare them with their targets."],
    lesson: {
      points: [
        "Food cost % is ingredient cost ÷ net revenue. Most full-service restaurants aim for 28–35%.",
        "Labour cost % is total wages ÷ net revenue. 25–35% is typical.",
        "Prime cost is the two together. Above 65% there is very little left for rent and profit.",
        "Recipe mapping is what makes food cost real; Attendance and salaries make labour cost real.",
      ],
      question: "Food cost is 34% and labour is 36%. What is prime cost, and is it healthy?",
      options: [
        "70% — too high, act on both",
        "70% — healthy",
        "34% — healthy",
        "2% — healthy",
      ],
      answer: 0,
      explanation: "Prime cost is 34 + 36 = 70%, above the 65% ceiling. Trim recipe cost, tighten rostering, or both.",
    },
  }),
  visit({
    id: "visit-financial-assumptions",
    chapter: 6,
    title: "Explore Financial Assumptions",
    summary: "Restaurant-wide defaults and per-branch overrides for growth, inflation and targets — the dials behind every forecast.",
    href: "/dashboard/insights?tab=Financial%20Assumptions",
    steps: [
      "Defaults apply to every branch; an override changes one branch only.",
      "Saving either refreshes forecasts, scenarios and budgets that read them.",
    ],
  }),
  visit({
    id: "visit-financial-statements",
    chapter: 6,
    title: "Explore Financial Statements",
    summary: "Income statement, expense statement, food cost, labour and utility reports, by branch or whole restaurant, for any period.",
    href: "/dashboard/financial-statements",
    steps: ["Pick a statement type and period. Profit & Loss is the one your accountant wants."],
  }),
  learn({
    id: "learn-pnl",
    chapter: 6,
    title: "Reading the P&L",
    summary: "From Gross Revenue to Net Profit, line by line, and which lines you control.",
    href: "/dashboard/reports?tab=P%26L%20Statement",
    steps: ["Open Reports on the P&L Statement tab and follow the lines from the top down."],
    lesson: {
      points: [
        "Gross Revenue (Billed) is everything on bills. Discounts Given come off to reach Net Revenue.",
        "GST Collected is shown but is not your income — it is passed on. Service Charges Collected are yours.",
        "Food Cost, Labour Cost and Fixed Expenses come off Net Revenue. Finance Cost (EMI, interest) comes last.",
        "Net Profit is what is left. Fixed and finance costs come from Insights Setup, so keep them current.",
      ],
      question: "Which line on the P&L is money that was never yours to keep?",
      options: ["Service Charges Collected", "GST Collected", "Net Revenue", "Gross Revenue"],
      answer: 1,
      explanation: "GST is collected on behalf of the government and paid out in your filing; it is shown for transparency, not counted as income.",
    },
  }),
  visit({
    id: "visit-dues-calendar",
    chapter: 6,
    title: "Explore the Payment Day Tracker",
    summary: "Monthly dues, vendor invoices and EMI instalments merged into one calendar of what is due when.",
    href: "/dashboard/dues?tab=Payment%20Day%20Tracker",
    roles: MANAGEMENT,
    steps: ["Scan the next two weeks. Anything red is overdue; the same list drives Cash Flow's outflow."],
  }),
  visit({
    id: "visit-dues-comparison",
    chapter: 6,
    title: "Explore Month Comparison",
    summary: "This month's dues against last month's, per category, with the percentage change.",
    href: "/dashboard/dues?tab=Month%20Comparison",
    roles: MANAGEMENT,
    steps: ["Look for the category that grew most. Utilities creeping up month on month is the classic one."],
  }),
  visit({
    id: "visit-dues-ebitda",
    chapter: 6,
    title: "Explore the Dues EBITDA view",
    summary: "The finance engine's EBITDA summary, sitting next to the dues that feed it.",
    href: "/dashboard/dues?tab=EBITDA",
    roles: MANAGEMENT,
    steps: ["Compare the fixed cost total here with what Insights Setup holds — they should agree."],
  }),
  visit({
    id: "visit-cash-flow",
    chapter: 6,
    title: "Explore Cash Flow",
    summary: "Projected inflow against vendor dues, payroll, GST and EMIs over the next week, month or quarter.",
    href: "/dashboard/cash-flow",
    roles: MANAGEMENT,
    steps: [
      "Switch the horizon between Week, Month and Quarter.",
      "The two tables at the bottom list exactly which payments make up the outflow.",
    ],
  }),
  learn({
    id: "learn-cash-flow",
    chapter: 6,
    title: "Projected shortfall",
    summary: "Why a profitable month can still bounce a payment, and what the red banner is telling you.",
    href: "/dashboard/cash-flow",
    roles: MANAGEMENT,
    steps: ["Find Projected Inflow, Total Projected Outflow and Net Cash Flow for the month horizon."],
    lesson: {
      points: [
        "Inflow is projected from your recent daily sales. Outflow is every due payment in the horizon: vendors, payroll, GST, EMIs.",
        "Net Cash Flow is inflow minus outflow. Negative means the money is not there on the day it is owed.",
        "Profit and cash differ in timing: a vendor paid at 30 days and salaries on the 1st can both land in one week.",
        "When the banner shows a shortfall, the fix is timing — move a payment, chase receivables — not necessarily more sales.",
      ],
      question: "Net Cash Flow for the month is negative but the P&L shows a profit. What is going on?",
      options: [
        "The P&L is wrong",
        "Payments are falling due before the cash from sales arrives — a timing gap",
        "GST was not collected",
        "The forecast is broken",
      ],
      answer: 1,
      explanation: "Profit is earned over the month; cash leaves on specific days. Bunched payments create a shortfall even in a profitable month.",
    },
  }),
  visit({
    id: "visit-bank-transactions",
    chapter: 6,
    title: "Explore bank Transactions",
    summary: "Manual credit and debit entries against your accounts, with a best-effort reconcile against bills and vendor payments.",
    href: "/dashboard/banking?tab=Transactions",
    roles: MANAGEMENT,
    steps: ["Add a transaction, then press Reconcile to match it against what DineInk already knows about."],
  }),
  visit({
    id: "visit-payment-analytics",
    chapter: 6,
    title: "Explore Payment Analytics",
    summary: "Cash, card and UPI split of what customers paid — the same data the Dashboard's payment chart uses.",
    href: "/dashboard/banking?tab=Payment%20Analytics",
    roles: MANAGEMENT,
    steps: ["A rising UPI share means less cash to count at close and fewer drawer shortfalls."],
  }),
  learn({
    id: "learn-vendor-ledger",
    chapter: 6,
    title: "The vendor ledger",
    summary: "Outstanding, invoices, payments and price history — what the Vendors page knows about each supplier.",
    href: "/dashboard/vendors",
    steps: ["Open a vendor's detail and look at Invoices, Payments and the Price History action."],
    lesson: {
      points: [
        "Outstanding is invoices recorded minus payments recorded. It is only right if both are entered.",
        "Price History compares an ingredient's current price with the last one and shows the change.",
        "Procurement Intelligence compares your vendor's price with online suppliers for the same item.",
        "Reorder sends the vendor a WhatsApp or email straight from the row, listing the ingredients you pick.",
      ],
      question: "A vendor's Outstanding looks too high. What is the most likely data cause?",
      options: [
        "Payments were made but not recorded against the vendor",
        "The vendor type is wrong",
        "GST is set too high",
        "The reorder level is too low",
      ],
      answer: 0,
      explanation: "Outstanding is invoices minus recorded payments. A payment made but not entered leaves the balance inflated.",
    },
  }),
  visit({
    id: "visit-tax-report",
    chapter: 6,
    title: "Explore the Tax Report",
    summary: "GST collected, split into CGST and SGST, for the selected range — the figures your GSTR-3B filing needs.",
    href: "/dashboard/reports?tab=Tax%20Report",
    steps: ["Set the date range to the filing month and download. Compliance tracks the filing due date."],
  }),

  // ══ Chapter 7 · Plan ahead ═════════════════════════════════════════════════
  learn({
    id: "learn-budget-variance",
    chapter: 7,
    title: "Budget variance",
    summary: "Budget vs Actual compares the plan with the month so far. Variance is the gap, and its sign matters by line.",
    href: "/dashboard/budget?tab=Overview",
    steps: ["Open Budget vs Actual on Overview and find a line where actual differs from budget."],
    lesson: {
      points: [
        "Variance = actual − budget. For revenue, positive is good. For a cost line, positive means you overspent.",
        "Favourable and unfavourable are the words the report uses so the sign does not confuse anyone.",
        "A big unfavourable variance early in the month is the signal to act while there is month left.",
        "Branch Comparison shows which branch is drifting from its plan the most.",
      ],
      question: "Food cost budget ₹2,00,000, actual ₹2,30,000. Which is it?",
      options: [
        "Favourable — you spent more on quality",
        "Unfavourable — ₹30,000 over budget",
        "Favourable — ₹30,000 under",
        "Neutral",
      ],
      answer: 1,
      explanation: "On a cost line, actual above budget is unfavourable: ₹30,000 more left the business than planned.",
    },
  }),
  doIt({
    id: "scenario",
    chapter: 7,
    title: "Run a what-if scenario",
    summary: "Change prices, orders, food cost or rent and see EBITDA, break-even and cash flow move before you commit to anything.",
    href: "/dashboard/scenario-analysis?tab=Scenarios",
    steps: [
      "Open Scenario Analysis and switch to Scenarios.",
      "Create a scenario — for example, prices up 5% and orders down 3%.",
      "Compare it against today on the Comparison tab.",
    ],
    check: (s) => count(s.scenarioCount),
    progress: tally("scenarioCount", "scenarios"),
  }),
  learn({
    id: "learn-margin-of-safety",
    chapter: 7,
    title: "Margin of safety",
    summary: "How far sales can fall before you stop making a profit — the number scenarios and forecasts both show.",
    href: "/dashboard/scenario-analysis?tab=Overview",
    steps: ["Find Margin of Safety and Break-even Sales on the Scenario Overview."],
    lesson: {
      points: [
        "Break-even sales is the revenue at which profit is exactly zero.",
        "Margin of safety = (current sales − break-even sales) ÷ current sales. It is a cushion, in percent.",
        "10% means a 10% dip in sales wipes out profit entirely. Below that, a bad fortnight is a loss.",
        "Scenarios that raise fixed costs — a new EMI, a rent rise — shrink the cushion even if sales do not change.",
      ],
      question: "Sales ₹10,00,000, break-even sales ₹8,50,000. What is the margin of safety?",
      options: ["85%", "15%", "1.5%", "₹1,50,000 is not a percentage"],
      answer: 1,
      explanation: "(10,00,000 − 8,50,000) ÷ 10,00,000 = 15%. Sales can fall 15% before profit reaches zero.",
    },
  }),
  visit({
    id: "visit-forecasting",
    chapter: 7,
    title: "Explore Forecasting",
    summary: "Projected revenue, costs and profitability for the next week, month, quarter or year, with the historical trend behind them.",
    href: "/dashboard/forecasting?tab=Overview",
    steps: [
      "Forecasts need a few weeks of bills to become useful — check back once you have them.",
      "Switch the horizon and watch Average Daily Sales and EBITDA move.",
    ],
  }),
  visit({
    id: "visit-forecast-peak",
    chapter: 7,
    title: "Explore the Peak Hour forecast",
    summary: "The projected busiest hour and the staff it will need, from your hourly history.",
    href: "/dashboard/forecasting?tab=Peak%20Hour",
    steps: ["Use it to set tomorrow's roster. Labor & Capacity turns the same data into a full plan."],
  }),
  visit({
    id: "visit-forecast-demand",
    chapter: 7,
    title: "Explore the Demand forecast",
    summary: "Projected orders per dish and the ingredients they will consume.",
    href: "/dashboard/forecasting?tab=Demand",
    steps: ["The top dishes here are what prep should start with each morning."],
  }),
  visit({
    id: "visit-forecast-inventory",
    chapter: 7,
    title: "Explore the Inventory forecast",
    summary: "Days until each ingredient runs out and which ones need a reorder now.",
    href: "/dashboard/forecasting?tab=Inventory",
    steps: ["Anything flagged reorder-recommended can go straight to Vendors → Reorder."],
  }),
  learn({
    id: "learn-forecast-accuracy",
    chapter: 7,
    title: "Forecast accuracy",
    summary: "How much to trust the forecasts, and why accuracy improves on its own.",
    href: "/dashboard/forecasting?tab=Accuracy",
    steps: ["Open the Accuracy tab and compare a past forecast with what actually happened."],
    lesson: {
      points: [
        "Each forecast is saved as a snapshot. Once the period passes, it is compared with the real bills.",
        "Accuracy is how close the snapshot was, in percent. 90% means the forecast was off by about a tenth.",
        "Accuracy climbs as history grows — a new branch's forecasts are guesses; six months in they are useful.",
        "A sudden drop in accuracy means something changed that the history does not know: a new menu, a road closure, a festival.",
      ],
      question: "Accuracy has been 92% for months and drops to 70% this week. What does that most likely mean?",
      options: [
        "The forecasting engine is broken",
        "Something real changed that history could not predict — look for the cause",
        "Nothing, 70% is normal",
        "Bills were not recorded",
      ],
      answer: 1,
      explanation: "A stable model suddenly missing means reality moved: a new dish, an event, a closed road. The forecast is telling you to look.",
    },
  }),
  doIt({
    id: "investment",
    chapter: 7,
    title: "Appraise an investment",
    summary: "A new oven, a renovation, a second branch — enter cost and expected gains and get ROI, NPV, IRR and payback.",
    href: "/dashboard/investment-analysis?tab=Projects",
    steps: [
      "Open Investment Analysis and switch to Projects.",
      "Add a project: type, initial investment, monthly revenue increase or cost savings, lifespan.",
      "The Overview ranks every project by return.",
    ],
    check: (s) => count(s.investmentCount),
    progress: tally("investmentCount", "projects"),
  }),
  learn({
    id: "learn-roi-payback",
    chapter: 7,
    title: "ROI, NPV, IRR and payback",
    summary: "Four ways of asking whether an investment is worth it, and which to trust when they disagree.",
    href: "/dashboard/investment-analysis?tab=Overview",
    steps: ["Find the four metrics on a project card in Investment Analysis."],
    lesson: {
      points: [
        "Payback is how many months until the gains have repaid the cost. Simple, and ignores everything after.",
        "ROI is total gain ÷ cost, as a percentage over the project's life.",
        "NPV discounts future gains to today's rupees using the Discount Rate. Positive NPV means it beats leaving the money alone.",
        "IRR is the discount rate at which NPV is zero. Above your cost of borrowing, the project pays for its own loan.",
      ],
      question: "Two projects cost the same. A pays back in 8 months with NPV ₹1 lakh; B pays back in 14 months with NPV ₹6 lakh. Which creates more value?",
      options: ["A — faster payback always wins", "B — higher NPV, despite slower payback", "They are equal", "Neither, both have IRR"],
      answer: 1,
      explanation: "Payback ignores what happens after the money is recovered. NPV counts every year of gain in today's rupees; B creates six times the value.",
    },
  }),
  visit({
    id: "visit-staffing-plan",
    chapter: 7,
    title: "Explore the Staffing Plan",
    summary: "Staff required per hour from forecast demand, against the people you have, with the peak-window labour cost.",
    href: "/dashboard/labor-capacity?tab=Staffing%20Plan",
    roles: MANAGEMENT,
    steps: ["Set the planning window and demand basis. Short By tells you how many hands the peak is missing."],
  }),
  visit({
    id: "visit-capacity",
    chapter: 7,
    title: "Explore Capacity by Hour",
    summary: "Kitchen capacity against expected orders for every hour of the day — where the ceiling is.",
    href: "/dashboard/labor-capacity?tab=Capacity%20by%20Hour",
    roles: MANAGEMENT,
    steps: ["Stations, Labor Standards and the Skill Matrix on the neighbouring tabs feed this sweep."],
  }),

  // ══ Chapter 8 · Command centre ═════════════════════════════════════════════
  visit({
    id: "visit-executive",
    chapter: 8,
    title: "Explore the Executive Dashboard",
    summary: "One screen for the owner who has five minutes: health score, alerts and the KPIs that moved.",
    href: "/dashboard/executive?tab=Overview",
    steps: ["Start here each morning. Anything in the alerts list links to the screen that explains it."],
  }),
  learn({
    id: "learn-health-score",
    chapter: 8,
    title: "The health score",
    summary: "A single 0–100 figure built from profitability, cost control, liquidity and growth — and how to read a change in it.",
    href: "/dashboard/executive?tab=Overview",
    steps: ["Find the health score and the scorecards it is built from."],
    lesson: {
      points: [
        "The score weights several KPI families: profitability (EBITDA, margins), cost control (food, labour), liquidity (cash flow) and growth.",
        "Each Scorecard shows one family against its target, so a falling score can be traced to the family that slipped.",
        "It is a summary, not a diagnosis. The alerts underneath say what actually moved.",
        "Compare Multi-Branch scores to see which branch needs a visit this week.",
      ],
      question: "The health score dropped six points this week. What is the right next click?",
      options: [
        "Change the KPI targets so the score goes back up",
        "Open Scorecards to see which KPI family slipped, then the screen behind it",
        "Ignore it, scores fluctuate",
        "Run payroll",
      ],
      answer: 1,
      explanation: "The score only summarises. Scorecards show which family moved; the alerts and the underlying screen say why.",
    },
  }),
  visit({
    id: "visit-scorecards",
    chapter: 8,
    title: "Explore Scorecards",
    summary: "Each KPI family against its target: where you are winning and where you are slipping.",
    href: "/dashboard/executive?tab=Scorecards",
    steps: ["Targets come from Insights Setup and the executive preferences. Adjust them if they are unrealistic."],
  }),
  visit({
    id: "visit-multi-branch",
    chapter: 8,
    title: "Explore Multi-Branch",
    summary: "Every branch side by side on the same KPIs, ranked.",
    href: "/dashboard/executive?tab=Multi-Branch",
    steps: ["Even with one branch, this is where a second one will be measured against the first."],
  }),
  visit({
    id: "visit-compare",
    chapter: 8,
    title: "Explore Compare",
    summary: "Branch vs branch or city vs city: revenue, orders, EBITDA, labour cost %, repeat rate and more.",
    href: "/dashboard/comparison?tab=branch",
    steps: ["Pick two or more branches. The best-in-class chips at the top name the leader on each KPI."],
  }),
  visit({
    id: "visit-ai-brief",
    chapter: 8,
    title: "Read the Executive Brief",
    summary: "The AI advisor's plain-language summary of the period: what went well, what did not, what to do.",
    href: "/dashboard/ai-advisor?tab=Executive%20Brief",
    steps: ["Read it with the date range set to last month. It cites the screens it drew from."],
  }),
  learn({
    id: "learn-ai-insights",
    chapter: 8,
    title: "Risks, opportunities, anomalies",
    summary: "How the AI advisor's Insights tab sorts what it finds, and which category needs action today.",
    href: "/dashboard/ai-advisor?tab=Insights",
    steps: ["Open the Insights tab and filter by Risks, then Opportunities, then Anomalies."],
    lesson: {
      points: [
        "Risks are things heading the wrong way: a predicted stock-out, a staff shortfall at peak, a KPI drifting from target.",
        "Opportunities are upside you are not taking: a growing peak hour, a Puzzle dish that could be promoted.",
        "Anomalies are numbers that do not fit their own history — a spike in discounts, a dip in a branch's orders.",
        "Recommendations are the suggested action for each. Every insight names the screen to open.",
      ],
      question: "Which category is most likely to cost you money today if ignored?",
      options: ["Opportunities", "Risks", "Recommendations", "Timeline"],
      answer: 1,
      explanation: "Risks are the ones already heading the wrong way — a stock-out or an understaffed peak lands within days.",
    },
  }),
  visit({
    id: "visit-ai-ask",
    chapter: 8,
    title: "Ask the AI advisor",
    summary: "Ask questions about your numbers in plain language.",
    href: "/dashboard/ai-advisor?tab=Ask%20AI",
    points: 25,
    steps: [
      "Try one of the suggested questions — \"Why is Food Cost changing?\" is a good first one.",
      "Follow up: \"Which dishes drove that?\" It keeps the context.",
    ],
  }),
  visit({
    id: "visit-whatsapp",
    chapter: 8,
    title: "Explore the WhatsApp Center",
    summary: "Bulk sends to customers, message templates, and the log of everything sent.",
    href: "/dashboard/whatsapp?tab=Templates",
    roles: MANAGEMENT,
    steps: ["Templates cover marketing, vendor e-bills, vendor payments and GST updates. Messages are logged even in demo mode."],
  }),
  visit({
    id: "visit-procurement",
    chapter: 8,
    title: "Explore Procurement Intelligence",
    summary: "Your vendor prices against Hyperpure, Zepto and Instamart for the same ingredients.",
    href: "/dashboard/procurement-intelligence",
    steps: ["Live prices need the DineInk Chrome extension; cached comparisons show without it."],
  }),
  visit({
    id: "visit-reports",
    chapter: 8,
    title: "Explore Reports",
    summary: "Twelve report tabs — sales, discounts, menu engineering, tables, waste, stock lifecycle, hourly heatmap, day analysis — as Excel or PDF.",
    href: "/dashboard/reports?tab=Sales%20Analytics",
    steps: [
      "Pick a report tab and date range, then download.",
      "The Export button in the top bar bundles the full set for the selected range.",
    ],
  }),
];

// ── Derived state ─────────────────────────────────────────────────────────

export interface TaskStatus extends Task {
  /** `null` while the signal behind a data task is still loading. */
  done: boolean | null;
  /** Live count for counted tasks ("2 of 5 dishes"); null when not counted or loading. */
  tally: TaskProgress | null;
}

export interface ChapterProgress extends Chapter {
  tasks: TaskStatus[];
  doneCount: number;
  total: number;
  complete: boolean;
  /** A chapter is unlocked once the one before it is complete. Chapter 1 always is. */
  unlocked: boolean;
}

export interface Progress {
  tasks: TaskStatus[];
  chapters: ChapterProgress[];
  pointsEarned: number;
  pointsTotal: number;
  /** 0–100, by pts. */
  percent: number;
  /** The chapter the person is currently working on; null once all are done. */
  currentChapter: ChapterProgress | null;
  badge: string;
  /** The first unfinished task in chapter order, or null when everything is done. */
  nextTask: TaskStatus | null;
  allComplete: boolean;
  /** False while any visible data task still has a loading signal. */
  ready: boolean;
}

export const pathOf = (href: string) => href.split("?")[0];

/** The `tab` a task's href asks for, decoded, or null when it names none. */
export const tabOf = (href: string): string | null => {
  const query = href.split("?")[1];
  if (!query) return null;
  return new URLSearchParams(query).get("tab");
};

/**
 * Whether a location satisfies a visit task: same path, and — when the task
 * names a tab — that tab open. Tabbed pages mirror their active tab into
 * `?tab=` (see hooks/useTabParam), which is what makes this checkable.
 */
export const locationMatchesTask = (task: Task, pathname: string, tab: string | null) => {
  if (pathOf(task.href) !== pathname) return false;
  const wanted = tabOf(task.href);
  return wanted === null || wanted === tab;
};

/** The tasks a person with this role can see. */
export const tasksForRole = (role: Role | null | undefined, tasks: Task[] = TASKS) =>
  tasks.filter((q) => !q.roles || (role != null && q.roles.includes(role)));

export const taskById = (id: string | null | undefined) =>
  id ? (TASKS.find((q) => q.id === id) ?? null) : null;

export interface ProgressRecord {
  /** Visit-task ids whose page has been opened. */
  visited: readonly string[];
  /** Lesson-task ids answered correctly. */
  learned: readonly string[];
}

export function computeProgress(
  signals: TaskSignals,
  record: ProgressRecord,
  role: Role | null | undefined,
  tasks: Task[] = TASKS,
  chapters: Chapter[] = CHAPTERS,
): Progress {
  const visibleTasks = tasksForRole(role, tasks);
  const visitedSet = new Set(record.visited);
  const learnedSet = new Set(record.learned);

  const statuses: TaskStatus[] = visibleTasks.map((q) => ({
    ...q,
    done:
      q.kind === "visit"
        ? visitedSet.has(q.id)
        : q.kind === "lesson"
          ? learnedSet.has(q.id)
          : (q.check?.(signals) ?? null),
    tally: q.progress?.(signals) ?? null,
  }));

  let previousComplete = true;
  const chapterProgress: ChapterProgress[] = chapters.map((chapter) => {
    const inChapter = statuses.filter((q) => q.chapter === chapter.id);
    const doneCount = inChapter.filter((q) => q.done === true).length;
    const complete = inChapter.length > 0 && doneCount === inChapter.length;
    const unlocked = previousComplete;
    previousComplete = complete;
    return { ...chapter, tasks: inChapter, doneCount, total: inChapter.length, complete, unlocked };
  });

  const pointsTotal = statuses.reduce((sum, q) => sum + q.points, 0);
  const pointsEarned = statuses.filter((q) => q.done === true).reduce((sum, q) => sum + q.points, 0);
  const percent = pointsTotal === 0 ? 0 : Math.round((pointsEarned / pointsTotal) * 100);

  const currentChapter = chapterProgress.find((l) => !l.complete) ?? null;
  const allComplete = statuses.length > 0 && statuses.every((q) => q.done === true);
  const completedChapters = chapterProgress.filter((l) => l.complete).length;
  const badge = allComplete
    ? FINAL_BADGE
    : completedChapters === 0
      ? STARTING_BADGE
      : chapterProgress[completedChapters - 1].badge;

  // First unfinished task in chapter order, and only once every signal has
  // loaded: otherwise "Next up" would name a tour stop while the Chapter 1
  // checks were still in flight.
  const ready = statuses.every((q) => q.done !== null);
  const nextTask = ready ? (statuses.find((q) => q.done === false) ?? null) : null;

  return {
    tasks: statuses,
    chapters: chapterProgress,
    pointsEarned,
    pointsTotal,
    percent,
    currentChapter,
    badge,
    nextTask,
    allComplete,
    ready,
  };
}

// ── Signal helpers, shared with the hook and its tests ────────────────────

/** The Insights Setup fields a person is most likely to fill first. */
export const INSIGHTS_KEY_FIELDS = [
  "monthlyRent",
  "loanEmi",
  "internet",
  "insurance",
  "licenses",
  "electricity",
  "gas",
  "packaging",
  "aggregatorCommission",
  "monthlyRevenueGoal",
  "monthlyProfitGoal",
  "targetEbitda",
  "targetFoodCost",
] as const;

/** Counts how many of the key fields hold a real, non-zero value. */
export const countInsightsFields = (data: Record<string, unknown> | null | undefined) => {
  if (!data) return 0;
  return INSIGHTS_KEY_FIELDS.filter((key) => {
    const v = data[key];
    return v !== null && v !== undefined && v !== "" && Number(v) !== 0;
  }).length;
};

/** Whether the branch's billing block has been touched at all. */
export const isBillingConfigured = (billing: Record<string, any> | null | undefined) => {
  if (!billing) return false;
  const gst = billing.gstPercentage;
  const hasGst = gst !== null && gst !== undefined && gst !== "" && Number(gst) > 0;
  const hasTypes = Array.isArray(billing.billingTypes) && billing.billingTypes.length > 0;
  const hasMethods = Array.isArray(billing.paymentMethods) && billing.paymentMethods.length > 0;
  return hasGst || hasTypes || hasMethods;
};
