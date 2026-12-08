/**
 * Axis ticks for charts whose categories are user-entered names.
 *
 * Project and branch names ("New Franchise Outlet — Chennai Suburb") are
 * arbitrary length. Rendered as angled labels along the X axis they had to be
 * cut to ~16 characters to fit, which left most of them unreadable. Put on the
 * Y axis of a horizontal bar chart instead they get real width, and this tick
 * wraps them over two lines rather than truncating.
 *
 * The tooltip always carries the untruncated name, so nothing is lost even in
 * the rare case a name is too long for two lines.
 */

const wrapLabel = (text: string, maxChars: number, maxLines: number): string[] => {
  const full = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!full) return [""];

  const lines: string[] = [];
  let current = "";

  for (const word of full.split(" ")) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    if (lines.length === maxLines) {
      current = "";
      break;
    }
    current = word;
  }
  if (current && lines.length < maxLines) lines.push(current);

  // A word longer than the line, or more words than the lines could hold.
  const clipped = lines.join(" ") !== full;
  return lines.map((line, i) => {
    const isLast = i === lines.length - 1;
    if (line.length > maxChars) return `${line.slice(0, maxChars - 1)}…`;
    return isLast && clipped ? `${line}…` : line;
  });
};

/**
 * Pass as `<YAxis tick={<CategoryTick />} />` on a `layout="vertical"` chart.
 * Recharts clones the element with `x`, `y` and `payload`.
 */
export function CategoryTick({
  x,
  y,
  payload,
  maxChars = 22,
  maxLines = 2,
}: {
  x?: number;
  y?: number;
  payload?: { value?: string };
  maxChars?: number;
  maxLines?: number;
}) {
  const lines = wrapLabel(payload?.value ?? "", maxChars, maxLines);
  // Centre the block of lines on the tick: each line is 11px, and a single
  // line sits 3.5px below the anchor to align with the bar's middle.
  const firstDy = 3.5 - (lines.length - 1) * 5.5;

  return (
    <text x={x} y={y} textAnchor="end" fill="#4b5563" fontSize={10}>
      {lines.map((line, i) => (
        <tspan key={i} x={x} dy={i === 0 ? firstDy : 11}>
          {line}
        </tspan>
      ))}
    </text>
  );
}
