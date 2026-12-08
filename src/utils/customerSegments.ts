export type CustomerSegment = "active" | "at_risk" | "churned";

const DAY_MS = 1000 * 60 * 60 * 24;

/**
 * Recency-bucket customer segmentation — Active (visited within 30 days), At
 * Risk (30-90 days), Churned (more than 90 days ago, or never visited at
 * all). Mirrors the Customers page's own Churn Analysis buckets exactly, so
 * every screen that segments customers (Customers page, WhatsApp bulk send)
 * agrees on the same edges — this is the one place those thresholds live.
 */
export function getCustomerSegment(lastVisit: string | null | undefined): CustomerSegment {
  if (!lastVisit) return "churned";
  const days = (Date.now() - new Date(lastVisit).getTime()) / DAY_MS;
  if (days <= 30) return "active";
  if (days <= 90) return "at_risk";
  return "churned";
}

export const SEGMENT_LABELS: Record<CustomerSegment, string> = {
  active: "Active",
  at_risk: "At Risk",
  churned: "Churned",
};

/**
 * The colour each segment is drawn in.
 *
 * `dot` is the dense-dashboard convention — a small solid square beside a
 * coloured label, so a list of thirty customers reads as one table rather than
 * thirty tinted chips. `bg` is the older tinted-fill pair, kept because the
 * WhatsApp bulk-send list still draws its segment as a filled chip; the two
 * describe the same three colours, so a screen can move to `dot` on its own
 * without the other changing appearance. Whichever a caller picks, `text` is
 * the label colour.
 */
export const SEGMENT_STYLES: Record<
  CustomerSegment,
  { bg: string; text: string; dot: string }
> = {
  active: { bg: "bg-emerald-50", text: "text-emerald-700", dot: "bg-emerald-500" },
  at_risk: { bg: "bg-amber-50", text: "text-amber-700", dot: "bg-amber-500" },
  churned: { bg: "bg-red-50", text: "text-red-700", dot: "bg-red-500" },
};
