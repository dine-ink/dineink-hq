import { useState } from "react";
import {
  ResponsiveContainer, BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip, Cell,
} from "recharts";
import { tooltipFormatter } from "@/utils/chartFormatters";
import { useAppDispatch, useAppSelector } from "@/store";
import { scenariosApi } from "@/store/api/scenariosApi";
import {
  useGetInvestmentsQuery,
  useGetInvestmentMetricsQuery,
  useGetInvestmentForecastComparisonQuery,
  useCreateInvestmentMutation,
  useUpdateInvestmentMutation,
  useDeleteInvestmentMutation,
} from "@/store/api/investmentApi";
import {
  ASSUMPTION_FIELDS,
  FIELD_CLASS,
  fmtCategoryValue,
  INVESTMENT_STATUSES,
  INVESTMENT_TYPES,
  riskLevelFor,
  signedText,
} from "./investmentCategories";
import { Field, Metric, MetricStrip, RiskLabel, StatusLabel } from "./investmentUi";
import MobileTableCards from "@/components/common/MobileTableCards";
import { EmptyState, Panel, SkeletonRows, Tally } from "@/components/common/dashboardUi";
import {
  ArrowLeftIcon,
  CheckIcon,
  PlusIcon,
  RectangleStackIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import { notify } from "@/utils/notify";
import { confirmAction } from "@/utils/confirmAction";
import { nonNegative } from "@/utils/numberInput";

const SCENARIO_TYPE_LABEL: Record<string, string> = { CONSERVATIVE: "Conservative", EXPECTED: "Expected", OPTIMISTIC: "Optimistic" };

const EDITABLE_ASSUMPTIONS = ASSUMPTION_FIELDS.filter((f) => f.key !== "initialInvestment");

export default function ProjectsTab() {
  const { branches } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);
  const dispatch = useAppDispatch();

  const [view, setView] = useState<"list" | "create" | "edit">("list");
  const [selected, setSelected] = useState<any>(null);
  const [scenarios, setScenarios] = useState<any[]>([]);
  const [scenarioId, setScenarioId] = useState<string>("");

  const restaurantId = user?.restaurantId as number;

  const { data: projects = [], isFetching: loading } = useGetInvestmentsQuery(
    restaurantId,
    { skip: !user?.restaurantId },
  );

  /**
   * Metrics and the forecast comparison follow the selection instead of being
   * loaded by hand when a project is opened. That is what makes the scenario
   * picker a one-liner: changing scenarioId changes the cache key, and the
   * numbers refetch on their own.
   */
  const { data: metrics } = useGetInvestmentMetricsQuery(
    { restaurantId, investmentId: selected?.id, scenarioId },
    { skip: !user?.restaurantId || !selected?.id },
  );
  const { data: forecastComparison } = useGetInvestmentForecastComparisonQuery(
    { restaurantId, investmentId: selected?.id },
    { skip: !user?.restaurantId || !selected?.id },
  );

  const [createInvestment, { isLoading: creating }] = useCreateInvestmentMutation();
  const [updateInvestment, { isLoading: updating }] = useUpdateInvestmentMutation();
  const [deleteInvestment] = useDeleteInvestmentMutation();
  const saving = creating || updating;

  const [form, setForm] = useState<Record<string, string>>({});
  const setField = (key: string, value: string) => setForm((p) => ({ ...p, [key]: value }));

  const openCreate = () => {
    setForm({ name: "", type: "CUSTOM", branchId: "restaurant", initialInvestment: "", plannedStartDate: new Date().toISOString().slice(0, 10), projectLifeYears: "5" });
    setView("create");
  };

  const handleCreate = async () => {
    if (!form.name?.trim()) { notify("Please enter a project name", "warning"); return; }
    if (!form.initialInvestment || Number(form.initialInvestment) <= 0) { notify("Please enter a positive initial investment", "warning"); return; }
    try {
      const body: Record<string, any> = {
        name: form.name.trim(), type: form.type, description: form.description || null,
        branchId: form.branchId === "restaurant" ? null : Number(form.branchId),
        initialInvestment: Number(form.initialInvestment), plannedStartDate: form.plannedStartDate,
        projectLifeYears: Number(form.projectLifeYears || 5),
      };
      ASSUMPTION_FIELDS.forEach((f) => { if (form[f.key]) body[f.key] = Number(form[f.key]); });
      // The list, portfolio and branch ranking all refresh from the tag; no
      // hand-written refetch, and no other tab left stale.
      const created = await createInvestment({ restaurantId, body }).unwrap();
      openDetail(created);
    } catch {
      notify("Failed to create investment");
    }
  };

  const openDetail = async (project: any) => {
    setSelected(project);
    const values: Record<string, string> = { name: project.name, description: project.description || "" };
    ASSUMPTION_FIELDS.forEach((f) => { values[f.key] = project[f.key] != null ? String(project[f.key]) : ""; });
    setForm(values);
    setScenarioId("");
    setView("edit");
    if (user?.restaurantId) {
      try {
        // Via the scenarios endpoint so this picker shares the cache with the
        // Scenario Analysis tabs rather than refetching the same list.
        setScenarios(
          await dispatch(
            scenariosApi.endpoints.getScenarios.initiate({
              restaurantId: user.restaurantId as number,
              branchId: project.branchId ?? null,
              activeOnly: true,
            }),
          ).unwrap(),
        );
      } catch {
        // The picker simply stays empty — an investment can still be saved
        // without linking a scenario.
        setScenarios([]);
      }
    }
  };

  const handleSave = async () => {
    if (!selected) return;
    try {
      const body: Record<string, any> = { name: form.name.trim(), description: form.description || null };
      ASSUMPTION_FIELDS.forEach((f) => { body[f.key] = form[f.key] ? Number(form[f.key]) : null; });
      // Invalidating InvestmentMetrics is what refreshes IRR and payback here —
      // these are the assumptions those are computed from.
      setSelected(await updateInvestment({ restaurantId, investmentId: selected.id, body }).unwrap());
    } catch {
      notify("Failed to save these investment assumptions");
    }
  };

  const handleSetStatus = async (status: string) => {
    if (!selected) return;
    try {
      setSelected(
        await updateInvestment({ restaurantId, investmentId: selected.id, body: { status } }).unwrap(),
      );
    } catch {
      // This path said nothing at all when it failed: the status badge simply
      // did not change and no one was told why.
      notify("Failed to change this project's status");
    }
  };

  const handleDelete = async (project: any) => {
    const confirmed = await confirmAction({
      title: `Delete "${project.name}"?`,
      message: "This cannot be undone.",
      confirmLabel: "Delete",
    });
    if (!confirmed) return;
    try {
      await deleteInvestment({ restaurantId, investmentId: project.id }).unwrap();
    } catch {
      notify("Failed to delete");
    }
  };

  // ── LIST VIEW ──────────────────────────────────────────────────────────
  if (view === "list") {
    return (
      <Panel
        title="Investment Projects"
        icon={RectangleStackIcon}
        trailing={
          <div className="flex items-center gap-2">
            {projects.length > 0 && <Tally>{projects.length}</Tally>}
            <button
              type="button"
              onClick={openCreate}
              className="flex items-center gap-1 rounded-md bg-[#b10000] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000]"
            >
              <PlusIcon className="h-3 w-3" /> New Investment
            </button>
          </div>
        }
      >
        {loading && <SkeletonRows count={5} />}

        {!loading && projects.length === 0 && (
          <EmptyState title="No investment projects yet — create one to evaluate before committing capital." />
        )}

        {!loading && projects.length > 0 && (
          <div className="overflow-x-auto">
            <MobileTableCards>
              <table className="w-full min-w-[34rem] text-[11px]">
                <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-3 py-1.5 text-left">Name</th>
                    <th className="px-3 py-1.5 text-left">Type</th>
                    <th className="px-3 py-1.5 text-left">Scope</th>
                    <th className="px-3 py-1.5 text-right">Initial Investment</th>
                    <th className="px-3 py-1.5 text-left">Status</th>
                    <th className="px-3 py-1.5 text-right" />
                  </tr>
                </thead>
                <tbody>
                  {projects.map((p) => (
                    <tr
                      key={p.id}
                      className="border-t border-gray-100 transition-colors hover:bg-gray-50/70"
                    >
                      <td className="px-3 py-1.5">
                        <button
                          type="button"
                          onClick={() => openDetail(p)}
                          className="font-semibold text-gray-900 transition hover:text-[#b10000]"
                        >
                          {p.name}
                        </button>
                      </td>
                      <td className="px-3 py-1.5 text-gray-600">
                        {INVESTMENT_TYPES.find((t) => t.key === p.type)?.label || p.type}
                      </td>
                      <td className="px-3 py-1.5 text-gray-600">
                        {p.branch?.name || "Restaurant-wide"}
                      </td>
                      <td className="px-3 py-1.5 text-right font-bold tabular-nums text-gray-900">
                        {fmtCategoryValue(p.initialInvestment, "currency")}
                      </td>
                      <td className="px-3 py-1.5">
                        <StatusLabel status={p.status} />
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(p)}
                          aria-label={`Delete ${p.name}`}
                          className="rounded p-1 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                        </button>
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
      <ArrowLeftIcon className="h-3 w-3" /> Back to Projects
    </button>
  );

  // ── CREATE VIEW ────────────────────────────────────────────────────────
  if (view === "create") {
    return (
      <div className="space-y-2">
        {backButton}

        <Panel
          title="New Investment Project"
          trailing={
            <button
              type="button"
              onClick={handleCreate}
              disabled={saving}
              className="rounded-md bg-[#b10000] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000] disabled:opacity-50"
            >
              {saving ? "Creating…" : "Create Investment"}
            </button>
          }
        >
          <div className="grid grid-cols-1 gap-2 border-b border-gray-100 p-3 sm:grid-cols-2 xl:grid-cols-3">
            <Field label="Project Name">
              <input
                type="text"
                value={form.name || ""}
                onChange={(e) => setField("name", e.target.value)}
                placeholder="e.g. New Kitchen Equipment"
                className={FIELD_CLASS}
              />
            </Field>
            <Field label="Type">
              <select
                value={form.type || "CUSTOM"}
                onChange={(e) => setField("type", e.target.value)}
                className={FIELD_CLASS}
              >
                {INVESTMENT_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
            </Field>
            <Field label="Scope">
              <select
                value={form.branchId || "restaurant"}
                onChange={(e) => setField("branchId", e.target.value)}
                className={FIELD_CLASS}
              >
                <option value="restaurant">Restaurant-wide</option>
                {(branches || []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
            <Field label="Initial Investment (₹)">
              <input
                type="number"
                {...nonNegative}
                value={form.initialInvestment || ""}
                onChange={(e) => setField("initialInvestment", e.target.value)}
                className={FIELD_CLASS}
              />
            </Field>
            <Field label="Planned Start Date">
              <input
                type="date"
                value={form.plannedStartDate || ""}
                onChange={(e) => setField("plannedStartDate", e.target.value)}
                className={FIELD_CLASS}
              />
            </Field>
            <Field label="Project Life (Years)">
              <input
                type="number"
                {...nonNegative}
                value={form.projectLifeYears || "5"}
                onChange={(e) => setField("projectLifeYears", e.target.value)}
                className={FIELD_CLASS}
              />
            </Field>
          </div>

          <p className="border-b border-gray-100 bg-gray-50 px-3 py-1.5 text-[10px] text-gray-500">
            Assumptions — leave blank to inherit defaults (Discount Rate 12%, Inflation from
            Financial Assumptions).
          </p>

          <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3">
            {EDITABLE_ASSUMPTIONS.map((f) => (
              <Field key={f.key} label={f.label}>
                <input
                  type="number"
                  {...nonNegative}
                  value={form[f.key] || ""}
                  onChange={(e) => setField(f.key, e.target.value)}
                  placeholder="Default"
                  className={FIELD_CLASS}
                />
              </Field>
            ))}
          </div>
        </Panel>
      </div>
    );
  }

  // ── DETAIL / EDIT VIEW ────────────────────────────────────────────────
  const risk = metrics ? riskLevelFor(metrics.npv, metrics.paybackPeriodYears, selected?.projectLifeYears || 5) : "medium";
  const cashFlowChartData = metrics?.projection?.cumulativeCashFlows.map((v: number, i: number) => ({ year: i === 0 ? "Start" : `Year ${i}`, value: v })) || [];

  return (
    <div className="space-y-2">
      {backButton}

      {/* PROJECT HEADER */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border border-gray-200 bg-white px-3 py-2">
        <h3 className="text-[14px] font-bold text-gray-900">{selected?.name}</h3>
        <StatusLabel status={selected?.status} />
        {metrics && <RiskLabel risk={risk} />}

        <div className="ml-auto flex items-center gap-1.5">
          <select
            value={selected?.status || "PLANNED"}
            onChange={(e) => handleSetStatus(e.target.value)}
            aria-label="Project status"
            className="rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-700 outline-none focus:border-[#b10000]"
          >
            {INVESTMENT_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-1 rounded-md bg-[#b10000] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000] disabled:opacity-50"
          >
            <CheckIcon className="h-3 w-3" /> {saving ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </div>

      {/* METRICS */}
      {metrics && (
        <MetricStrip>
          <Metric
            label="ROI"
            value={metrics.roiPercentage != null ? `${metrics.roiPercentage.toFixed(1)}%` : "—"}
            valueClass={signedText(metrics.roiPercentage)}
            hint={`Annualized ${metrics.annualizedRoiPercentage != null ? `${metrics.annualizedRoiPercentage.toFixed(1)}%` : "—"}`}
          />
          <Metric
            label="NPV"
            value={fmtCategoryValue(metrics.npv, "currency")}
            valueClass={signedText(metrics.npv)}
            hint={`Profitability Index ${metrics.profitabilityIndex != null ? metrics.profitabilityIndex.toFixed(2) : "—"}`}
          />
          <Metric
            label="IRR"
            value={metrics.irrPercentage != null ? `${metrics.irrPercentage.toFixed(1)}%` : "No real root"}
          />
          <Metric
            label="Payback Period"
            value={metrics.paybackPeriodYears != null ? `${metrics.paybackPeriodYears.toFixed(2)}y` : "Never"}
            hint={`Discounted ${metrics.discountedPaybackPeriodYears != null ? `${metrics.discountedPaybackPeriodYears.toFixed(2)}y` : "Never"}`}
          />
        </MetricStrip>
      )}

      {/* SCENARIO EVALUATION */}
      {scenarios.length > 0 && (
        <Panel title="Evaluate under scenario">
          <div className="flex flex-wrap items-center gap-2 px-3 py-2">
            <select
              value={scenarioId}
              onChange={(e) => setScenarioId(e.target.value)}
              aria-label="Scenario"
              className="rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-700 outline-none focus:border-[#b10000]"
            >
              <option value="">This project's own assumptions</option>
              {scenarios.map((s) => <option key={s.id} value={s.id}>{SCENARIO_TYPE_LABEL[s.type] || s.name}</option>)}
            </select>
            <p className="text-[10px] text-gray-500">
              Substitutes the scenario's effect on revenue growth for this project's own Annual
              Revenue Growth assumption.
            </p>
          </div>
        </Panel>
      )}

      {/* CASH FLOW CHART */}
      {metrics && (
        <Panel title="Cumulative Cash Flow" bodyClass="p-2">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={cashFlowChartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="year" tick={{ fontSize: 10, fill: "#6b7280" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: "#6b7280" }} axisLine={false} tickLine={false} />
              <Tooltip formatter={tooltipFormatter((v) => fmtCategoryValue(v, "currency"))} />
              <Bar dataKey="value" >
                {cashFlowChartData.map((d: any, i: number) => <Cell key={i} fill={d.value >= 0 ? "#10b981" : "#ef4444"} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Panel>
      )}

      {/* FORECAST WITH VS WITHOUT INVESTMENT */}
      {forecastComparison && (
        <Panel title="Forecast: With vs Without This Investment (Next Year)">
          <div className="overflow-x-auto">
            <MobileTableCards>
              <table className="w-full min-w-[30rem] text-[11px]">
                <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-3 py-1.5 text-left">KPI</th>
                    <th className="px-3 py-1.5 text-right">Without Investment</th>
                    <th className="px-3 py-1.5 text-right">With Investment</th>
                    <th className="px-3 py-1.5 text-right">Uplift</th>
                  </tr>
                </thead>
                <tbody>
                  {forecastComparison.rows.map((r: any) => (
                    <tr
                      key={r.key}
                      className="border-t border-gray-100 transition-colors hover:bg-gray-50/70"
                    >
                      <td className="px-3 py-1.5 font-semibold text-gray-800">{r.label}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">
                        {fmtCategoryValue(r.withoutInvestment, r.unit)}
                      </td>
                      <td className="px-3 py-1.5 text-right font-bold tabular-nums text-gray-900">
                        {fmtCategoryValue(r.withInvestment, r.unit)}
                      </td>
                      <td
                        className={`px-3 py-1.5 text-right font-semibold tabular-nums ${signedText(r.upliftPercentage)}`}
                      >
                        {r.upliftPercentage != null
                          ? `${r.upliftPercentage > 0 ? "+" : ""}${r.upliftPercentage.toFixed(1)}%`
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </MobileTableCards>
          </div>
        </Panel>
      )}

      {/* ASSUMPTIONS */}
      <Panel title="Assumptions">
        <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3">
          {EDITABLE_ASSUMPTIONS.map((f) => (
            <Field key={f.key} label={f.label}>
              <input
                type="number"
                {...nonNegative}
                value={form[f.key] || ""}
                onChange={(e) => setField(f.key, e.target.value)}
                placeholder="Default"
                className={FIELD_CLASS}
              />
            </Field>
          ))}
        </div>
      </Panel>
    </div>
  );
}
