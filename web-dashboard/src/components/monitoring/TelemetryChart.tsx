import React, { useMemo } from "react";
import { SERIES_TRACE } from "../../utils/series";
import type { HistoryRecord } from "../../context/InsoleContext";
import type { SensorSite } from "../../types/insole";

/**
 * TelemetryChart: the pressure waveform for one selected sensor site.
 *
 * A hand-built SVG polyline chart rather than a charting dependency: it needs
 * one line, one threshold line and 30 points, and a charting library would add
 * far more bundle than it removes.
 *
 * Design decisions with reasons:
 * - ONE site at a time. Five sites on one plot would need five hues, and three
 *   measured series colours are all the palette carries; five overlapping
 *   look-alike lines read as texture, not as five measurements. The site is
 *   chosen by a text control and named in the legend, so identity never rests
 *   on colour alone.
 * - The trace resolves through the `--series-1` variable, so the plot belongs
 *   to the same palette as the chrome.
 * - Legend text uses ink colours, never the series colour, so a label stays
 *   readable regardless of which line it describes.
 * - The threshold line is labelled in the chart, not merely drawn: a dashed
 *   line with no label is decoration. The label is the value only (`45 kPa`),
 *   right-aligned INSIDE the plot with a surface-coloured halo: the panel
 *   header already names the line, and a label in the right gutter was wider
 *   than the gutter and was clipped.
 * - The y-axis title sits above the plot, not inside its top-left corner,
 *   where it used to collide with the top tick label.
 * - The SVG is `role="img"` with a descriptive label, and the same numbers are
 *   exposed in a screen-reader-only table. A screen reader cannot read a
 *   polyline, and "chart" as alt text is not information.
 */

const TRACE_INK = `rgb(var(${SERIES_TRACE}))`;

const WIDTH = 720;
const HEIGHT = 300;
/** Right padding only needs to keep the last point off the viewBox edge; the
 *  threshold label lives inside the plot. */
const PAD = { top: 36, right: 18, bottom: 46, left: 52 };

const niceCeil = (value: number) => {
  if (value <= 20) return 20;
  return Math.ceil(value / 20) * 20;
};

interface TelemetryChartProps {
  history?: HistoryRecord[];
  thresholdKpa?: number;
  /** Which sensor site this chart draws. */
  site?: SensorSite;
  /** Chart copy: title, axis and threshold names, plus the site label. */
  labels?: Record<string, string>;
  className?: string;
}

const TelemetryChart = ({
  history = [],
  thresholdKpa = 45,
  site = "heel",
  labels = {},
  className = "",
}: TelemetryChartProps) => {
  const model = useMemo(() => {
    const plotWidth = WIDTH - PAD.left - PAD.right;
    const plotHeight = HEIGHT - PAD.top - PAD.bottom;

    const values = history.map((record) => Number(record.readings?.[site] ?? 0));
    const maxObserved = values.reduce((max, value) => Math.max(max, value), 0);
    const yMax = niceCeil(Math.max(maxObserved, thresholdKpa + 10));

    const count = values.length;
    const x = (index: number) =>
      count <= 1
        ? PAD.left + plotWidth
        : PAD.left + (index / (count - 1)) * plotWidth;
    const y = (value: number) => PAD.top + plotHeight - (value / yMax) * plotHeight;

    const points = values
      .map((value, index) => `${x(index).toFixed(1)},${y(value).toFixed(1)}`)
      .join(" ");

    // Five gridlines is enough to read a value without turning the plot into
    // graph paper.
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((fraction) => ({
      value: Math.round(yMax * fraction),
      y: y(yMax * fraction),
    }));

    return { values, yMax, y, ticks, points, plotWidth, plotHeight, count };
  }, [history, thresholdKpa, site]);

  const latest = history.length ? history[history.length - 1] : null;
  const siteLabel = labels[site] || site;

  if (!history.length) return null;

  const thresholdY = model.y(thresholdKpa);
  const lastPoint = model.points.split(" ").pop()?.split(",");
  const plotBottom = PAD.top + model.plotHeight;
  const plotRight = WIDTH - PAD.right;
  const samplesAgo = Math.max(model.count - 1, 0);
  const startLabel = [samplesAgo, labels.samples, labels.axisAgo]
    .filter(Boolean)
    .join(" ");

  return (
    <figure className={`m-0 ${className}`.trim()}>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-auto w-full"
        role="img"
        aria-label={[
          labels.chartTitle,
          siteLabel,
          `${labels.axisTime}: ${model.count} ${labels.samples || "samples"}`,
          labels.axisPressure,
          `${labels.threshold}: ${thresholdKpa} kPa`,
        ]
          .filter(Boolean)
          .join(". ")}
      >
        {/* Plot well */}
        <rect
          x={PAD.left}
          y={PAD.top}
          width={model.plotWidth}
          height={model.plotHeight}
          rx="3"
          fill="rgb(var(--surface-3))"
        />

        {/* Y-axis title: above the plot, clear of the top tick label. */}
        <text x={PAD.left} y={16} fontSize="11" fill="rgb(var(--muted))">
          {labels.axisPressure}
        </text>

        {/* Gridlines and y axis labels */}
        {model.ticks.map((tick) => (
          <g key={tick.value}>
            <line
              x1={PAD.left}
              x2={plotRight}
              y1={tick.y}
              y2={tick.y}
              stroke="rgb(var(--grid) / 0.09)"
              strokeWidth="1"
            />
            <text
              x={PAD.left - 8}
              y={tick.y + 4}
              textAnchor="end"
              fontSize="11"
              fill="rgb(var(--muted))"
            >
              {tick.value}
            </text>
          </g>
        ))}

        {/* Warning threshold: drawn and labelled with its value. The halo
            keeps the number legible where the trace crosses the line. */}
        <line
          x1={PAD.left}
          x2={plotRight}
          y1={thresholdY}
          y2={thresholdY}
          stroke="rgb(var(--danger))"
          strokeWidth="1.5"
          strokeDasharray="6 4"
        />
        <text
          x={plotRight - 4}
          y={thresholdY - 6}
          textAnchor="end"
          fontSize="11"
          fontWeight="600"
          fill="rgb(var(--danger))"
          stroke="rgb(var(--surface))"
          strokeWidth="3"
          strokeLinejoin="round"
          paintOrder="stroke"
        >
          {`${thresholdKpa} kPa`}
        </text>

        {/* Axis rules use the control edge token, so they are actually visible
            rather than a 1.1:1 hairline on a chart that matters. */}
        <line
          x1={PAD.left}
          x2={PAD.left}
          y1={PAD.top}
          y2={plotBottom}
          stroke="rgb(var(--border-control))"
          strokeWidth="1"
        />
        <line
          x1={PAD.left}
          x2={plotRight}
          y1={plotBottom}
          y2={plotBottom}
          stroke="rgb(var(--border-control))"
          strokeWidth="1"
        />

        {/* X ticks: start of the window, middle, now. */}
        {[0, 0.5, 1].map((fraction) => (
          <line
            key={fraction}
            x1={PAD.left + model.plotWidth * fraction}
            x2={PAD.left + model.plotWidth * fraction}
            y1={plotBottom}
            y2={plotBottom + 4}
            stroke="rgb(var(--border-control))"
            strokeWidth="1"
          />
        ))}

        {/* The trace, plus an end dot so the current value is findable at a
            glance. */}
        <polyline
          points={model.points}
          fill="none"
          stroke={TRACE_INK}
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {lastPoint && (
          <circle cx={lastPoint[0]} cy={lastPoint[1]} r="3.5" fill={TRACE_INK} />
        )}

        {/* Axis titles and window ends */}
        <text
          x={PAD.left}
          y={HEIGHT - 26}
          fontSize="11"
          fill="rgb(var(--muted))"
        >
          {startLabel}
        </text>
        <text
          x={plotRight}
          y={HEIGHT - 26}
          textAnchor="end"
          fontSize="11"
          fill="rgb(var(--muted))"
        >
          {labels.axisNow}
        </text>
        <text
          x={PAD.left + model.plotWidth / 2}
          y={HEIGHT - 8}
          textAnchor="middle"
          fontSize="11"
          fill="rgb(var(--muted))"
        >
          {labels.axisTime}
        </text>
      </svg>

      {/* Legend doubles as the current value readout. */}
      <figcaption className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-body-sm text-muted">
        <span className="inline-flex items-center gap-2">
          <svg width="18" height="6" aria-hidden="true">
            <line x1="0" y1="3" x2="18" y2="3" stroke={TRACE_INK} strokeWidth="2.5" />
          </svg>
          {siteLabel}
          {latest && (
            <span className="tabular-data font-medium text-fg">
              {(Number(latest.readings?.[site] ?? 0)).toFixed(1)} kPa
            </span>
          )}
        </span>
      </figcaption>

      {/* The same data, for a screen reader that cannot interpret a polyline. */}
      <table className="sr-only">
        <caption>{`${labels.chartTitle}: ${siteLabel}`}</caption>
        <thead>
          <tr>
            <th scope="col">{labels.axisTime}</th>
            <th scope="col">{siteLabel}</th>
          </tr>
        </thead>
        <tbody>
          {history.map((record, index) => (
            <tr key={`${record.timestamp ?? "t"}-${index}`}>
              <th scope="row">{index + 1}</th>
              <td>{(Number(record.readings?.[site] ?? 0)).toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
};

export { TelemetryChart };
export default TelemetryChart;
