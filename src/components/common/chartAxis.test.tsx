import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CategoryTick } from "./chartAxis";

/**
 * These charts exist to be read, and the names on them are user-entered. The
 * axis previously cut every name to 16 characters, so "New Franchise Outlet —
 * Chennai Suburb" and "New Franchise Outlet — Anna Nagar" rendered as the same
 * stub. These assertions are about that: a name either fits, or it wraps.
 */
const linesOf = (value: string, props: Record<string, unknown> = {}) => {
  const { container } = render(
    <svg>
      <CategoryTick x={100} y={40} payload={{ value }} {...props} />
    </svg>,
  );
  return [...container.querySelectorAll("tspan")].map((t) => t.textContent);
};

describe("CategoryTick", () => {
  it("renders a short name on a single line, unchanged", () => {
    expect(linesOf("Kitchen Upgrade")).toEqual(["Kitchen Upgrade"]);
  });

  it("wraps a long name across two lines instead of truncating it", () => {
    const lines = linesOf("New Franchise Outlet Chennai Suburb");
    expect(lines).toHaveLength(2);
    expect(lines.join(" ")).toBe("New Franchise Outlet Chennai Suburb");
  });

  it("keeps the two names the old 16-character cut made identical distinguishable", () => {
    const a = linesOf("New Franchise Outlet Chennai Suburb").join(" ");
    const b = linesOf("New Franchise Outlet Anna Nagar").join(" ");
    expect(a).not.toBe(b);
  });

  it("marks with an ellipsis when it genuinely cannot fit", () => {
    const lines = linesOf(
      "Extremely Long Investment Project Name That Runs Well Past Two Lines Of Axis",
    );
    expect(lines).toHaveLength(2);
    expect(lines[1]).toMatch(/…$/);
  });

  it("clips a single word longer than the line", () => {
    const lines = linesOf("Supercalifragilisticexpialidocious");
    expect(lines[0]).toMatch(/…$/);
    expect(lines[0]!.length).toBeLessThanOrEqual(22);
  });

  it("anchors every line to the tick's x so the block stays right-aligned", () => {
    const { container } = render(
      <svg>
        <CategoryTick x={120} y={40} payload={{ value: "New Franchise Outlet Chennai Suburb" }} />
      </svg>,
    );
    const tspans = [...container.querySelectorAll("tspan")];
    expect(tspans.length).toBeGreaterThan(1);
    for (const tspan of tspans) expect(tspan.getAttribute("x")).toBe("120");
    expect(container.querySelector("text")?.getAttribute("text-anchor")).toBe("end");
  });

  it("renders an empty label without crashing", () => {
    expect(linesOf("")).toEqual([""]);
  });
});
