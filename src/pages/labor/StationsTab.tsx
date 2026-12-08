import { useMemo, useState } from "react";
import { PlusIcon, TrashIcon, Squares2X2Icon, WrenchScrewdriverIcon } from "@heroicons/react/24/outline";
import { Alert, Button, Dialog, FormField } from "@/design";
import { useGetEquipmentQuery } from "@/store/api/operationsApi";
import { EmptyState, Panel, SkeletonRows, Tally } from "@/components/common/dashboardUi";
import { useLaborQuery, useLaborScope } from "./useLaborApi";
import MobileTableCards from "@/components/common/MobileTableCards";
import { confirmAction } from "@/utils/confirmAction";
import { nonNegative } from "@/utils/numberInput";

// Station setup: the stations themselves, their productive-time factor, their
// throughput ceiling, and which equipment feeds each one. This is the table
// everything else on the page depends on — with no stations there is no
// workload model, only an order count.

/**
 * Control styling, local on purpose.
 *
 * @/design's <Input> is h-10/14px and <Button size="sm"> is h-8 with a shadow —
 * a third taller than the panel headers and table rows they sit in here. A
 * className cannot shrink them either: Tailwind emits `.h-10` after `.h-7`, so
 * the taller rule wins wherever both are present on one element. The dense
 * pages (menuManagement's tabs) style native controls directly for the same
 * reason, and these match them.
 *
 * FIELD carries no width for the same ordering reason: `.w-full` is emitted
 * after every numeric width, so a `w-24` appended to it would be ignored.
 */
const FIELD =
  "h-7 border border-gray-200 bg-white px-2 text-[12px] text-gray-900 outline-none focus:border-[#b10000] disabled:opacity-50";
const FIELD_FULL = `${FIELD} w-full`;
const HEAD_BTN =
  "flex items-center gap-1 border border-gray-200 px-2 py-1 text-[11px] font-semibold text-gray-700 transition hover:bg-gray-50 disabled:opacity-40";
const HEAD_BTN_PRIMARY =
  "flex items-center gap-1 bg-[#b10000] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#950000] disabled:opacity-40";
const TH = "whitespace-nowrap px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wide text-gray-500";
// A figure and the word above it must line up on the same edge, or the column
// stops reading as a column — so the header carries the alignment too.
const TH_NUM = `${TH} text-right`;

interface Station {
  stationId: number;
  code: string;
  name: string;
  utilizationFactor: number | null;
  capacityPerHour: number | null;
  equipmentItemsPerHour: number | null;
  equipmentCount: number;
  standardsCount: number;
  skilledStaffCount: number;
  sortOrder: number;
  isActive: boolean;
}

interface EquipmentRow {
  id: number;
  name: string;
  category: string | null;
  itemsPerHour: number | null;
  stationId: number | null;
  isActive: boolean;
}

const emptyForm = { name: "", code: "", utilizationFactor: "", capacityPerHour: "", sortOrder: "", isActive: "active" };

export default function StationsTab() {
  const { restaurantId, branchId, request } = useLaborScope();

  const stationsPath = restaurantId && branchId ? `/${restaurantId}/${branchId}/stations?includeInactive=true` : null;
  const { data: stations, loading, error, reload } = useLaborQuery<Station[]>(stationsPath);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Station | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Equipment belongs to its own module, so the LIST comes from /api/equipment
  // directly; only the station link and items/hour rate are written through the
  // labor namespace (assignEquipmentToStationService, which enforces that a unit
  // and its station are at the same branch).
  //
  // Two pieces of hand-built machinery went with this: a `cancelled` flag so a
  // slow earlier response could not land after a newer one, and a nonce bumped
  // after each write to force a reload. The cache covers both.
  const equipmentQ = useGetEquipmentQuery(
    { restaurantId: restaurantId as number, branchId: branchId as number },
    { skip: !restaurantId || !branchId },
  );
  // null while it has not loaded, which the render below distinguishes from
  // an empty list — preserved rather than collapsed to [].
  const equipment = (equipmentQ.data ?? null) as EquipmentRow[] | null;
  const equipmentError = equipmentQ.isError
    ? (equipmentQ.error as any)?.data?.message || "Could not load equipment"
    : null;

  const updateEquipmentLink = async (
    row: EquipmentRow,
    patch: { stationId?: number | null; itemsPerHour?: number | null },
  ) => {
    setBusy(true);
    setActionError(null);
    try {
      await request(`/equipment/${row.id}/station`, {
        method: "PUT",
        body: JSON.stringify({
          stationId: patch.stationId !== undefined ? patch.stationId : row.stationId,
          itemsPerHour: patch.itemsPerHour !== undefined ? patch.itemsPerHour : row.itemsPerHour,
        }),
      });
      // Both the equipment list and the station rollups refresh from the tags
      // writeLabor invalidates; the nonce and the manual reload are gone.
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setActionError(null);
    setDialogOpen(true);
  };

  const openEdit = (station: Station) => {
    setEditing(station);
    setForm({
      name: station.name,
      code: station.code,
      utilizationFactor: station.utilizationFactor != null ? String(station.utilizationFactor) : "",
      capacityPerHour: station.capacityPerHour != null ? String(station.capacityPerHour) : "",
      sortOrder: String(station.sortOrder),
      isActive: station.isActive ? "active" : "inactive",
    });
    setActionError(null);
    setDialogOpen(true);
  };

  const save = async () => {
    setBusy(true);
    setActionError(null);
    try {
      const payload: Record<string, unknown> = {
        name: form.name,
        utilizationFactor: form.utilizationFactor === "" ? null : Number(form.utilizationFactor),
        capacityPerHour: form.capacityPerHour === "" ? null : Number(form.capacityPerHour),
        sortOrder: form.sortOrder === "" ? 0 : Number(form.sortOrder),
      };
      if (editing) {
        // Status travels with the rest of the draft. It used to PUT the moment
        // the select changed, while every other field here waited for this
        // button — so flipping a station inactive and then pressing Cancel had
        // already done it, with nothing on screen saying so.
        payload.isActive = form.isActive === "active";
        await request(`/stations/${editing.stationId}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        // code is only settable at creation — see updateStationService's comment
        // on why renaming a code would orphan labor standards.
        await request("/stations", {
          method: "POST",
          body: JSON.stringify({ ...payload, branchId, code: form.code || form.name }),
        });
      }
      setDialogOpen(false);
      reload();
      setNotice(editing ? "Station updated." : "Station created.");
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (station: Station) => {
    const consequences = [
      station.standardsCount > 0 ? `${station.standardsCount} labor standard(s) will be deleted.` : null,
      station.skilledStaffCount > 0 ? `${station.skilledStaffCount} staff skill entr(ies) will be deleted.` : null,
      station.equipmentCount > 0
        ? `${station.equipmentCount} equipment item(s) will be unassigned (the equipment itself is kept).`
        : null,
    ].filter((line): line is string => line !== null);

    const confirmed = await confirmAction({
      title: `Delete "${station.name}"?`,
      // A real list, not newline-joined text: the dialog renders markup, where
      // "\n" collapses to a space and would run these into one long sentence.
      message: consequences.length ? (
        <ul className="list-disc space-y-1 pl-4">
          {consequences.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : (
        "This cannot be undone."
      ),
      confirmLabel: "Delete",
    });
    if (!confirmed) return;

    setBusy(true);
    setActionError(null);
    try {
      const result = await request(`/stations/${station.stationId}`, { method: "DELETE" });
      reload();
      setNotice(
        `Deleted ${station.name} — removed ${result.removedStandards} standard(s), ${result.removedSkills} skill(s); ${result.unassignedEquipment} equipment item(s) unassigned.`,
      );
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const seed = async () => {
    setBusy(true);
    setActionError(null);
    try {
      const result = await request("/stations/seed", { method: "POST", body: JSON.stringify({ branchId }) });
      reload();
      setNotice(
        result.created > 0
          ? `Added ${result.created} starter station(s). Rename or delete any that don't match your kitchen, then set each one's throughput.`
          : "All starter stations already exist at this branch.",
      );
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const totalStandards = useMemo(
    () => (stations || []).reduce((s, x) => s + x.standardsCount, 0),
    [stations],
  );

  return (
    <div className="space-y-2">
      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {actionError && (
        <Alert variant="danger" title="Action failed" onDismiss={() => setActionError(null)}>
          {actionError}
        </Alert>
      )}
      {error && <Alert variant="danger" title="Could not load stations">{error}</Alert>}

      <Panel
        title="Kitchen Stations"
        icon={Squares2X2Icon}
        trailing={
          <div className="flex items-center gap-1.5">
            {stations && stations.length > 0 && <Tally>{stations.length}</Tally>}
            <button type="button" onClick={seed} disabled={busy} className={HEAD_BTN}>
              Add starter stations
            </button>
            <button type="button" onClick={openCreate} disabled={busy} className={HEAD_BTN_PRIMARY}>
              <PlusIcon className="h-3 w-3" aria-hidden="true" /> New station
            </button>
          </div>
        }
      >
        {/* The tab's own <h3> is gone — the panel header is the heading now —
            but this sentence is the only place that says why stations exist at
            all, so it stays as a line of the panel rather than a title block. */}
        <p className="border-b border-gray-100 px-3 py-1.5 text-[11px] text-gray-500">
          A station is a place where work happens — grill, fryer, tandoor, the pass. Splitting workload by
          station is what lets the plan tell an equipment ceiling apart from a staffing shortage.
        </p>

        {loading && <SkeletonRows count={4} />}

        {!loading && stations && stations.length === 0 && (
          <EmptyState title={'No stations yet. "Add starter stations" creates a common set (prep, grill, fryer, curry, tandoor, pass) you can then rename or delete. Nothing is created automatically — a guessed layout would make every labor standard entered against it wrong.'} />
        )}

        {!loading && stations && stations.length > 0 && (
          <div className="overflow-x-auto">
            <MobileTableCards>
              <table className="min-w-full text-[12px]">
                <thead className="bg-gray-50">
                  <tr className="border-b border-gray-200">
                    <th className={TH}>Station</th>
                    <th className={TH}>Code</th>
                    <th className={TH_NUM}>Productive time</th>
                    <th className={TH_NUM}>Throughput ceiling</th>
                    <th className={TH_NUM}>Equipment</th>
                    <th className={TH_NUM}>Standards</th>
                    <th className={TH_NUM}>Trained staff</th>
                    <th className={TH} />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {stations.map((s) => (
                    <tr key={s.stationId}>
                      <td className="px-3 py-1.5">
                        <span className="flex items-center gap-1.5">
                          {/* Inactive used to wash the whole row out with a tint and
                              60% opacity — a row of unreadable figures to say one
                              thing. A dot says it at the start of the row and leaves
                              the numbers legible. */}
                          <span
                            className={`h-2 w-2 shrink-0 ${s.isActive ? "bg-emerald-500" : "bg-gray-300"}`}
                            aria-hidden="true"
                          />
                          <button
                            type="button"
                            onClick={() => openEdit(s)}
                            className="text-left font-semibold text-gray-900 hover:text-[#b10000]"
                          >
                            {s.name}
                          </button>
                          {!s.isActive && <span className="text-[10px] text-gray-400">(inactive)</span>}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 font-mono text-[11px] text-gray-500">{s.code}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-700">
                        {s.utilizationFactor != null ? (
                          <>
                            {Math.round(s.utilizationFactor * 100)}%
                            <span className="ml-1 text-[10px] text-gray-400">
                              ({Math.round(s.utilizationFactor * 60)} min/hr)
                            </span>
                          </>
                        ) : (
                          <span className="text-[10px] text-gray-400">branch default</span>
                        )}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums">
                        {s.capacityPerHour != null ? (
                          <span className="font-semibold text-gray-900">{s.capacityPerHour}/hr</span>
                        ) : s.equipmentItemsPerHour != null ? (
                          <>
                            <span className="font-semibold text-gray-900">{s.equipmentItemsPerHour}/hr</span>
                            <span className="ml-1 text-[10px] text-gray-400">from equipment</span>
                          </>
                        ) : (
                          <span className="text-[10px] text-amber-600">not set — no bottleneck detection</span>
                        )}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-500">
                        {s.equipmentCount || "—"}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums">
                        <span className={s.standardsCount > 0 ? "text-gray-700" : "text-amber-600"}>
                          {s.standardsCount || "none"}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums">
                        <span className={s.skilledStaffCount > 0 ? "text-gray-700" : "text-amber-600"}>
                          {s.skilledStaffCount || "none"}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => remove(s)}
                          disabled={busy}
                          className="p-1 text-gray-400 transition hover:text-red-600 disabled:opacity-40"
                          aria-label={`Delete ${s.name}`}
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

      {!loading && stations && stations.length > 0 && totalStandards === 0 && (
        <Alert variant="warning" title="No labor standards yet">
          Stations exist but no menu item has per-station minutes, so every station will show zero workload.
          Enter them on the Labor Standards tab — or use its "split prep time" helper to get a first draft from
          the prep times already on your menu items.
        </Alert>
      )}

      <Alert variant="info" title="Setting a throughput ceiling">
        A ceiling is how many items the station can produce per hour at full tilt, regardless of headcount —
        one oven doesn't bake faster with two people at it. Leave it blank if you don't know it: blank means
        "no assessment", which is safer than a guess that would flag false bottlenecks. Setting an items/hour
        rate per machine below is the other way to get one: a station with no ceiling of its own sums its
        equipment's rates.
      </Alert>

      {/* EQUIPMENT → STATION */}
      {equipmentError && (
        <Alert variant="warning" title="Could not load equipment">
          {equipmentError}
        </Alert>
      )}

      <Panel
        title="Equipment Throughput"
        icon={WrenchScrewdriverIcon}
        trailing={equipment && equipment.length > 0 ? <Tally>{equipment.filter((e) => e.isActive).length}</Tally> : undefined}
      >
        <p className="border-b border-gray-100 px-3 py-1.5 text-[11px] text-gray-500">
          Assign each machine to the station it feeds and record how many items it sustains per hour. This is a
          rate, not a batch size — an oven that fits 6 pizzas and takes 12 minutes a batch sustains 30/hour, not
          6.
        </p>

        {equipment && equipment.length === 0 && (
          <EmptyState title="No equipment recorded for this branch yet — add it on the Equipment page first." />
        )}

        {equipment && equipment.length > 0 && (
          <div className="overflow-x-auto">
            <MobileTableCards>
              <table className="min-w-full text-[12px]">
                <thead className="bg-gray-50">
                  <tr className="border-b border-gray-200">
                    <th className={TH}>Equipment</th>
                    <th className={TH}>Category</th>
                    <th className={TH}>Station</th>
                    <th className={TH_NUM}>Sustained items/hr</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {equipment
                    .filter((e) => e.isActive)
                    .map((e) => (
                      <tr key={e.id}>
                        <td className="px-3 py-1.5 font-semibold text-gray-900">{e.name}</td>
                        <td className="px-3 py-1.5 text-gray-500">{e.category || "—"}</td>
                        <td className="px-3 py-1.5">
                          <select
                            value={e.stationId ?? ""}
                            disabled={busy}
                            onChange={(ev) =>
                              updateEquipmentLink(e, {
                                stationId: ev.target.value === "" ? null : Number(ev.target.value),
                              })
                            }
                            className={`${FIELD} w-40`}
                            aria-label={`Station for ${e.name}`}
                          >
                            <option value="">Not assigned</option>
                            {(stations || [])
                              .filter((s) => s.isActive)
                              .map((s) => (
                                <option key={s.stationId} value={s.stationId}>
                                  {s.name}
                                </option>
                              ))}
                          </select>
                        </td>
                        <td className="px-3 py-1.5 text-right">
                          <input
                            type="number" {...nonNegative}
                            min={0}
                            step={1}
                            defaultValue={e.itemsPerHour ?? ""}
                            disabled={busy}
                            onBlur={(ev) => {
                              const raw = ev.target.value;
                              const next = raw === "" ? null : Number(raw);
                              if (next === (e.itemsPerHour ?? null)) return;
                              updateEquipmentLink(e, { itemsPerHour: next });
                            }}
                            placeholder="not set"
                            className={`${FIELD} w-24 text-right tabular-nums`}
                            aria-label={`Items per hour for ${e.name}`}
                          />
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </MobileTableCards>
          </div>
        )}
      </Panel>

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editing ? `Edit ${editing.name}` : "New kitchen station"}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={save} loading={busy} disabled={!form.name.trim()}>
              {editing ? "Save changes" : "Create station"}
            </Button>
          </>
        }
      >
        {/* FormField still wraps each control: it is what pairs the label's
            htmlFor with the control's id. Only the control itself is native, so
            the field heights match the tables behind the dialog. */}
        <div className="space-y-2">
          {actionError && <Alert variant="danger">{actionError}</Alert>}
          <FormField label="Station name" required>
            <input
              className={FIELD_FULL}
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Tandoor"
            />
          </FormField>
          {!editing && (
            <FormField
              label="Code"
              helperText="Uppercase key used to match labor standards. Leave blank to derive it from the name. Cannot be changed later."
            >
              <input
                className={FIELD_FULL}
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                placeholder="TANDOOR"
              />
            </FormField>
          )}
          <FormField
            label="Productive time factor"
            helperText="Fraction of the hour a person here is actually producing food. Blank inherits the branch default. 0.75 = 45 min/hr."
          >
            <input
              className={`${FIELD_FULL} tabular-nums`}
              type="number" {...nonNegative}
              min={0.1}
              max={1}
              step={0.05}
              value={form.utilizationFactor}
              onChange={(e) => setForm((f) => ({ ...f, utilizationFactor: e.target.value }))}
              placeholder="branch default"
            />
          </FormField>
          <FormField
            label="Throughput ceiling (items/hr)"
            helperText="Physical output limit of the station itself. Blank = derive from linked equipment, or make no assessment."
          >
            <input
              className={`${FIELD_FULL} tabular-nums`}
              type="number" {...nonNegative}
              min={1}
              step={1}
              value={form.capacityPerHour}
              onChange={(e) => setForm((f) => ({ ...f, capacityPerHour: e.target.value }))}
              placeholder="not set"
            />
          </FormField>
          <FormField label="Display order" helperText="Lower numbers appear first.">
            <input
              className={`${FIELD_FULL} tabular-nums`}
              type="number" {...nonNegative}
              min={0}
              step={1}
              value={form.sortOrder}
              onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))}
              placeholder="0"
            />
          </FormField>
          {editing && (
            <FormField label="Status">
              <select
                className={FIELD_FULL}
                value={form.isActive}
                onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.value }))}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive (excluded from plans)</option>
              </select>
            </FormField>
          )}
        </div>
      </Dialog>
    </div>
  );
}
