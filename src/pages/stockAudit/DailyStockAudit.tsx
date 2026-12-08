import { useState, useEffect } from "react";
import { useAppSelector } from "@/store";
import {
  useGetDailyAuditPreviewQuery,
  useSubmitDailyAuditMutation,
} from "@/store/api/operationsApi";
import { formatQty } from "@/utils/units";
import {
  ClipboardDocumentCheckIcon,
  MagnifyingGlassIcon,
  CheckCircleIcon,
  InformationCircleIcon,
  PencilSquareIcon,
} from "@heroicons/react/24/outline";
import { notify } from "@/utils/notify";
import { clampToToday, todayISO } from "@/utils/dates";

/**
 * What a row's variance is, or null when there is nothing to compare against.
 *
 * `expectedClosing` is genuinely nullable — the seeding effect below guards for
 * it — but the arithmetic did not, and `null - 5` is `-5` in JavaScript. A row
 * the server could not compute an expectation for therefore reported a
 * confident "5 under", indistinguishable from a real count that came in over.
 * An absent expectation is not an expectation of zero.
 */
const wastageFor = (ing: any, closingValue: string): number | null => {
  const expected = Number(ing?.expectedClosing);
  const closing = Number(closingValue);
  if (ing?.expectedClosing === null || ing?.expectedClosing === undefined) return null;
  if (!Number.isFinite(expected) || !Number.isFinite(closing)) return null;
  return expected - closing;
};

export default function DailyStockAudit() {
  const { selectedBranch } = useAppSelector((s) => s.branch);
  const { user } = useAppSelector((s) => s.auth);

  // `new Date().toISOString().slice(0, 10)` is the UTC date, which in India is
  // still yesterday until 05:30 — so a closing count filed after midnight, the
  // very shift this page exists for, defaulted to the wrong day. The `max` on
  // the picker below already used todayISO(); only the default did not.
  const [auditDate, setAuditDate] = useState(todayISO());
  const [ingredients, setIngredients] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [search, setSearch] = useState("");
  // closingQty inputs keyed by ingredientId
  const [closingInputs, setClosingInputs] = useState<Record<number, string>>({});
  const [notesInputs, setNotesInputs] = useState<Record<number, string>>({});
  // Rows whose note field the user has opened this session. A row with a note
  // already on it shows the field regardless — see noteOpen.
  const [openNotes, setOpenNotes] = useState<Set<number>>(new Set());

  /**
   * The preview seeds two editable drafts — a closing quantity and a note per
   * ingredient — so the rows are seeded from the query rather than read off it.
   *
   * Re-seeding whenever the payload changes is what the old code did: filing an
   * audit called fetchPreview() again, and changing the date refetched. The
   * submit invalidates StockAudit, so both still happen.
   */
  const { data: preview, isFetching: loading } = useGetDailyAuditPreviewQuery(
    { branchId: selectedBranch?.id as number, date: auditDate },
    { skip: !selectedBranch?.id || !user?.restaurantId },
  );
  const [submitDailyAudit] = useSubmitDailyAuditMutation();

  useEffect(() => {
    if (!preview) return;
    const rows: any[] = Array.isArray(preview) ? preview : [];
    setIngredients(rows);

    // Pre-fill from an already-saved audit if one exists for this date;
    // otherwise default to the calculated Expected value instead of leaving it
    // blank — with 200+ ingredients, typing every single closing qty from
    // scratch isn't realistic. Staff only need to correct the rows where their
    // physical count actually differs; anything left untouched saves as
    // "matched expected, no wastage", which is exactly what a real, uneventful
    // count would show anyway.
    const initClosing: Record<number, string> = {};
    const initNotes: Record<number, string> = {};
    for (const ing of rows) {
      if (ing.closingQty !== null) initClosing[ing.ingredientId] = String(ing.closingQty);
      else if (ing.expectedClosing !== null && ing.expectedClosing !== undefined)
        initClosing[ing.ingredientId] = String(ing.expectedClosing);
      if (ing.notes) initNotes[ing.ingredientId] = ing.notes;
    }
    setClosingInputs(initClosing);
    setNotesInputs(initNotes);
    // "Audit saved successfully" was set on save and never cleared, so it stayed
    // on screen through a date change and sat there over a different day's
    // unsaved figures, claiming they had been filed.
    setSavedOk(false);
  }, [preview]);

  const handleSave = async () => {
    if (!selectedBranch?.id) return;
    const entries = ingredients
      .filter((ing) => closingInputs[ing.ingredientId] !== undefined && closingInputs[ing.ingredientId] !== "")
      .map((ing) => ({
        ingredientId: ing.ingredientId,
        openingQty: ing.openingQty,
        sopConsumed: ing.sopConsumed,
        closingQty: Number(closingInputs[ing.ingredientId]),
        notes: notesInputs[ing.ingredientId] || "",
      }));

    if (entries.length === 0) { notify("Enter at least one closing stock value.", "warning"); return; }

    setSaving(true);
    try {
      await submitDailyAudit({
        branchId: selectedBranch.id,
        date: auditDate,
        entries,
      }).unwrap();
      setSavedOk(true);
      // The preview refetches from the tag; no second call by hand.
    } catch { notify("Failed to save"); }
    setSaving(false);
  };

  // Quantities arrive from the API in the canonical unit (Kg/Litre/Piece);
  // this auto-scales small amounts to grams/ml so they're readable.
  const fmt = (n: number, unit: string) => formatQty(n, unit);

  const filtered = ingredients.filter((ing) =>
    String(ing.name ?? "").toLowerCase().includes(search.toLowerCase()),
  );

  /** A note field is shown once opened, or whenever the row already has one. */
  const noteOpen = (id: number) => openNotes.has(id) || !!notesInputs[id];
  const toggleNote = (id: number) =>
    setOpenNotes((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // Summary
  const filledCount = ingredients.filter(
    (ing) => closingInputs[ing.ingredientId] !== undefined && closingInputs[ing.ingredientId] !== "",
  ).length;
  /**
   * How many rows came out over or under expectation, and what the overage
   * cost.
   *
   * There used to be a "Net Wastage — N units" figure here that summed the
   * variances raw. Ingredients are held in Kg, Litre and Piece, so that added
   * two kilos of rice to three litres of oil to five bread rolls and printed
   * "10 units". The number was not merely imprecise, it was not a quantity of
   * anything. Counts are unit-free and money is the one thing that genuinely
   * adds up across ingredients, so those are what this reports.
   */
  const variance = ingredients.reduce(
    (acc, ing) => {
      const cv = closingInputs[ing.ingredientId];
      if (cv === undefined || cv === "") return acc;
      const wastage = wastageFor(ing, cv);
      if (wastage === null || wastage === 0) return acc;
      if (wastage > 0) {
        acc.over += 1;
        acc.cost += wastage * (Number(ing.pricePerUnit) || 0);
      } else {
        acc.under += 1;
      }
      return acc;
    },
    { over: 0, under: 0, cost: 0 },
  );

  return (
    <main className="flex flex-col overflow-hidden bg-[#f5f6fa]">
      <div className="mx-auto flex h-full w-full flex-col gap-2 overflow-hidden">

        {/* Header */}
        <div className="border border-gray-200 bg-white px-3 py-2.5">
          <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-[#b10000]">
                <ClipboardDocumentCheckIcon className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-[17px] font-bold leading-tight tracking-tight text-gray-900">
                  Daily Stock Audit
                </h1>
                <p className="text-[11px] leading-tight text-gray-500">
                  Enter end-of-day actual stock to calculate wastage
                </p>
              </div>
            </div>

            {/* Counts and money, not tinted chips — and no 8px type, which was
                below the size anything on a dashboard should be. */}
            <div className="flex flex-wrap items-center gap-2">
              {filledCount > 0 && (
                <div className="flex items-center divide-x divide-gray-200 border border-gray-200">
                  <div className="px-2.5 py-1">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Counted</p>
                    <p className="text-[13px] font-bold leading-tight tabular-nums text-gray-900">
                      {filledCount}<span className="text-gray-400">/{ingredients.length}</span>
                    </p>
                  </div>
                  <div className="px-2.5 py-1">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Variances</p>
                    <p className="text-[13px] font-bold leading-tight tabular-nums text-gray-900">
                      <span className={variance.over > 0 ? "text-red-600" : ""}>{variance.over}</span>
                      <span className="text-gray-300"> over · </span>
                      <span className={variance.under > 0 ? "text-blue-600" : ""}>{variance.under}</span>
                      <span className="text-gray-400"> under</span>
                    </p>
                  </div>
                  <div className="px-2.5 py-1">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Wastage Cost</p>
                    <p className="text-[13px] font-bold leading-tight tabular-nums text-gray-900">
                      ₹{variance.cost.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                    </p>
                  </div>
                </div>
              )}
              <input
                type="date"
                value={auditDate}
                max={todayISO()}
                aria-label="Audit date"
                onChange={(e) => setAuditDate(clampToToday(e.target.value))}
                className="h-7 border border-gray-200 bg-white px-2 text-[12px] font-medium tabular-nums text-gray-700 outline-none focus:border-red-400"
              />
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden border border-gray-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 bg-gray-50 px-3 py-1.5">
            <h2 className="text-[11px] font-bold uppercase tracking-wide text-gray-600">
              Ingredients
              <span className="ml-1.5 font-normal normal-case tracking-normal tabular-nums text-gray-400">
                {filtered.length} of {ingredients.length}
              </span>
            </h2>
            <div className="flex items-center gap-2">
              {savedOk && (
                <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600">
                  <CheckCircleIcon className="h-3.5 w-3.5" /> Saved
                </span>
              )}
              <div className="relative">
                <MagnifyingGlassIcon className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                <input
                  placeholder="Search ingredient..."
                  aria-label="Search ingredients"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-7 w-52 border border-gray-200 bg-white pl-7 pr-2 text-[12px] outline-none focus:border-red-400"
                />
              </div>
              {/* Save lives here, not under the list. With 200 ingredients the
                  button at the bottom was a full page of scrolling away from
                  the row you had just corrected. */}
              <button
                onClick={handleSave}
                disabled={saving || filledCount === 0}
                className="shrink-0 bg-[#b10000] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#900000] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "Saving…" : `Save Audit (${filledCount})`}
              </button>
            </div>
          </div>

          {/* Wastage is not a self-evident quantity, so the formula stays — but
              once, here, instead of in a blue banner above the table AND a
              "Column Guide" block below it that said much the same thing. */}
          <p className="border-b border-gray-200 bg-gray-50/60 px-3 py-1 text-[10px] text-gray-500">
            <InformationCircleIcon className="mr-1 inline h-3 w-3 align-[-2px] text-gray-400" />
            Expected = Opening − SOP Used · Wastage = Expected − Actual · a negative
            wastage means less was used than the recipes predicted
          </p>

          {/* Column headers */}
          <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1.4fr_1fr] gap-2 border-b border-gray-200 bg-gray-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-gray-500">
            <span>Ingredient</span>
            <span className="text-right">Opening</span>
            <span className="text-right">SOP Used</span>
            <span className="text-right">Expected</span>
            <span className="text-center">Actual Closing</span>
            <span className="text-right">Wastage</span>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">

          {loading ? (
            <div className="flex h-40 items-center justify-center">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-red-500" />
            </div>
          ) : filtered.length === 0 ? (
            <p className="px-3 py-3 text-[11px] text-gray-400">
              {search
                ? "No ingredients match your search"
                : "No ingredients found for this branch"}
            </p>
          ) : (
            filtered.map((ing) => {
              const cv = closingInputs[ing.ingredientId];
              const hasValue = cv !== undefined && cv !== "";
              // Positive = wastage (used more than expected), negative = under-used.
              // Null when the row has no count yet, or no expectation to compare
              // it against — see wastageFor.
              const wastage = hasValue ? wastageFor(ing, cv) : null;
              const wastagePct = wastage !== null && ing.openingQty > 0
                ? ((wastage / ing.openingQty) * 100).toFixed(1)
                : null;
              const wastageCost = wastage !== null && wastage > 0 && ing.pricePerUnit > 0
                ? wastage * ing.pricePerUnit
                : null;
              const wastageColor =
                wastage === null ? "" :
                wastage < 0 ? "text-blue-600" :
                wastagePct !== null && Number(wastagePct) > 15 ? "text-red-600" :
                wastagePct !== null && Number(wastagePct) > 8 ? "text-amber-600" :
                "text-emerald-600";

              return (
                <div
                  key={ing.ingredientId}
                  className="border-b border-gray-100 px-3 py-1.5 transition last:border-0 hover:bg-gray-50/60"
                >
                  <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1.4fr_1fr] items-center gap-2">
                    {/* Ingredient name */}
                    <div className="flex min-w-0 items-center gap-1.5">
                      {/* A dot, not a tinted row. Every already-audited row was
                          washed emerald, so on a re-opened audit the whole
                          table was green and the tint signalled nothing. */}
                      {ing.auditSaved && (
                        <CheckCircleIcon
                          className="h-3 w-3 shrink-0 text-emerald-600"
                          title="Already saved for this date"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-semibold text-gray-800">{ing.name}</p>
                        <p className="truncate text-[10px] tabular-nums text-gray-400">
                          {ing.unit}{ing.pricePerUnit ? ` · ₹${ing.pricePerUnit}/unit` : ""}
                        </p>
                      </div>
                    </div>
                    {/* Opening */}
                    <p className="text-right text-[12px] tabular-nums text-gray-600">{fmt(ing.openingQty, ing.unit)}</p>
                    {/* SOP consumed */}
                    <p className="text-right text-[12px] tabular-nums text-gray-600">{fmt(ing.sopConsumed, ing.unit)}</p>
                    {/* Expected closing */}
                    <p className="text-right text-[12px] font-semibold tabular-nums text-gray-900">{fmt(ing.expectedClosing, ing.unit)}</p>
                    {/* Actual closing input */}
                    <div className="flex items-center justify-center gap-1">
                      <input
                        type="number"
                        step="0.001"
                        min="0"
                        placeholder="Qty"
                        /* Two hundred inputs all announced as "Qty" gave a
                           screen reader no way to tell which ingredient it was
                           on. */
                        aria-label={`Actual closing stock for ${ing.name} in ${ing.unit}`}
                        value={closingInputs[ing.ingredientId] ?? ""}
                        onKeyDown={(e) => {
                          if (e.key === "-" || e.key === "Minus") e.preventDefault();
                        }}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (v !== "" && Number(v) < 0) return;
                          setClosingInputs((prev) => ({ ...prev, [ing.ingredientId]: v }));
                        }}
                        className={`w-20 border px-2 py-0.5 text-center text-[12px] tabular-nums outline-none transition focus:border-red-400 ${
                          hasValue && wastage !== null && wastage !== 0
                            ? wastage > 0
                              ? "border-red-300"
                              : "border-blue-300"
                            : "border-gray-200"
                        }`}
                      />
                      {/* The note field used to render as a second row under
                          every filled row — and since every row is pre-filled
                          with Expected, that was every row, doubling the height
                          of a 200-row table for a field almost nobody uses. It
                          opens on demand now, and stays open when it has a
                          note. */}
                      <button
                        type="button"
                        onClick={() => toggleNote(ing.ingredientId)}
                        aria-label={`${noteOpen(ing.ingredientId) ? "Hide" : "Add"} note for ${ing.name}`}
                        aria-expanded={noteOpen(ing.ingredientId)}
                        title="Note"
                        className={`shrink-0 text-[11px] leading-none transition ${
                          notesInputs[ing.ingredientId]
                            ? "text-gray-600"
                            : "text-gray-300 hover:text-gray-500"
                        }`}
                      >
                        <PencilSquareIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {/* Wastage */}
                    <div className="text-right">
                      {wastage !== null ? (
                        <>
                          <p className={`text-[12px] font-bold tabular-nums ${wastageColor}`}>
                            {wastage === 0 ? "0" : wastage > 0 ? fmt(wastage, ing.unit) : `${fmt(Math.abs(wastage), ing.unit)} under`}
                          </p>
                          <p className="text-[10px] tabular-nums text-gray-400">
                            {wastagePct !== null && (
                              <span className={wastageColor}>
                                {wastage < 0 ? Math.abs(Number(wastagePct)) : wastagePct}%
                              </span>
                            )}
                            {wastageCost !== null && wastageCost > 0 && (
                              <span> · ₹{wastageCost.toFixed(0)}</span>
                            )}
                          </p>
                        </>
                      ) : (
                        <span className="text-[11px] text-gray-300">—</span>
                      )}
                    </div>
                  </div>
                  {/* Notes row */}
                  {noteOpen(ing.ingredientId) && (
                    <div className="mt-1">
                      <input
                        type="text"
                        placeholder="Notes (optional)"
                        aria-label={`Note for ${ing.name}`}
                        autoFocus={openNotes.has(ing.ingredientId)}
                        value={notesInputs[ing.ingredientId] ?? ""}
                        onChange={(e) =>
                          setNotesInputs((prev) => ({ ...prev, [ing.ingredientId]: e.target.value }))
                        }
                        className="w-full border border-gray-200 bg-white px-2 py-0.5 text-[11px] text-gray-600 placeholder-gray-300 outline-none focus:border-red-300"
                      />
                    </div>
                  )}
                </div>
              );
            })
          )}
          </div>

          {/* The one thing the old "Column Guide" said that the column headers
              and the formula line above do not: why every box is already
              filled in. */}
          <p className="border-t border-gray-200 bg-gray-50/60 px-3 py-1 text-[10px] text-gray-500">
            Actual Closing is pre-filled with Expected — correct only the rows where
            your physical count differs. Anything left untouched files as "matched
            expected, no wastage".
          </p>
        </div>

      </div>
    </main>
  );
}
