import { useMemo, useState } from "react";
import { MagnifyingGlassIcon, PaperAirplaneIcon } from "@heroicons/react/24/outline";
import { useAppSelector } from "@/store";
import { useGetCustomersByRestaurantQuery } from "@/store/api/customersApi";
import { useSendBulkWhatsAppMutation } from "@/store/api/whatsappApi";
import { Button, Select, Alert, EmptyState } from "@/design";
import { getCustomerSegment, SEGMENT_LABELS, SEGMENT_STYLES, type CustomerSegment } from "@/utils/customerSegments";
import type { WhatsAppTemplate } from "./TemplatesPanel";

interface Customer {
  id: number;
  name: string;
  phone: string;
  lastVisit: string | null;
  preferredOrderType: "DINE_IN" | "TAKEAWAY" | "DELIVERY" | null;
}

const CATEGORY_OPTIONS: { key: Customer["preferredOrderType"] | "all"; label: string }[] = [
  { key: "all", label: "All Categories" },
  { key: "DINE_IN", label: "Dine-in" },
  { key: "TAKEAWAY", label: "Takeaway" },
  { key: "DELIVERY", label: "Delivery" },
];

const FILTER_SELECT =
  "h-7 border border-gray-200 bg-white px-2 text-[12px] text-gray-700 outline-none focus:border-primary-400";

const SEGMENT_OPTIONS: { key: CustomerSegment | "all"; label: string }[] = [
  { key: "all", label: "All Segments" },
  { key: "active", label: "Active" },
  { key: "at_risk", label: "At Risk" },
  { key: "churned", label: "Churned" },
];

// Bulk multi-select + template send. Customers are fetched restaurant-wide
// (not scoped to the top-nav branch) since a customer isn't tied to one
// branch — the selected branch only tags which branch the resulting
// WhatsAppMessageLog rows are attributed to.
export default function BulkSendPanel({ templates }: { templates: WhatsAppTemplate[] }) {
  const { user } = useAppSelector((s) => s.auth);
  const [sendBulkWhatsApp] = useSendBulkWhatsAppMutation();
  const { selectedBranch } = useAppSelector((s) => s.branch);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<Customer["preferredOrderType"] | "all">("all");
  const [segmentFilter, setSegmentFilter] = useState<CustomerSegment | "all">("all");
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [templateId, setTemplateId] = useState<number | "">("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ total: number; sent: number; failed: number } | null>(null);

  /**
   * The list to pick recipients from. The high limit and excluded bills are the
   * endpoint's defaults now — see customersApi for why this caller wants both.
   */
  const { data: customers = [], isFetching: loading } =
    useGetCustomersByRestaurantQuery(
      { restaurantId: user?.restaurantId as number },
      { skip: !user?.restaurantId },
    );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return customers.filter((c) => {
      // Guarded: a customer row with a null name or phone used to throw here
      // and take the whole panel down.
      const name = String(c.name ?? "").toLowerCase();
      const phone = String(c.phone ?? "");
      if (term && !name.includes(term) && !phone.includes(term)) return false;
      if (categoryFilter !== "all" && c.preferredOrderType !== categoryFilter) return false;
      if (segmentFilter !== "all" && getCustomerSegment(c.lastVisit) !== segmentFilter) return false;
      return true;
    });
  }, [customers, search, categoryFilter, segmentFilter]);

  const allFilteredSelected = filtered.length > 0 && filtered.every((c) => selectedIds.has(c.id));
  const someFilteredSelected = filtered.some((c) => selectedIds.has(c.id));

  /**
   * Recipients that are selected but filtered out of view.
   *
   * Selection is kept across filter changes, which is right — you build a list
   * by picking from one segment and then another. What was wrong is that
   * nothing said so: select fifty Active customers, switch the segment to
   * Churned, and the visible list showed none of them ticked while the button
   * still read "Send to 50 customers". The fifty were real and would have been
   * messaged; they were just off screen. On a control that sends to people at
   * once, a recipient count nobody can see is the one number that must not be
   * implicit.
   */
  const hiddenSelectedCount = selectedIds.size - filtered.filter((c) => selectedIds.has(c.id)).length;

  const toggleOne = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) filtered.forEach((c) => next.delete(c.id));
      else filtered.forEach((c) => next.add(c.id));
      return next;
    });
  };

  const selectedTemplate = templates.find((t) => t.id === templateId) || null;
  const firstSelectedCustomer = customers.find((c) => selectedIds.has(c.id)) || null;
  const previewMessage = selectedTemplate
    ? selectedTemplate.message.replace(/\{\{\s*name\s*\}\}/gi, firstSelectedCustomer?.name || "Customer")
    : null;

  const handleSend = async () => {
    if (!user?.restaurantId || !templateId || selectedIds.size === 0) return;
    setSending(true);
    setError(null);
    setResult(null);
    try {
      // Invalidates the message log, so the Message Log tab shows these sends
      // without the effect that used to refetch on every tab change.
      setResult(
        await sendBulkWhatsApp({
          restaurantId: user.restaurantId,
          body: {
            templateId,
            customerIds: Array.from(selectedIds),
            branchId: selectedBranch?.id ?? null,
          },
        }).unwrap(),
      );
      setSelectedIds(new Set());
    } catch (err: any) {
      setError(err?.message || "Something went wrong while sending.");
    } finally {
      setSending(false);
    }
  };

  if (templates.length === 0) {
    return (
      <EmptyState
        title="Create a template first"
        description="Bulk sending needs at least one message template — switch to the Templates tab to create one."
      />
    );
  }

  return (
    /*
      Full height, with the recipient list taking whatever is left.
      This returned a content-height `space-y-2` stack, so a list of fifteen
      hundred customers scrolled inside a 320px window while the bottom half of
      the screen sat empty.
    */
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {/* Filters sized to their content and kept on one row. The two selects
          were full-width children of a `justify-between` row, so each stretched
          to about 450px for a dropdown that needs 140, and they stacked. */}
      <div className="flex flex-wrap items-center gap-2 border border-gray-200 bg-white px-3 py-1.5">
        <div className="relative w-56">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or phone..."
            className="h-7 w-full border border-gray-200 bg-white pl-7 pr-2 text-[12px] outline-none focus:border-primary-400"
          />
        </div>
        <select
          value={categoryFilter ?? "all"}
          onChange={(e) => setCategoryFilter(e.target.value as any)}
          aria-label="Filter by order type"
          className={FILTER_SELECT}
        >
          {CATEGORY_OPTIONS.map((o) => (
            <option key={o.key ?? "all"} value={o.key ?? "all"}>{o.label}</option>
          ))}
        </select>
        <select
          value={segmentFilter}
          onChange={(e) => setSegmentFilter(e.target.value as any)}
          aria-label="Filter by customer segment"
          className={FILTER_SELECT}
        >
          {SEGMENT_OPTIONS.map((o) => (
            <option key={o.key} value={o.key}>{o.label}</option>
          ))}
        </select>
        <span className="text-[11px] tabular-nums text-gray-500">
          {filtered.length} of {customers.length}
        </span>

        {/* The template and the send sit with the filters rather than under the
            list. Reading order now matches the order of the task — choose a
            template, narrow the list, tick people, send — and the control that
            actually messages anyone is no longer a full list's scroll away from
            the count it acts on. */}
        <label htmlFor="bulk-template" className="ml-auto text-[11px] font-semibold text-gray-600">
          Template
        </label>
        <select
          id="bulk-template"
          value={templateId}
          onChange={(e) => setTemplateId(Number(e.target.value))}
          className={`${FILTER_SELECT} w-52`}
        >
          <option value="">Select a template…</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
        <Button
          size="sm"
          leftIcon={<PaperAirplaneIcon className="h-3.5 w-3.5" />}
          onClick={handleSend}
          loading={sending}
          disabled={!templateId || selectedIds.size === 0}
        >
          Send to {selectedIds.size} customer{selectedIds.size === 1 ? "" : "s"}
        </Button>
      </div>

      {/* Preview and outcome sit directly under the control that produced them. */}
      {previewMessage && (
        <div className="shrink-0 border border-gray-200 bg-white px-3 py-1.5 text-[12px] text-gray-600">
          <span className="mr-2 text-[10px] font-bold uppercase tracking-wide text-gray-400">
            Preview
          </span>
          {previewMessage}
        </div>
      )}
      {error && <Alert variant="danger">{error}</Alert>}
      {result && (
        <Alert variant={result.failed > 0 ? "warning" : "success"}>
          Sent {result.sent} of {result.total} message{result.total === 1 ? "" : "s"}
          {result.failed > 0 ? ` — ${result.failed} failed.` : "."}
        </Alert>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden border border-gray-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 bg-gray-50 px-3 py-1.5">
          <label className="flex items-center gap-2 text-[11px] font-semibold text-gray-600">
            <input
              type="checkbox"
              checked={allFilteredSelected}
              ref={(el) => { if (el) el.indeterminate = !allFilteredSelected && someFilteredSelected; }}
              onChange={toggleSelectAll}
              className="h-3.5 w-3.5 rounded border-gray-300 text-primary-600 focus:ring-primary-400"
            />
            Select all {filtered.length} shown
          </label>
          <span className="flex flex-wrap items-center gap-2">
            {/* The rows carry the segment as a dot, so the key for it lives
                here rather than being repeated fifteen hundred times. */}
            <span className="flex items-center gap-2">
              {(["active", "at_risk", "churned"] as CustomerSegment[]).map((seg) => (
                <span key={seg} className="flex items-center gap-1 text-[10px] text-gray-500">
                  <span className={`h-2 w-2 shrink-0 ${SEGMENT_STYLES[seg].dot}`} aria-hidden="true" />
                  {SEGMENT_LABELS[seg]}
                </span>
              ))}
            </span>
            <span className="text-[11px] font-semibold tabular-nums text-primary-700">
              {selectedIds.size} selected
            </span>
            {hiddenSelectedCount > 0 && (
              <>
                <span className="text-[11px] tabular-nums text-amber-700">
                  {hiddenSelectedCount} hidden by filters
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="border border-gray-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-gray-600 transition hover:bg-gray-50"
                >
                  Clear all
                </button>
              </>
            )}
          </span>
        </div>

        {loading ? (
          <p className="px-3 py-3 text-[11px] text-gray-400">Loading customers…</p>
        ) : filtered.length === 0 ? (
          <p className="px-3 py-3 text-[11px] text-gray-400">No customers match these filters.</p>
        ) : (
          /*
            Columns, not one long list. Each row carries a name, a phone and a
            segment — perhaps 300px of content — so a single column on a wide
            screen put the segment a thousand pixels from the name it describes
            and showed seven people at a time out of fifteen hundred.
          */
          <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-1 gap-x-px overflow-y-auto bg-gray-100 md:grid-cols-2 2xl:grid-cols-3">
            {filtered.map((c) => {
              const segment = getCustomerSegment(c.lastVisit);
              const segStyle = SEGMENT_STYLES[segment];
              return (
                <label
                  key={c.id}
                  className="flex cursor-pointer items-center gap-2 bg-white px-3 py-1.5 transition hover:bg-gray-50"
                  title={`${SEGMENT_LABELS[segment]} · ${c.phone || "no phone"}`}
                >
                  {/* Named explicitly: the wrapping <label> would otherwise
                      hand this checkbox the row's entire text as its accessible
                      name — "Asha Menon 9000000001 Dine-in Active" — which is
                      what a screen reader reads out for every one of several
                      hundred rows. */}
                  <input
                    type="checkbox"
                    aria-label={`Select ${c.name || c.phone || `customer ${c.id}`}`}
                    checked={selectedIds.has(c.id)}
                    onChange={() => toggleOne(c.id)}
                    className="h-3.5 w-3.5 rounded border-gray-300 text-primary-600 focus:ring-primary-400"
                  />
                  {/* The segment leads rather than trails. As a right-aligned
                      chip it sat at the far edge of the row, a long way from the
                      name it describes; as a dot beside the checkbox it reads as
                      part of the person. The full word is in the row's title and
                      in the legend above. `dot` was added to SEGMENT_STYLES when
                      the Customers page moved to this convention — the field
                      exists so this screen could follow without the shared map
                      changing shape. */}
                  <span
                    className={`h-2 w-2 shrink-0 ${segStyle.dot}`}
                    aria-label={SEGMENT_LABELS[segment]}
                    role="img"
                  />
                  <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-gray-800">
                    {c.name || "Unnamed"}
                  </span>
                  <span className="shrink-0 text-[10px] tabular-nums text-gray-400">
                    {c.phone || "—"}
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
}
