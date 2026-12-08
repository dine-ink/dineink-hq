import { ChevronDownIcon, CheckIcon } from "@heroicons/react/24/outline";
import { SegmentButton, Segmented, Skeleton } from "@/components/common/dashboardUi";
import { ASSUMPTION_FIELD_GROUPS } from "@/pages/insights/assumptionFields";
import type { UseFinanceAssumptions } from "@/pages/insights/useFinanceAssumptions";
import { nonNegative } from "@/utils/numberInput";

/**
 * Financial Assumptions — the single source of truth for every target, rate and
 * commission percentage the rest of the app reads.
 *
 * Extracted from Insights.tsx as part of breaking up a 4,370-line component.
 * Everything it needs lives in useFinanceAssumptions, so it takes one prop.
 *
 * The field table moved to assumptionFields.ts rather than staying on the page:
 * the tab and the hook both need it, and neither can import from the page that
 * imports them.
 */

interface FinancialAssumptionsTabProps {
  assumptions: UseFinanceAssumptions;
  selectedBranch: any;
}

export default function FinancialAssumptionsTab({ assumptions, selectedBranch }: FinancialAssumptionsTabProps) {
  // Aliased back to the names the markup already used, so this is a move
  // rather than a rewrite.
  const {
    openAssumptionGroups,
    setOpenAssumptionGroups,
    assumptionsMode,
    setAssumptionsMode,
    assumptionsLoading,
    assumptionsSaving,
    assumptionsSavedAt,
    activeAssumptionValues,
    overriddenFields,
    handleAssumptionFieldChange,
    handleClearOverride,
    handleSaveAssumptions,
  } = assumptions;

  return (
            <div className="space-y-2">
              <div className="flex flex-col gap-2 border border-gray-200 bg-white px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-[13px] font-bold text-gray-900">
                    Financial Assumptions
                  </h3>
                  <p className="text-[11px] leading-relaxed text-gray-500">
                    The single source of truth for every target, rate, and
                    commission percentage used across Dashboard, Insights,
                    Branch Comparison, and reports.
                  </p>
                </div>
                <Segmented>
                  <SegmentButton
                    active={assumptionsMode === "defaults"}
                    onClick={() => setAssumptionsMode("defaults")}
                  >
                    Restaurant Defaults
                  </SegmentButton>
                  <SegmentButton
                    active={assumptionsMode === "branch"}
                    onClick={() => setAssumptionsMode("branch")}
                  >
                    {selectedBranch?.name || "This Branch"}'s Overrides
                  </SegmentButton>
                </Segmented>
              </div>

              {assumptionsMode === "branch" && (
                <p className="border border-blue-200 bg-blue-50 px-3 py-2 text-[11px] leading-relaxed text-blue-800">
                  Fields left blank here inherit the restaurant default. Only set
                  a value if this branch is genuinely different — a different
                  landlord's rent rate, say.
                </p>
              )}

              {assumptionsLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : (
                <>
                  {(() => {
                    const allOpen = ASSUMPTION_FIELD_GROUPS.every(
                      (g) => openAssumptionGroups[g.title],
                    );
                    return (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenAssumptionGroups(
                              allOpen
                                ? {}
                                : Object.fromEntries(
                                    ASSUMPTION_FIELD_GROUPS.map((g) => [
                                      g.title,
                                      true,
                                    ]),
                                  ),
                            )
                          }
                          className="text-[11px] font-semibold text-[#b10000] hover:underline"
                        >
                          {allOpen ? "Collapse all" : "Expand all"}
                        </button>
                      </div>
                    );
                  })()}

                  {ASSUMPTION_FIELD_GROUPS.map((group) => {
                    const isOpen = !!openAssumptionGroups[group.title];
                    // Header summary — lets you see which groups still need
                    // attention without opening every one of them.
                    const setCount = group.fields.filter((f) => {
                      const v = activeAssumptionValues[f.key];
                      return v !== null && v !== undefined && v !== "";
                    }).length;
                    const overrideCount = group.fields.filter((f) =>
                      overriddenFields.includes(f.key),
                    ).length;

                    return (
                    <div
                      key={group.title}
                      className="overflow-hidden border border-gray-200 bg-white"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setOpenAssumptionGroups((prev) => ({
                            ...prev,
                            [group.title]: !prev[group.title],
                          }))
                        }
                        aria-expanded={isOpen}
                        className="flex w-full items-center justify-between gap-3 bg-gray-50 px-3 py-2 text-left transition hover:bg-gray-100"
                      >
                        <span className="min-w-0">
                          <span className="block text-[11px] font-bold uppercase tracking-wide text-gray-600">
                            {group.title}
                          </span>
                          <span className="block text-[10px] tabular-nums text-gray-400">
                            {setCount} of {group.fields.length} set
                            {assumptionsMode === "branch" && overrideCount > 0
                              ? ` · ${overrideCount} override${overrideCount > 1 ? "s" : ""}`
                              : ""}
                          </span>
                        </span>
                        <ChevronDownIcon
                          className={`h-3.5 w-3.5 shrink-0 text-gray-400 transition-transform ${isOpen ? "rotate-180" : ""}`}
                        />
                      </button>

                      {isOpen && (
                      /* No border per field: a bordered box for every input
                         inside an already-bordered group was a box in a box, and
                         with ~40 fields that is a lot of lines for no meaning. */
                      <div className="grid grid-cols-1 gap-x-4 gap-y-2.5 border-t border-gray-200 p-3 sm:grid-cols-2 xl:grid-cols-3">
                        {group.fields.map((field) => {
                          const isOverridden = overriddenFields.includes(
                            field.key,
                          );
                          const value = activeAssumptionValues[field.key];
                          return (
                            <div key={field.key}>
                              <div className="mb-1 flex items-center justify-between gap-2">
                                <label className="block text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                                  {field.label}
                                </label>
                                {assumptionsMode === "branch" &&
                                  isOverridden && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleClearOverride(field.key)
                                      }
                                      className="shrink-0 text-[10px] font-semibold text-[#b10000] hover:underline"
                                    >
                                      Reset
                                    </button>
                                  )}
                              </div>
                              <div className="relative">
                                {field.unit === "₹" ? (
                                  <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-gray-400">
                                    ₹
                                  </span>
                                ) : (
                                  <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-gray-400">
                                    {field.unit}
                                  </span>
                                )}
                                <input
                                  type="number" {...nonNegative}
                                  value={value ?? ""}
                                  onChange={(e) =>
                                    handleAssumptionFieldChange(
                                      field.key,
                                      e.target.value,
                                    )
                                  }
                                  placeholder={
                                    assumptionsMode === "branch"
                                      ? "Inherit default"
                                      : "0"
                                  }
                                  aria-label={field.label}
                                  className={`w-full border py-1.5 text-[12px] tabular-nums text-gray-900 outline-none transition focus:border-[#b10000] ${
                                    isOverridden
                                      ? "border-[#b10000]/40 bg-[#b10000]/5"
                                      : "border-gray-200 bg-white"
                                  } ${field.unit === "₹" ? "pl-6 pr-2" : "pl-2 pr-10"}`}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      )}
                    </div>
                    );
                  })}

                  <div className="flex items-center justify-end gap-2">
                    {assumptionsSavedAt && (
                      <span className="text-[11px] font-semibold text-emerald-700">
                        Saved
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleSaveAssumptions}
                      disabled={assumptionsSaving}
                      className="flex items-center gap-1.5 bg-[#b10000] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000] disabled:opacity-50"
                    >
                      <CheckIcon className="h-3.5 w-3.5" />
                      {assumptionsSaving
                        ? "Saving…"
                        : assumptionsMode === "defaults"
                          ? "Save Restaurant Defaults"
                          : "Save Branch Overrides"}
                    </button>
                  </div>
                </>
              )}
            </div>
  );
}
