import { useState } from "react";
import { useAppSelector } from "@/store";
import { errorMessage } from "@/utils/apiRequest";
import {
  useCloneScenarioMutation,
  useCreateScenarioMutation,
  useDeleteScenarioMutation,
  useGetScenariosQuery,
  useResetScenarioFieldsMutation,
  useUpdateScenarioMutation,
} from "@/store/api/scenariosApi";
import { FIELD_CLASS, OVERRIDE_FIELD_GROUPS, OVERRIDE_FIELDS } from "./scenarioCategories";
import { ActiveLabel, Field, ScenarioTypeLabel, UnitInput } from "./scenarioUi";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, SkeletonRows, Tally } from "@/components/common/dashboardUi";
import {
  ArchiveBoxIcon,
  ArrowLeftIcon,
  ArrowUturnLeftIcon,
  CheckCircleIcon,
  CheckIcon,
  DocumentDuplicateIcon,
  PlusIcon,
  RectangleStackIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import { notify } from "@/utils/notify";
import { confirmAction } from "@/utils/confirmAction";

export default function ScenariosTab({ scopeBranchId }: { scopeBranchId: string }) {
  const { branches } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);

  const restaurantId = user?.restaurantId as number;
  const { data: scenarios = [], isFetching: loading } = useGetScenariosQuery(
    {
      restaurantId,
      branchId: scopeBranchId === "restaurant" ? null : Number(scopeBranchId),
    },
    { skip: !user?.restaurantId },
  );

  const [createScenario] = useCreateScenarioMutation();
  const [updateScenario] = useUpdateScenarioMutation();
  const [resetFields] = useResetScenarioFieldsMutation();
  const [cloneScenario] = useCloneScenarioMutation();
  const [deleteScenario] = useDeleteScenarioMutation();
  const [view, setView] = useState<"list" | "create" | "edit">("list");
  const [selectedScenario, setSelectedScenario] = useState<any>(null);
  const [overrideValues, setOverrideValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Create-form state
  const [formName, setFormName] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formBranchId, setFormBranchId] = useState<string>("restaurant");

  const setOverride = (key: string, value: string) =>
    setOverrideValues((prev) => ({ ...prev, [key]: value }));

  const openCreate = () => {
    setFormName("");
    setFormDescription("");
    setFormBranchId(scopeBranchId);
    setOverrideValues({});
    setView("create");
  };

  const buildOverridesPayload = (): Record<string, number | null> => {
    const overrides: Record<string, number | null> = {};
    OVERRIDE_FIELDS.forEach((f) => {
      const raw = overrideValues[f.key];
      overrides[f.key] = raw === undefined || raw === "" ? null : Number(raw);
    });
    return overrides;
  };

  const handleCreate = async () => {
    if (!formName.trim()) {
      notify("Please enter a scenario name", "warning");
      return;
    }
    setSaving(true);
    try {
      const created = await createScenario({
        restaurantId,
        body: {
          name: formName.trim(),
          description: formDescription.trim() || null,
          branchId: formBranchId === "restaurant" ? null : Number(formBranchId),
          type: "CUSTOM",
          overrides: buildOverridesPayload(),
        },
      }).unwrap();
      if (created) openDetail(created);
    } catch (err) {
      notify(errorMessage(err, "Failed to create scenario"));
    } finally {
      setSaving(false);
    }
  };

  const openDetail = (scenario: any) => {
    setSelectedScenario(scenario);
    const values: Record<string, string> = {};
    OVERRIDE_FIELDS.forEach((f) => {
      values[f.key] = scenario[f.key] === null || scenario[f.key] === undefined ? "" : String(scenario[f.key]);
    });
    setOverrideValues(values);
    setView("edit");
  };

  const handleSave = async () => {
    if (!selectedScenario) return;
    setSaving(true);
    try {
      const saved = await updateScenario({
        restaurantId,
        id: selectedScenario.id,
        body: { overrides: buildOverridesPayload() },
      }).unwrap();
      if (saved) setSelectedScenario(saved);
    } catch (err) {
      notify(errorMessage(err, "Failed to save scenario"));
    } finally {
      setSaving(false);
    }
  };

  const handleResetField = (fieldKey: string) => {
    // Local-only until Save — clearing to "" and saving sends an explicit
    // null for this field, which the backend treats as "inherit the default".
    setOverride(fieldKey, "");
  };

  const handleResetAll = async () => {
    if (!selectedScenario) return;
    const confirmed = await confirmAction({
      title: "Reset every override on this scenario?",
      message: "Each field goes back to the default it inherits.",
      confirmLabel: "Reset all",
    });
    if (!confirmed) return;
    try {
      const reset = await resetFields({
        restaurantId,
        id: selectedScenario.id,
        fields: OVERRIDE_FIELDS.map((f) => f.key),
      }).unwrap();
      if (reset) openDetail(reset);
    } catch (err) {
      notify(errorMessage(err, "Failed to reset the overrides on this scenario"));
    }
  };

  const handleToggleActive = async () => {
    if (!selectedScenario) return;
    try {
      // A failed toggle used to leave the switch showing its old state, which
      // reads as "the click didn't land" rather than "that was rejected".
      const toggled = await updateScenario({
        restaurantId,
        id: selectedScenario.id,
        body: { isActive: !selectedScenario.isActive },
      }).unwrap();
      if (toggled) setSelectedScenario(toggled);
    } catch (err) {
      notify(errorMessage(err, "Failed to change whether this scenario is active"));
    }
  };

  const handleClone = async (scenarioId: number) => {
    try {
      const cloned = await cloneScenario({ restaurantId, id: scenarioId }).unwrap();
      if (cloned) openDetail(cloned);
    } catch (err) {
      notify(errorMessage(err, "Failed to clone this scenario"));
    }
  };

  const handleDelete = async (scenario: any) => {
    if (scenario.type !== "CUSTOM") {
      notify("Built-in scenarios can't be deleted — archive it instead.", "warning");
      return;
    }
    const confirmed = await confirmAction({
      title: `Delete the "${scenario.name}" scenario?`,
      message: "This cannot be undone.",
      confirmLabel: "Delete",
    });
    if (!confirmed) return;
    try {
      await deleteScenario({ restaurantId, id: scenario.id }).unwrap();
    } catch (err) {
      notify(errorMessage(err, "Failed to delete scenario"));
    }
  };

  // ── LIST VIEW ──────────────────────────────────────────────────────────
  if (view === "list") {
    return (
      <Panel
        title="Scenarios"
        icon={RectangleStackIcon}
        trailing={
          <div className="flex items-center gap-2">
            {scenarios.length > 0 && <Tally>{scenarios.length}</Tally>}
            <button
              type="button"
              onClick={openCreate}
              className="flex items-center gap-1 rounded-md bg-[#b10000] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000]"
            >
              <PlusIcon className="h-3 w-3" /> Create Scenario
            </button>
          </div>
        }
      >
        {loading && <SkeletonRows count={4} />}

        {!loading && scenarios.length === 0 && (
          <EmptyState title="No scenarios for this scope yet — create one to start planning." />
        )}

        {!loading && scenarios.length > 0 && (
          <div className="overflow-x-auto">
            <MobileTableCards>
              <table className="w-full min-w-[32rem] text-[11px]">
                <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-3 py-1.5 text-left">Name</th>
                    <th className="px-3 py-1.5 text-left">Type</th>
                    <th className="px-3 py-1.5 text-left">Status</th>
                    <th className="px-3 py-1.5 text-right" />
                  </tr>
                </thead>
                <tbody>
                  {scenarios.map((s) => (
                    <tr
                      key={s.id}
                      className="border-t border-gray-100 transition-colors hover:bg-gray-50/70"
                    >
                      <td className="px-3 py-1.5">
                        <button
                          type="button"
                          onClick={() => openDetail(s)}
                          className="font-semibold text-gray-900 transition hover:text-[#b10000]"
                        >
                          {s.name}
                        </button>
                        {s.description && (
                          <p className="text-[10px] text-gray-400">{s.description}</p>
                        )}
                      </td>
                      <td className="px-3 py-1.5"><ScenarioTypeLabel type={s.type} /></td>
                      <td className="px-3 py-1.5"><ActiveLabel isActive={s.isActive} /></td>
                      <td className="px-3 py-1.5 text-right">
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleClone(s.id)}
                            aria-label={`Clone ${s.name}`}
                            title="Clone"
                            className="rounded p-1 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
                          >
                            <DocumentDuplicateIcon className="h-3.5 w-3.5" />
                          </button>
                          {s.type === "CUSTOM" && (
                            <button
                              type="button"
                              onClick={() => handleDelete(s)}
                              aria-label={`Delete ${s.name}`}
                              title="Delete"
                              className="rounded p-1 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                            >
                              <TrashIcon className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </MobileTableCards>
          </div>
        )}
      </Panel>
    );
  }

  const backButton = (
    <button
      type="button"
      onClick={() => setView("list")}
      className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 transition hover:text-gray-800"
    >
      <ArrowLeftIcon className="h-3 w-3" /> Back to Scenarios
    </button>
  );

  /** The override grid, shared by the create and edit views. */
  const overrideGroups = (disabled: boolean, withReset: boolean) =>
    OVERRIDE_FIELD_GROUPS.map((group) => (
      <div key={group} className="px-3 py-2">
        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-gray-400">{group}</p>
        <div className="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {OVERRIDE_FIELDS.filter((f) => f.group === group).map((f) => {
            const value = overrideValues[f.key] ?? "";
            return (
              <Field
                key={f.key}
                label={f.label}
                action={
                  withReset && value !== "" ? (
                    <button
                      type="button"
                      onClick={() => handleResetField(f.key)}
                      className="text-[10px] font-semibold text-gray-400 transition hover:text-[#b10000]"
                    >
                      Reset
                    </button>
                  ) : undefined
                }
              >
                <UnitInput
                  unit={f.unit}
                  value={value}
                  onChange={(e) => setOverride(f.key, e.target.value)}
                  placeholder="Inherit"
                  disabled={disabled}
                  aria-label={f.label}
                />
              </Field>
            );
          })}
        </div>
      </div>
    ));

  // ── CREATE VIEW ────────────────────────────────────────────────────────
  if (view === "create") {
    return (
      <div className="space-y-2">
        {backButton}

        <Panel
          title="Create Scenario"
          trailing={
            <button
              type="button"
              onClick={handleCreate}
              disabled={saving}
              className="rounded-md bg-[#b10000] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000] disabled:opacity-50"
            >
              {saving ? "Creating…" : "Create Scenario"}
            </button>
          }
        >
          <div className="grid grid-cols-1 gap-2 border-b border-gray-100 px-3 py-2 sm:grid-cols-3">
            <Field label="Scenario Name">
              <input
                type="text"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g. Aggressive Delivery Push"
                className={`${FIELD_CLASS} px-2 py-1.5`}
              />
            </Field>
            <Field label="Description">
              <input
                type="text"
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Optional"
                className={`${FIELD_CLASS} px-2 py-1.5`}
              />
            </Field>
            <Field label="Scope">
              <select
                value={formBranchId}
                onChange={(e) => setFormBranchId(e.target.value)}
                className={`${FIELD_CLASS} px-2 py-1.5`}
              >
                <option value="restaurant">Restaurant-wide (all branches)</option>
                {(branches || []).map((b: any) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </Field>
          </div>

          <p className="border-b border-gray-100 bg-gray-50 px-3 py-1.5 text-[10px] text-gray-500">
            Every field is optional — leave blank to inherit from Financial Assumptions / real
            actuals. Set only what this scenario should change.
          </p>

          <div className="divide-y divide-gray-100">{overrideGroups(false, false)}</div>
        </Panel>
      </div>
    );
  }

  // ── EDIT VIEW ─────────────────────────────────────────────────────────
  const isCustom = selectedScenario?.type === "CUSTOM";
  const scenarioBranch =
    branches?.find((b: any) => b.id === selectedScenario?.branchId)?.name || "Restaurant-wide";

  return (
    <div className="space-y-2">
      {backButton}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border border-gray-200 bg-white px-3 py-2">
        <h3 className="text-[14px] font-bold text-gray-900">{selectedScenario?.name}</h3>
        <ScenarioTypeLabel type={selectedScenario?.type} />
        <ActiveLabel isActive={Boolean(selectedScenario?.isActive)} />
        <span className="text-[11px] text-gray-400">{scenarioBranch}</span>

        <div className="ml-auto flex flex-wrap items-center gap-1">
          {isCustom ? (
            <button
              type="button"
              onClick={handleResetAll}
              className="flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-600 transition hover:bg-gray-50"
            >
              <ArrowUturnLeftIcon className="h-3 w-3" /> Reset All
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleClone(selectedScenario.id)}
              className="flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-600 transition hover:bg-gray-50"
            >
              <DocumentDuplicateIcon className="h-3 w-3" /> Clone to Customize
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleActive}
            className="flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-600 transition hover:bg-gray-50"
          >
            {selectedScenario?.isActive ? (
              <>
                <ArchiveBoxIcon className="h-3 w-3" /> Archive
              </>
            ) : (
              <>
                <CheckCircleIcon className="h-3 w-3" /> Reactivate
              </>
            )}
          </button>
          {isCustom && (
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-1 rounded-md bg-[#b10000] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000] disabled:opacity-50"
            >
              <CheckIcon className="h-3 w-3" /> {saving ? "Saving…" : "Save Changes"}
            </button>
          )}
        </div>
      </div>

      {!isCustom && (
        <p className="border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
          Built-in scenarios have fixed assumptions (Conservative −5%, Expected 0%, Optimistic +10%
          revenue/order growth) so every restaurant shares the same baseline — they can't be edited.
          Use "Clone to Customize" above to start a Custom scenario from these values.
        </p>
      )}

      <Panel title="Overrides">
        <div className="divide-y divide-gray-100">{overrideGroups(!isCustom, isCustom)}</div>
      </Panel>
    </div>
  );
}
