import { statusOf } from "./executiveCategories";
import { AlertIcon, TrendIcon } from "@/utils/kpiDisplay";
import { trendStyle } from "@/utils/kpiStyles";

const ALERT_TONE: Record<string, { rail: string; text: string }> = {
  critical: { rail: "bg-red-600", text: "text-red-700" },
  warning: { rail: "bg-amber-500", text: "text-amber-700" },
  info: { rail: "bg-blue-600", text: "text-blue-700" },
};

/** One alert as a row on a white ground — the message, its impact, and the action to take. */
export function AlertRow({ alert }: { alert: any }) {
  const tone = ALERT_TONE[alert.severity] || ALERT_TONE.info;

  return (
    <div className="flex gap-2.5 px-3 py-2 transition-colors hover:bg-gray-50/70">
      <span className={`w-0.5 shrink-0 ${tone.rail}`} aria-hidden />
      <span className={`mt-px shrink-0 ${tone.text}`}>
        <AlertIcon severity={alert.severity} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-semibold text-gray-900">{alert.message}</p>
        <p className="mt-0.5 text-[11px] text-gray-600">{alert.impact}</p>
        <p className={`mt-0.5 text-[11px] font-semibold ${tone.text}`}>
          → {alert.recommendedAction}
        </p>
      </div>
    </div>
  );
}

/** Status as a dot plus a word — the pill-with-tinted-background this replaces read as a button. */
export function StatusLabel({ status }: { status: string }) {
  const style = statusOf(status);
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold capitalize ${style.text}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} />
      {String(status).replace("-", " ")}
    </span>
  );
}

/**
 * Direction arrow plus the signed variance, coloured by whether the move is
 * good for this KPI. Not every endpoint returns a variance (scorecards do not),
 * so the arrow stands alone rather than trailing an em dash.
 */
export function TrendDelta({
  direction,
  higherIsBetter,
  variancePercentage,
}: {
  direction: string | null;
  higherIsBetter: boolean;
  variancePercentage?: number | null;
}) {
  const hasVariance = typeof variancePercentage === "number" && Number.isFinite(variancePercentage);

  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums ${trendStyle(direction, higherIsBetter)}`}
    >
      <TrendIcon direction={direction} />
      {hasVariance && `${variancePercentage > 0 ? "+" : ""}${variancePercentage.toFixed(1)}%`}
    </span>
  );
}
