import { useMemo, useState } from "react";
import { AcademicCapIcon } from "@heroicons/react/24/outline";
import { Alert } from "@/design";
import { Panel, SkeletonRows, Tally } from "@/components/common/dashboardUi";
import { PROFICIENCY_LABELS } from "./laborCategories";
import { useLaborQuery, useLaborScope } from "./useLaborApi";
import MobileTableCards from "@/components/common/MobileTableCards";
import { nonNegative } from "@/utils/numberInput";

// Who can work where, and how fast. This is what turns "how many people do I
// need?" into "who should stand where?" — a 4.5-FTE grill gap plus a 1.8-FTE
// pass gap doesn't mean 7 bodies if some of them can cover both.

/**
 * Proficiency has no colour in laborCategories.ts — it has labels only — so the
 * ramp lives here rather than being invented in the shared vocabulary.
 *
 * It colours the figure, never a cell fill: a matrix of staff × stations is the
 * one table where tinting every cell turns the screen into a quilt and nothing
 * reads. And it is a ramp, not a verdict palette — a trainee is a stage, not a
 * fault, so 1 is quiet grey rather than red.
 */
const PROFICIENCY_TEXT: Record<number, string> = {
  1: "text-gray-500",
  2: "text-amber-700",
  3: "text-blue-700",
  4: "text-emerald-700",
  5: "text-emerald-800",
};

const TH = "whitespace-nowrap px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wide text-gray-500";
const TH_NUM = `${TH} text-right`;

interface SkillRow {
  userId: number;
  name: string;
  role: string;
  shift: string | null;
  stations: Record<number, { proficiency: number; speedFactor: number }>;
  stationCount: number;
}

interface SkillResponse {
  stations: { stationId: number; code: string; name: string }[];
  rows: SkillRow[];
  staffWithNoSkills: number;
}

export default function SkillMatrixTab() {
  const { restaurantId, branchId, request } = useLaborScope();
  const path = restaurantId && branchId ? `/${restaurantId}/${branchId}/skills` : null;
  const { data, loading, error, reload } = useLaborQuery<SkillResponse>(path);

  const [busyCell, setBusyCell] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const stations = data?.stations || [];
  const rows = data?.rows || [];

  const cellKey = (userId: number, stationId: number) => `${userId}:${stationId}`;

  const setProficiency = async (row: SkillRow, stationId: number, value: string) => {
    const key = cellKey(row.userId, stationId);
    setBusyCell(key);
    setActionError(null);
    try {
      if (value === "") {
        // Absence of a row is the only way to record "cannot work here" — see
        // StaffStationSkill.proficiency's comment on why a stored 0 isn't used.
        await request(`/skills/${row.userId}/${stationId}`, { method: "DELETE" });
      } else {
        await request("/skills", {
          method: "POST",
          body: JSON.stringify({
            userId: row.userId,
            stationId,
            proficiency: Number(value),
            speedFactor: row.stations[stationId]?.speedFactor ?? 1,
          }),
        });
      }
      reload();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setBusyCell(null);
    }
  };

  const setSpeed = async (row: SkillRow, stationId: number, value: string) => {
    const existing = row.stations[stationId];
    if (!existing) return; // no capability recorded yet — set proficiency first
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0.25 || parsed > 3) {
      setActionError("Speed must be between 0.25 and 3 (1 = exactly the standard time).");
      return;
    }
    const key = cellKey(row.userId, stationId);
    setBusyCell(key);
    setActionError(null);
    try {
      await request("/skills", {
        method: "POST",
        body: JSON.stringify({
          userId: row.userId,
          stationId,
          proficiency: existing.proficiency,
          speedFactor: parsed,
        }),
      });
      reload();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setBusyCell(null);
    }
  };

  // Depends on `data` rather than the derived `stations`/`rows` locals: those are
  // `data?.x || []` expressions that produce a fresh array identity every render,
  // which would defeat the memo entirely.
  const coverage = useMemo(
    () =>
      (data?.stations || []).map((s) => ({
        ...s,
        count: (data?.rows || []).filter((r) => r.stations[s.stationId]).length,
      })),
    [data],
  );

  return (
    <div className="space-y-2">
      {actionError && (
        <Alert variant="danger" title="Could not save" onDismiss={() => setActionError(null)}>
          {actionError}
        </Alert>
      )}
      {error && <Alert variant="danger" title="Could not load the skill matrix">{error}</Alert>}

      {!loading && stations.length === 0 && (
        <Alert variant="warning" title="No stations yet">
          Create kitchen stations first — skills are recorded per station.
        </Alert>
      )}

      {!loading && stations.length > 0 && coverage.some((c) => c.count === 0) && (
        <Alert variant="warning" title="Some stations have nobody trained">
          {coverage
            .filter((c) => c.count === 0)
            .map((c) => c.name)
            .join(", ")}{" "}
          — any workload there will show as an untrainable shortfall until someone is marked able to work it.
        </Alert>
      )}

      <Panel
        title="Staff Skill Matrix"
        icon={AcademicCapIcon}
        trailing={rows.length > 0 ? <Tally>{rows.length} staff</Tally> : undefined}
      >
        {/* The tab's <h3> is gone — the panel header is the heading — but the
            blank-means-can't-work rule is not obvious from the controls, so the
            sentence stays as a line of the panel. */}
        <p className="border-b border-gray-100 px-3 py-1.5 text-[11px] text-gray-500">
          Set a proficiency for every station a person can work. Blank means they can't work it — the staffing
          plan will never assign them there, and a station nobody covers is reported as a training gap rather
          than a hiring one.
        </p>

        {loading && <SkeletonRows count={6} />}

        {!loading && stations.length > 0 && (
          <div className="max-h-[540px] overflow-auto">
            <MobileTableCards>
              <table className="min-w-full text-[12px]">
                <thead className="sticky top-0 z-10 bg-gray-50">
                  <tr className="border-b border-gray-200">
                    <th className={`${TH} sticky left-0 z-20 bg-gray-50`}>Staff</th>
                    {stations.map((s) => (
                      <th key={s.stationId} className={TH}>
                        {s.name}
                      </th>
                    ))}
                    <th className={TH_NUM}>Stations</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={stations.length + 2} className="px-3 py-3 text-[11px] text-gray-400">
                        No active staff at this branch.
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => (
                      <tr key={row.userId}>
                        <td className="sticky left-0 z-10 bg-white px-3 py-1.5">
                          <p className="font-semibold text-gray-900">{row.name}</p>
                          <p className="text-[10px] text-gray-400">
                            {row.role}
                            {row.shift ? ` · ${row.shift}` : ""}
                          </p>
                        </td>
                        {stations.map((s) => {
                          const cell = row.stations[s.stationId];
                          const key = cellKey(row.userId, s.stationId);
                          const busy = busyCell === key;
                          return (
                            <td key={s.stationId} className={`px-3 py-1.5 ${busy ? "opacity-50" : ""}`}>
                              {/* The level shows in the select's own text colour.
                                  A separate dot beside it would repeat what the
                                  control already says, and a tinted cell would
                                  turn a staff × station grid into a quilt. */}
                              <select
                                value={cell ? String(cell.proficiency) : ""}
                                disabled={busy}
                                onChange={(e) => setProficiency(row, s.stationId, e.target.value)}
                                className={`h-7 w-28 border border-gray-200 bg-white px-2 text-[11px] font-semibold outline-none focus:border-[#b10000] ${
                                  cell ? PROFICIENCY_TEXT[cell.proficiency] || "text-gray-700" : "text-gray-400"
                                }`}
                                aria-label={`${row.name} proficiency at ${s.name}`}
                              >
                                <option value="">can't work</option>
                                {[1, 2, 3, 4, 5].map((p) => (
                                  <option key={p} value={p}>
                                    {p} · {PROFICIENCY_LABELS[p]}
                                  </option>
                                ))}
                              </select>
                              {cell && (
                                <input
                                  type="number" {...nonNegative}
                                  min={0.25}
                                  max={3}
                                  step={0.05}
                                  defaultValue={cell.speedFactor}
                                  disabled={busy}
                                  onBlur={(e) => {
                                    if (Number(e.target.value) === cell.speedFactor) return;
                                    setSpeed(row, s.stationId, e.target.value);
                                  }}
                                  className="mt-0.5 h-6 w-28 border border-gray-200 bg-white px-2 text-right text-[10px] tabular-nums outline-none focus:border-[#b10000]"
                                  aria-label={`${row.name} speed factor at ${s.name}`}
                                  title="Speed vs. the standard time — 1.1 is 10% faster"
                                />
                              )}
                            </td>
                          );
                        })}
                        <td className="px-3 py-1.5 text-right tabular-nums">
                          <span className={row.stationCount > 0 ? "font-bold text-gray-900" : "text-amber-600"}>
                            {row.stationCount || "none"}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </MobileTableCards>
          </div>
        )}
      </Panel>

      <Alert variant="info" title="How proficiency and speed are used">
        They do different jobs and are never multiplied together. <strong>Proficiency</strong> decides
        eligibility and who gets picked first when several people could cover a station.{" "}
        <strong>Speed</strong> scales how much of a requirement their time actually covers — a 1.1 closes a
        1.0-FTE gap with 0.91 of their shift. Speed stays yours to set: nothing in the POS records which cook
        prepared which item, so the app cannot honestly measure an individual's pace.
      </Alert>
    </div>
  );
}
