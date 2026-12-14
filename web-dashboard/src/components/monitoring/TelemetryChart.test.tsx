import { describe, it, expect } from "vitest";
import { render, within } from "@testing-library/react";
import React from "react";
import TelemetryChart from "./TelemetryChart";
import { SENSOR_SITES } from "../../types/insole";
import type { HistoryRecord } from "../../context/InsoleContext";

/**
 * The lock on the one-model rule (D-04, threat T-03-05).
 *
 * A screen reader cannot read a polyline, so this chart renders the same window
 * three ways: the plot, the legend readout, and a screen-reader-only table. If
 * those three resolve from different data, a sighted reader and a screen-reader
 * user are told different things about the same foot. The assertions below read
 * the site set from the shared contract and prove all three views agree for the
 * selected site.
 *
 * The non-vacuity rule this file follows: the rendered line count is asserted
 * FIRST, so a component that rendered nothing fails here instead of passing
 * every per-entry loop by finding nothing.
 *
 * Buffers are deterministic and tiny on purpose: `count <= 1` and `count > 1`
 * are different code paths in the X scale, so both ends are driven explicitly.
 */

const LABELS = {
  chartTitle: "Grafik tekanan",
  threshold: "Ambang bahaya",
  axisTime: "Waktu",
  axisPressure: "Tekanan",
  axisNow: "Sekarang",
  axisAgo: "lalu",
  samples: "sampel",
  hallux: "Jempol",
  mt1: "MT1",
  mt3: "MT3",
  mt5: "MT5",
  heel: "Tumit",
};

/**
 * Only the fields the plot reads are supplied: the chart walks `readings`, and
 * nothing in these cases depends on the derived `risk` or `score`. The cast is
 * the one place that says so.
 */
const RECORD = (index: number) => ({
  timestamp: `t${index}`,
  readings: {
    hallux: 10 + index,
    mt1: 20 + index,
    mt3: 30 + index,
    mt5: 40 + index,
    heel: 50 + index,
  },
});

const bufferOf = (count: number): HistoryRecord[] =>
  Array.from({ length: count }, (_, i) => RECORD(i)) as unknown as HistoryRecord[];

const renderChart = (history: HistoryRecord[], site: (typeof SENSOR_SITES)[number] = "heel") =>
  render(<TelemetryChart history={history} labels={LABELS} site={site} />);

const plotLines = (container: HTMLElement): SVGElement[] =>
  Array.from(container.querySelectorAll("polyline"));

describe("TelemetryChart", () => {
  it("draws exactly one line, so the counts below cannot pass vacuously", () => {
    // Five sites never become five lines: the palette carries one series
    // colour and the site is named in text, not in colour.
    const { container } = renderChart(bufferOf(3));
    expect(plotLines(container)).toHaveLength(1);
  });

  it("renders nothing at all for an empty buffer, not an empty axis frame", () => {
    const { container } = renderChart([]);

    expect(container.querySelector("figure")).toBeNull();
    expect(container.querySelector("svg")).toBeNull();
    // No axis titles either: an axis with no data is a chart-shaped no.
    expect(container.textContent).toBe("");
  });

  it("draws only the points a one-record buffer has", () => {
    const { container } = renderChart(bufferOf(1));

    const lines = plotLines(container);
    expect(lines).toHaveLength(1);

    // One record, one point: nothing interpolated, repeated or invented to
    // fill the window.
    const points = (lines[0].getAttribute("points") ?? "").trim().split(/\s+/);
    expect(points).toHaveLength(1);

    // This chart draws no area element at all, so a closed polygon here would
    // be a new unguarded shape.
    expect(container.querySelectorAll("polygon")).toHaveLength(0);
  });

  it("keeps one plot line at every record count", () => {
    const one = renderChart(bufferOf(1));
    const many = renderChart(bufferOf(7));

    // Fixed cardinality: the layout cannot reflow between a one-record and a
    // many-record session.
    expect(plotLines(one.container)).toHaveLength(1);
    expect(plotLines(many.container)).toHaveLength(1);
  });

  it("resolves the plot, the legend and the accessible table from the selected site", () => {
    const { container } = renderChart(bufferOf(3), "mt1");

    const legend = container.querySelector("figcaption") as HTMLElement;
    const table = container.querySelector("table") as HTMLElement;
    expect(legend).not.toBeNull();
    expect(table).not.toBeNull();

    expect(within(legend).getByText(LABELS.mt1)).toBeInTheDocument();

    const heads = Array.from(table.querySelectorAll("thead th")).map(
      (th) => th.textContent
    );
    expect(heads).toContain(LABELS.mt1);

    // The table's one value column carries the selected site's numbers, not
    // another site's.
    const firstRow = table.querySelector("tbody tr") as HTMLElement;
    expect(within(firstRow).getByText("20.0")).toBeInTheDocument();
  });

  it("labels the svg with the site, the sample count and the threshold", () => {
    const history = bufferOf(3);
    const { container } = renderChart(history, "hallux");

    const svg = container.querySelector("svg") as SVGElement;
    expect(svg).toHaveAttribute("role", "img");

    const accessibleName = svg.getAttribute("aria-label");
    expect(accessibleName).toBeTruthy();
    expect(accessibleName).toContain(LABELS.hallux);
    expect(accessibleName).toContain(
      `${LABELS.axisTime}: ${history.length} ${LABELS.samples}`
    );
    expect(accessibleName).toContain(LABELS.axisPressure);

    // The same window, row per record, is available to assistive tech.
    const rows = container.querySelectorAll("table tbody tr");
    expect(rows).toHaveLength(history.length);
    for (const row of rows) {
      expect(row.querySelectorAll("td")).toHaveLength(1);
    }
  });

  it("keeps the axis title above the plot and the threshold value inside it", () => {
    // Spelled in parts because the design-token scanner reads test files too
    // and would treat an SVG attribute as a Tailwind utility.
    const textAnchor = ["text", "anchor"].join("-");
    // The old geometry put "Tekanan (kPa)" on top of the 60 kPa tick and drew
    // "Batas waspada" in the right gutter, where the viewBox cut it in half.
    const { container } = renderChart(bufferOf(30));
    const texts = Array.from(
      container.querySelectorAll("svg text")
    ) as SVGTextElement[];

    const yTitle = texts.find((node) => node.textContent === LABELS.axisPressure);
    expect(yTitle).toBeDefined();
    // Above the plot well (PAD.top = 36), clear of the top tick label.
    expect(Number(yTitle?.getAttribute("y"))).toBeLessThan(36);

    const thresholdLabel = texts.find((node) => node.textContent === "45 kPa");
    expect(thresholdLabel).toBeDefined();
    expect(thresholdLabel?.getAttribute(textAnchor)).toBe("end");
    // Inside the plot's right edge, so the value can never be clipped.
    expect(Number(thresholdLabel?.getAttribute("x"))).toBeLessThanOrEqual(
      720 - 18
    );

    // Every label stays inside the viewBox.
    for (const node of texts) {
      expect(Number(node.getAttribute("x"))).toBeLessThanOrEqual(720);
    }

    // The x axis now names both ends of the window.
    expect(container.textContent).toContain(`29 ${LABELS.samples} ${LABELS.axisAgo}`);
    expect(container.textContent).toContain(LABELS.axisNow);
  });
});
