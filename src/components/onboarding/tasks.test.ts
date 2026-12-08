import { describe, expect, it } from "vitest";
import {
  EMPTY_SIGNALS,
  FINAL_BADGE,
  CHAPTERS,
  TASKS,
  STARTING_BADGE,
  computeProgress,
  countInsightsFields,
  isBillingConfigured,
  locationMatchesTask,
  pathOf,
  taskById,
  tasksForRole,
  tabOf,
  type TaskSignals,
} from "./tasks";

/** Every data signal set to "nothing there yet". */
const nothing: TaskSignals = {
  branchCount: 0,
  menuItemCount: 0,
  tableCount: 0,
  billingConfigured: false,
  staffCount: 0,
  ingredientCount: 0,
  mappedItemCount: 0,
  insightsFilledFields: 0,
  duesCount: 0,
  vendorCount: 0,
  equipmentCount: 0,
  complianceCount: 0,
  bankAccountCount: 0,
  upiConfigured: false,
  budgetCount: 0,
  addOnGroupCount: 0,
  sopCount: 0,
  discountCodeCount: 0,
  scenarioCount: 0,
  investmentCount: 0,
};

/** Every data signal satisfied. */
const everything: TaskSignals = {
  branchCount: 1,
  menuItemCount: 12,
  tableCount: 6,
  billingConfigured: true,
  staffCount: 3,
  ingredientCount: 20,
  mappedItemCount: 8,
  insightsFilledFields: 9,
  duesCount: 4,
  vendorCount: 2,
  equipmentCount: 3,
  complianceCount: 2,
  bankAccountCount: 1,
  upiConfigured: true,
  budgetCount: 1,
  addOnGroupCount: 1,
  sopCount: 2,
  discountCodeCount: 1,
  scenarioCount: 1,
  investmentCount: 1,
};

const idsOf = (kind: string) => TASKS.filter((q) => q.kind === kind).map((q) => q.id);
const allVisits = idsOf("visit");
const allLessons = idsOf("lesson");
const none = { visited: [], learned: [] };
const all = { visited: allVisits, learned: allLessons };

describe("the task catalogue", () => {
  it("has unique ids and every task belongs to a defined chapter", () => {
    const ids = TASKS.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    const chapterIds = new Set(CHAPTERS.map((l) => l.id));
    TASKS.forEach((q) => expect(chapterIds.has(q.chapter)).toBe(true));
    // Every chapter has something in it.
    CHAPTERS.forEach((l) => expect(TASKS.some((q) => q.chapter === l.id)).toBe(true));
  });

  it("gives each kind exactly what it needs", () => {
    TASKS.forEach((q) => {
      if (q.kind === "data") {
        expect(typeof q.check, q.id).toBe("function");
        expect(q.lesson, q.id).toBeUndefined();
      } else if (q.kind === "lesson") {
        expect(q.lesson, q.id).toBeDefined();
        expect(q.check, q.id).toBeUndefined();
        // The right answer is one of the options, and every option is distinct.
        const { options, answer } = q.lesson!;
        expect(answer, q.id).toBeGreaterThanOrEqual(0);
        expect(answer, q.id).toBeLessThan(options.length);
        expect(new Set(options).size, q.id).toBe(options.length);
        expect(q.lesson!.points.length, q.id).toBeGreaterThanOrEqual(3);
      } else {
        expect(q.check, q.id).toBeUndefined();
        expect(q.lesson, q.id).toBeUndefined();
      }
      expect(q.steps.length, q.id).toBeGreaterThan(0);
      expect(q.summary.length, q.id).toBeGreaterThan(20);
    });
  });

  it("points every task at a dashboard route and decodes the tab it asks for", () => {
    TASKS.forEach((q) => expect(pathOf(q.href).startsWith("/dashboard")).toBe(true));
    expect(pathOf("/dashboard/insights?tab=Insights%20Setup")).toBe("/dashboard/insights");
    expect(tabOf("/dashboard/insights?tab=Insights%20Setup")).toBe("Insights Setup");
    expect(tabOf("/dashboard/reports?tab=P%26L%20Statement")).toBe("P&L Statement");
    expect(tabOf("/dashboard/bills")).toBeNull();
  });

  it("matches a location to a visit task by path and, when named, tab", () => {
    const bills = taskById("visit-bills")!;
    const accuracy = taskById("learn-forecast-accuracy")!;
    const peak = taskById("visit-forecast-peak")!;
    expect(locationMatchesTask(bills, "/dashboard/bills", null)).toBe(true);
    expect(locationMatchesTask(bills, "/dashboard/bills", "anything")).toBe(true);
    expect(locationMatchesTask(bills, "/dashboard/kitchen", null)).toBe(false);
    expect(locationMatchesTask(peak, "/dashboard/forecasting", "Peak Hour")).toBe(true);
    expect(locationMatchesTask(peak, "/dashboard/forecasting", "Overview")).toBe(false);
    expect(locationMatchesTask(peak, "/dashboard/forecasting", null)).toBe(false);
    expect(locationMatchesTask(accuracy, "/dashboard/forecasting", "Accuracy")).toBe(true);
  });

  it("hides management-only tasks from other roles", () => {
    const owner = tasksForRole("OWNER");
    const cashier = tasksForRole("CASHIER");
    expect(owner.map((q) => q.id)).toContain("bank-account");
    expect(cashier.map((q) => q.id)).not.toContain("bank-account");
    expect(cashier.map((q) => q.id)).toContain("add-tables");
    expect(taskById("upi")?.title).toBe("Set up UPI at checkout");
    expect(taskById("nope")).toBeNull();
  });
});

describe("computeProgress", () => {
  it("is not ready while any visible data signal is still loading", () => {
    const progress = computeProgress(EMPTY_SIGNALS, none, "OWNER");
    expect(progress.ready).toBe(false);
    expect(progress.pointsEarned).toBe(0);
    // Loading tasks are neither done nor "next up" — and nothing is next
    // until they resolve, even though the visit tasks are already known.
    expect(progress.tasks.find((q) => q.id === "add-tables")?.done).toBeNull();
    expect(progress.tasks.find((q) => q.id === "visit-bills")?.done).toBe(false);
    expect(progress.nextTask).toBeNull();
  });

  it("starts a fresh account at Chapter 1 with the setup task next", () => {
    const progress = computeProgress(nothing, none, "OWNER");
    expect(progress.ready).toBe(true);
    expect(progress.badge).toBe(STARTING_BADGE);
    expect(progress.currentChapter?.id).toBe(1);
    expect(progress.nextTask?.id).toBe("setup-restaurant");
    expect(progress.chapters[0].unlocked).toBe(true);
    expect(progress.chapters[1].unlocked).toBe(false);
    expect(progress.percent).toBe(0);
  });

  it("completes Chapter 1 from the foundation signals and unlocks Chapter 2", () => {
    const signals: TaskSignals = {
      ...nothing,
      branchCount: 1,
      tableCount: 4,
      billingConfigured: true,
      menuItemCount: 5,
      staffCount: 2,
    };
    const progress = computeProgress(signals, none, "OWNER");
    const level1 = progress.chapters[0];
    expect(level1.complete).toBe(true);
    expect(level1.doneCount).toBe(level1.total);
    expect(progress.badge).toBe("Apprentice");
    expect(progress.currentChapter?.id).toBe(2);
    expect(progress.chapters[1].unlocked).toBe(true);
    expect(progress.chapters[2].unlocked).toBe(false);
    expect(progress.nextTask?.id).toBe("add-ingredients");
    expect(progress.pointsEarned).toBe(100 + 50 + 50 + 75 + 50);
  });

  it("needs five dishes before the menu task counts, and says how many so far", () => {
    const four = computeProgress({ ...nothing, menuItemCount: 4 }, none, "OWNER");
    const nine = computeProgress({ ...nothing, menuItemCount: 9 }, none, "OWNER");
    const menuOf = (p: typeof four) => p.tasks.find((q) => q.id === "add-menu")!;
    expect(menuOf(four).done).toBe(false);
    expect(menuOf(four).tally).toEqual({ current: 4, target: 5, noun: "dishes" });
    expect(menuOf(nine).done).toBe(true);
    // Capped at the target so the bar never overflows.
    expect(menuOf(nine).tally).toEqual({ current: 5, target: 5, noun: "dishes" });
    // Yes/no tasks and loading signals carry no tally.
    expect(four.tasks.find((q) => q.id === "billing-settings")?.tally).toBeNull();
    expect(computeProgress(EMPTY_SIGNALS, none, "OWNER").tasks[1].tally).toBeNull();
  });

  it("completes visit tasks from the visited list and lessons from the learned list", () => {
    const progress = computeProgress(
      nothing,
      { visited: ["visit-bills"], learned: ["learn-ebitda"] },
      "OWNER",
    );
    const by = (id: string) => progress.tasks.find((q) => q.id === id)?.done;
    expect(by("visit-bills")).toBe(true);
    expect(by("visit-kitchen")).toBe(false);
    expect(by("learn-ebitda")).toBe(true);
    expect(by("learn-break-even")).toBe(false);
    // Neither list can complete a data task.
    expect(by("add-tables")).toBe(false);
  });

  it("awards the final badge when everything is done", () => {
    const progress = computeProgress(everything, all, "OWNER");
    expect(progress.allComplete).toBe(true);
    expect(progress.badge).toBe(FINAL_BADGE);
    expect(progress.currentChapter).toBeNull();
    expect(progress.nextTask).toBeNull();
    expect(progress.percent).toBe(100);
    expect(progress.pointsEarned).toBe(progress.pointsTotal);
    expect(progress.chapters.every((l) => l.complete && l.unlocked)).toBe(true);
  });

  it("walks the ranks chapter by chapter", () => {
    // The data signals each chapter's Do tasks read, so a chapter can be
    // completed on its own.
    const signalsByChapter: Record<number, Partial<TaskSignals>> = {
      1: { branchCount: 1, tableCount: 4, billingConfigured: true, menuItemCount: 5, staffCount: 2 },
      2: { ingredientCount: 3, mappedItemCount: 2, vendorCount: 1, insightsFilledFields: 3, duesCount: 1 },
      3: { bankAccountCount: 1, upiConfigured: true, equipmentCount: 1, complianceCount: 1, budgetCount: 1 },
      5: { addOnGroupCount: 1, sopCount: 1, discountCodeCount: 1 },
      7: { scenarioCount: 1, investmentCount: 1 },
    };
    const chapterIds = CHAPTERS.map((l) => l.id);
    for (let n = 1; n < chapterIds.length; n++) {
      const doneChapters = new Set(chapterIds.slice(0, n));
      const inDone = (q: { chapter: number }) => doneChapters.has(q.chapter);
      const signals = chapterIds
        .filter((id) => doneChapters.has(id))
        .reduce<TaskSignals>((acc, id) => ({ ...acc, ...signalsByChapter[id] }), { ...nothing });
      const record = {
        visited: TASKS.filter((q) => q.kind === "visit" && inDone(q)).map((q) => q.id),
        learned: TASKS.filter((q) => q.kind === "lesson" && inDone(q)).map((q) => q.id),
      };
      const progress = computeProgress(signals, record, "OWNER");
      expect(progress.badge, `after chapter ${n}`).toBe(CHAPTERS[n - 1].badge);
      expect(progress.currentChapter?.id, `after chapter ${n}`).toBe(chapterIds[n]);
      expect(progress.chapters[n].unlocked).toBe(true);
    }
  });

  it("scores a non-management role only on the tasks it can see", () => {
    // Nothing management-only is done, yet the cashier's log is complete
    // because those tasks are not in it.
    const signals: TaskSignals = {
      ...everything,
      duesCount: 0,
      bankAccountCount: 0,
      upiConfigured: false,
      equipmentCount: 0,
      complianceCount: 0,
    };
    const cashier = computeProgress(signals, all, "CASHIER");
    const owner = computeProgress(signals, all, "OWNER");
    expect(cashier.allComplete).toBe(true);
    expect(owner.allComplete).toBe(false);
    expect(cashier.pointsTotal).toBeLessThan(owner.pointsTotal);
  });
});

describe("signal helpers", () => {
  it("counts only key Insights fields that hold a real value", () => {
    expect(countInsightsFields(null)).toBe(0);
    expect(countInsightsFields({})).toBe(0);
    expect(
      countInsightsFields({
        monthlyRent: 50000,
        electricity: "0",
        gas: "",
        internet: null,
        targetEbitda: 20,
        unrelatedField: 99,
      }),
    ).toBe(2);
  });

  it("treats any billing choice as configured", () => {
    expect(isBillingConfigured(null)).toBe(false);
    expect(isBillingConfigured({})).toBe(false);
    expect(isBillingConfigured({ gstPercentage: "", billingTypes: [], paymentMethods: [] })).toBe(false);
    expect(isBillingConfigured({ gstPercentage: "0" })).toBe(false);
    expect(isBillingConfigured({ gstPercentage: "5" })).toBe(true);
    expect(isBillingConfigured({ billingTypes: ["DINE_IN"] })).toBe(true);
    expect(isBillingConfigured({ paymentMethods: ["UPI"] })).toBe(true);
  });
});
