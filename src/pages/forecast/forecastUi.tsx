import { confidenceOf, fmtSignedPercentage, MODEL_OPTIONS } from "./forecastCategories";
import { AlertIcon, TrendIcon } from "@/utils/kpiDisplay";
import { trendStyle } from "@/utils/kpiStyles";

const ALERT_TONE: Record<string, { rail: string; text: string }> = {
  critical: { rail: "bg-red-600", text: "text-red-700" },
  warning: { rail: "bg-amber-500", text: "text-amber-700" },
  info: { rail: "bg-blue-600", text: "text-blue-700" },
};

/** Confidence as a dot plus a word — used inline in tables and in the forecast header. */
export function ConfidenceLabel({ confidence }: { confidence: string | undefined }) {
  const style = confidenceOf(confidence);
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold capitalize ${style.text}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} />
      {confidence ?? "—"}
    </span>
  );
}

/**
 * The one-line provenance strip every forecast tab shows: how confident the
 * model is, which model produced it, and how much history it had. It answers
 * "should I trust this number", which on a forecast screen is the first
 * question, so it sits above the figures rather than beside a filter.
 */
export function ForecastProvenance({
  confidence,
  modelUsed,
  historicalPeriodsUsed,
  reasons = [],
}: {
  confidence: string | undefined;
  modelUsed?: string;
  historicalPeriodsUsed?: number;
  reasons?: string[];
}) {
  const modelLabel = MODEL_OPTIONS.find((m) => m.key === modelUsed)?.label || modelUsed;

  return (
    <div className="border border-gray-200 bg-white">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
        <ConfidenceLabel confidence={confidence} />
        <span className="text-[11px] text-gray-400">confidence</span>
        {modelLabel && (
          <>
            <span className="text-gray-300">·</span>
            <span className="text-[11px] text-gray-600">{modelLabel}</span>
          </>
        )}
        {historicalPeriodsUsed != null && (
          <>
            <span className="text-gray-300">·</span>
            <span className="text-[11px] text-gray-600">
              {historicalPeriodsUsed} period{historicalPeriodsUsed === 1 ? "" : "s"} of history
            </span>
          </>
        )}
      </div>

      {reasons.length > 0 && (
        <ul className="divide-y divide-gray-100 border-t border-gray-100">
          {reasons.map((r, i) => (
            <li key={i} className="px-3 py-1 text-[11px] leading-relaxed text-gray-500">
              {r}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One forecast alert as a row on a white ground. */
export function AlertRow({ alert }: { alert: any }) {
  const tone = ALERT_TONE[alert.severity] || ALERT_TONE.info;

  return (
    <div className="flex items-start gap-2.5 px-3 py-2">
      <span className={`w-0.5 shrink-0 self-stretch ${tone.rail}`} aria-hidden />
      <span className={`mt-px shrink-0 ${tone.text}`}>
        <AlertIcon severity={alert.severity} />
      </span>
      <p className="min-w-0 flex-1 text-[11px] leading-relaxed text-gray-800">{alert.message}</p>
    </div>
  );
}

/** Direction arrow plus the signed variance, coloured by whether the move is good for this KPI. */
export function VarianceDelta({
  direction,
  higherIsBetter,
  variancePercentage,
}: {
  direction: string | null;
  higherIsBetter: boolean;
  variancePercentage: number | null | undefined;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums ${trendStyle(direction, higherIsBetter)}`}
    >
      <TrendIcon direction={direction} />
      {fmtSignedPercentage(variancePercentage)}
    </span>
  );
}

/**
 * A variance rendered as a bar either side of a centre line, so a column of
 * KPIs can be compared at a glance. Clamped at ±50% — beyond that the exact
 * length stops mattering and the number beside it carries the detail.
 */
export function VarianceBar({ variancePercentage }: { variancePercentage: number | null | undefined }) {
  if (variancePercentage == null) return <div className="h-1.5" />;

  const magnitude = Math.min(Math.abs(variancePercentage), 50) / 50;
  const positive = variancePercentage >= 0;

  return (
    <div className="relative h-1.5 w-full overflow-hidden bg-gray-100">
      <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-gray-300" />
      <span
        className={`absolute inset-y-0 ${positive ? "bg-emerald-500" : "bg-red-500"}`}
        style={{
          width: `${magnitude * 50}%`,
          left: positive ? "50%" : undefined,
          right: positive ? undefined : "50%",
        }}
      />
    </div>
  );
}
