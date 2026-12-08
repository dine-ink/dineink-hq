import { useEffect, useMemo, useState } from "react";
import { useAppSelector } from "@/store";
import { errorMessage } from "@/utils/apiRequest";
import {
  useGetScenariosQuery,
  useGetWhatIfQuery,
  useUpdateScenarioMutation,
} from "@/store/api/scenariosApi";
import {
  fmtCategoryValue,
  fmtSignedPercentage,
  OVERRIDE_FIELD_GROUPS,
  OVERRIDE_FIELDS,
  SCENARIO_KPI_GROUPS,
  SCENARIO_KPIS,
  signedText,
  WIDGET_KPIS,
} from "./scenarioCategories";
import { UnitInput, VarianceDelta } from "./scenarioUi";
import ScenarioCharts from "./ScenarioCharts";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, Skeleton } from "@/components/common/dashboardUi";
import { AdjustmentsHorizontalIcon, ArrowPathIcon, CheckIcon, TableCellsIcon } from "@heroicons/react/24/outline";
import { notify } from "@/utils/notify";

export default function OverviewTab({
  scopeBranchId,
  period,
  customFrom,
  customTo,
}: {
  scopeBranchId: string;
  period: string;
  customFrom: string;
  customTo: string;
}) {
  const { user } = useAppSelector((s) => s.auth);
  const restaurantId = user?.restaurantId as number;

  const [selectedScenarioId, setSelectedScenarioId] = useState<number | null>(null);

  const { data: scenarios = [] } = useGetScenariosQuery(
    {
      restaurantId,
      branchId: scopeBranchId === "restaurant" ? null : Number(scopeBranchId),
      activeOnly: true,
    },
    { skip: !user?.restaurantId },
  );
  const [updateScenario] = useUpdateScenarioMutation();
  const [sliderValues, setSliderValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  // Pick a default scenario once the list arrives — Expected if present, else
  // the first. Keyed off the list itself rather than a fetch callback.
  useEffect(() => {
    if (!scenarios.length) {
      setSelectedScenarioId(null);
      return;
    }
    const preferred = scenarios.find((s) => s.type === "EXPECTED") || scenarios[0];
    setSelectedScenarioId(preferred?.id ?? null);
  }, [scenarios]);

  const selectedScenario = scenarios.find((s) => s.id === selectedScenarioId) || null;
  // Built-in scenarios (Conservative/Expected/Optimistic) are fixed reference
  // points shared across every restaurant — the What-If sliders here are for
  // trying things out, so they're locked to Custom scenarios only. To
  // experiment starting from a built-in, clone it into a Custom scenario
  // from the Scenarios tab first.
  const isCustom = selectedScenario?.type === "CUSTOM";

  // Sliders always reflect the CURRENT scenario's saved overrides when it changes.
  useEffect(() => {
    const values: Record<string, string> = {};
    OVERRIDE_FIELDS.forEach((f) => {
      values[f.key] = selectedScenario?.[f.key] === null || selectedScenario?.[f.key] === undefined ? "" : String(selectedScenario[f.key]);
    });
    setSliderValues(values);
    setDirty(false);
  }, [selectedScenarioId]);

  const buildLiveOverrides = (): Record<string, number | null> => {
    const overrides: Record<string, number | null> = {};
    OVERRIDE_FIELDS.forEach((f) => {
      const raw = sliderValues[f.key];
      overrides[f.key] = raw === undefined || raw === "" ? null : Number(raw);
    });
    return overrides;
  };

  // Sliders fire many changes in a row, so the *arguments* are debounced rather
  // than the request: the query re-runs only once the values settle. Because
  // the overrides are part of the cache key, dragging back to a combination
  // already tried is served from cache instead of recomputed.
  const [debouncedOverrides, setDebouncedOverrides] = useState<Record<string, number | null>>({});
  useEffect(() => {
    const t = setTimeout(() => setDebouncedOverrides(buildLiveOverrides()), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sliderValues]);

  const rangeReady = period !== "custom" || Boolean(customFrom && customTo);
  const { data: whatIf, isFetching: loading } = useGetWhatIfQuery(
    {
      restaurantId,
      scenarioId: selectedScenarioId as number,
      period,
      from: customFrom,
      to: customTo,
      overrides: debouncedOverrides,
    },
    { skip: !selectedScenarioId || !user?.restaurantId || !rangeReady },
  );

  const kpisByKey = useMemo(() => {
    const map = new Map<string, any>();
    (whatIf?.kpis || []).forEach((k: any) => map.set(k.key, k));
    return map;
  }, [whatIf]);

  const handleSliderChange = (key: string, value: string) => {
    setSliderValues((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };

  const handleSaveToScenario = async () => {
    if (!selectedScenario) return;
    setSaving(true);
    try {
      await updateScenario({
        restaurantId,
        id: selectedScenario.id,
        body: { overrides: buildLiveOverrides() },
      }).unwrap();
      // The list refreshes via invalidatesTags rather than local surgery.
      setDirty(false);
    } catch (err) {
      // `dirty` deliberately stays true on failure: it is what keeps the Save
      // button live and the unsaved values on screen. Clearing it — or saying
      // nothing, as this once did — presents unsaved overrides as saved.
      notify(errorMessage(err, "Failed to save these scenario overrides"));
    } finally {
      setSaving(false);
    }
  };

  const handleRevert = () => {
    const values: Record<string, string> = {};
    OVERRIDE_FIELDS.forEach((f) => {
      values[f.key] = selectedScenario?.[f.key] === null || selectedScenario?.[f.key] === undefined ? "" : String(selectedScenario[f.key]);
    });
    setSliderValues(values);
    setDirty(false);
  };

  if (scenarios.length === 0) {
    return (
      <Panel title="Scenario Overview">
        <EmptyState title="No scenarios for this scope yet — the Scenarios tab holds the auto-created Conservative / Expected / Optimistic ones." />
      </Panel>
    );
  }

  return (
    <div className="space-y-2">
      {/* SCENARIO PICKER + UNSAVED STATE */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border border-gray-200 bg-white px-3 py-2">
        <label className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
          Scenario
        </label>
        <select
          value={selectedScenarioId ?? ""}
          onChange={(e) => setSelectedScenarioId(Number(e.target.value))}
          aria-label="Scenario"
          className="rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-700 outline-none focus:border-[#b10000]"
        >
          {scenarios.map((s) => (
            <option key={s.id} value={s.id}>{s.name} ({s.type})</option>
          ))}
        </select>

        {dirty && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-amber-700">
              Unsaved changes — not yet applied to the scenario
            </span>
            <button
              type="button"
              onClick={handleRevert}
              className="flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-600 transition hover:bg-gray-50"
            >
              <ArrowPathIcon className="h-3 w-3" /> Revert
            </button>
            <button
              type="button"
              onClick={handleSaveToScenario}
              disabled={saving}
              className="flex items-center gap-1 rounded-md bg-[#b10000] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000] disabled:opacity-50"
            >
              <CheckIcon className="h-3 w-3" /> {saving ? "Saving…" : "Save to Scenario"}
            </button>
          </div>
        )}
      </div>

      {/* WHAT-IF CONTROLS */}
      <Panel title="What-If Controls" icon={AdjustmentsHorizontalIcon} iconClass="text-[#b10000]">
        <p className="border-b border-gray-100 px-3 py-1.5 text-[10px] text-gray-500">
          {isCustom
            ? 'Adjust any assumption — projections update as you go. Nothing is written to actuals; use "Save to Scenario" to keep these values.'
            : "Built-in scenarios have fixed assumptions and can't be adjusted here — clone this into a Custom scenario on the Scenarios tab to experiment."}
        </p>

        <div className="divide-y divide-gray-100">
          {OVERRIDE_FIELD_GROUPS.map((group) => (
            <div key={group} className="px-3 py-2">
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-gray-400">
                {group}
              </p>
              <div className="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {OVERRIDE_FIELDS.filter((f) => f.group === group).map((f) => {
                  const raw = sliderValues[f.key] ?? "";
                  const current = whatIf?.currentValues?.[f.key];
                  return (
                    <div key={f.key}>
                      <div className="mb-1 flex items-baseline justify-between gap-2">
                        <label className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                          {f.label}
                        </label>
                        <span className="text-[11px] font-bold tabular-nums text-gray-900">
                          {raw !== ""
                            ? fmtCategoryValue(Number(raw), f.unit)
                            : current != null
                              ? `${fmtCategoryValue(current, f.unit)}`
                              : "Inherit"}
                        </span>
                      </div>
                      {f.slider ? (
                        <input
                          type="range"
                          min={f.min}
                          max={f.max}
                          step={f.step}
                          value={raw === "" ? (f.min < 0 && f.max > 0 ? 0 : f.min) : raw}
                          onChange={(e) => handleSliderChange(f.key, e.target.value)}
                          disabled={!isCustom}
                          aria-label={f.label}
                          className="w-full accent-[#b10000] disabled:cursor-not-allowed disabled:opacity-40"
                        />
                      ) : (
                        <UnitInput
                          unit={f.unit}
                          value={raw}
                          onChange={(e) => handleSliderChange(f.key, e.target.value)}
                          placeholder={current != null ? String(current) : "Inherit"}
                          disabled={!isCustom}
                          aria-label={f.label}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {loading && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-20 " />
            ))}
          </div>
          <Skeleton className="h-56 w-full " />
        </div>
      )}

      {!loading && whatIf && (
        <>
          {/* HEADLINE KPIs */}
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
            {WIDGET_KPIS.map((key) => {
              const row = kpisByKey.get(key);
              if (!row) return null;
              return (
                <div key={key} className="border border-gray-200 bg-white px-2.5 py-2">
                  <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                    {row.label}
                  </p>
                  <p className="mt-1 text-[17px] font-bold leading-tight tracking-tight tabular-nums text-gray-900">
                    {fmtCategoryValue(row.projected, row.unit)}
                  </p>
                  <p className="text-[10px] tabular-nums text-gray-400">
                    actual {fmtCategoryValue(row.baseline, row.unit)}
                  </p>
                  <div className="mt-1 flex items-center justify-between gap-1">
                    <VarianceDelta
                      direction={row.trendDirection}
                      higherIsBetter={row.higherIsBetter}
                      variancePercentage={row.variancePercentage}
                    />
                    <span className="text-[10px] tabular-nums text-gray-400">
                      {row.achievementPercentage != null
                        ? `${row.achievementPercentage.toFixed(0)}%`
                        : "—"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <ScenarioCharts kpis={whatIf.kpis ?? []} />

          {/* FULL KPI TABLE — grouped, because twenty-two flat rows is a wall. */}
          <Panel title="All Scenario KPIs" icon={TableCellsIcon}>
            <div className="overflow-x-auto">
              <MobileTableCards>
                <table className="w-full min-w-[34rem] text-[11px]">
                  <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                    <tr>
                      <th className="px-3 py-1.5 text-left">KPI</th>
                      <th className="px-3 py-1.5 text-right">Actual</th>
                      <th className="px-3 py-1.5 text-right">Projected</th>
                      <th className="px-3 py-1.5 text-right">Variance</th>
                      <th className="px-3 py-1.5 text-right">Variance %</th>
                      <th className="px-3 py-1.5 text-right">Achievement</th>
                    </tr>
                  </thead>
                  <tbody>
                    {SCENARIO_KPI_GROUPS.map((group) => {
                      const defs = SCENARIO_KPIS.filter(
                        (d) => d.group === group && kpisByKey.has(d.key),
                      );
                      if (defs.length === 0) return null;

                      return [
                        <tr key={group} className="border-t border-gray-200 bg-gray-50/70">
                          <td
                            colSpan={6}
                            className="px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-gray-500"
                          >
                            {group}
                          </td>
                        </tr>,
                        ...defs.map((def) => {
                          const row = kpisByKey.get(def.key);
                          return (
                            <tr
                              key={def.key}
                              className="border-t border-gray-100 transition-colors hover:bg-gray-50/70"
                            >
                              <td className="px-3 py-1.5 font-semibold text-gray-800">
                                {def.label}
                              </td>
                              <td className="px-3 py-1.5 text-right tabular-nums text-gray-500">
                                {fmtCategoryValue(row.baseline, row.unit)}
                              </td>
                              <td className="px-3 py-1.5 text-right font-bold tabular-nums text-gray-900">
                                {fmtCategoryValue(row.projected, row.unit)}
                              </td>
                              <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                                {row.variance != null
                                  ? fmtCategoryValue(row.variance, row.unit)
                                  : "—"}
                              </td>
                              <td
                                className={`px-3 py-1.5 text-right font-semibold tabular-nums ${signedText(row.variancePercentage)}`}
                              >
                                {fmtSignedPercentage(row.variancePercentage)}
                              </td>
                              <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                                {row.achievementPercentage != null
                                  ? `${row.achievementPercentage.toFixed(0)}%`
                                  : "—"}
                              </td>
                            </tr>
                          );
                        }),
                      ];
                    })}
                  </tbody>
                </table>
              </MobileTableCards>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
