/**
 * series — the single source for the chart palette and the sensor-site list.
 *
 * Two separate concerns live here because both are "what a chart reads":
 *
 * 1. SERIES_PALETTE names the measured Okabe-Ito trace colours. The values stay
 *    in `index.css` as `--series-1/2/3`; this module names those custom
 *    properties and never a hex, so the measured palette keeps exactly one
 *    home.
 * 2. SENSOR_SERIES lists the five pressure sites, in anatomical order, for the
 *    monitoring selector and the per-site summary table.
 *
 * The live waveform draws ONE site at a time, in `--series-1`, chosen by that
 * selector: five simultaneous hues are not separable for every kind of colour
 * vision deficiency, and the palette carries three categorical colours, not
 * five. The site name travels in text, so identity never rests on colour.
 *
 * `NON_IDENTITY_TRACE` is deliberately NOT one of the palette values.
 * `TrendChart` draws a single peak trace that answers "is the peak climbing",
 * never "which site", so it keeps the sage `--secondary` line. Exporting the
 * variable name lets that carve-out be imported and asserted instead of
 * hard-coded at the call site, where it would read as one of the series.
 *
 * `DESIGN.md`'s "Data visualisation" section carries the single-source rule and
 * the quarantine rule: the series colours appear only inside the charts, never
 * in a button, badge, navigation item or heading.
 */

import { SENSOR_SITES } from '../types/insole';
import type { SensorSite } from '../types/insole';

/** One categorical trace colour: its custom property and redundant dash. */
export interface SeriesPaletteEntry {
  varName: string;
  dash: string | undefined;
}

export const SERIES_PALETTE: readonly SeriesPaletteEntry[] = [
  { varName: '--series-1', dash: undefined },
  { varName: '--series-2', dash: '7 4' },
  { varName: '--series-3', dash: '2 4' },
];

/** One selectable sensor site: its reading key and its label dictionary key. */
export interface SensorSeriesEntry {
  key: SensorSite;
  labelKey: string;
}

export const SENSOR_SERIES: readonly SensorSeriesEntry[] = SENSOR_SITES.map(
  (key) => ({ key, labelKey: `anatomy.${key}.short` })
);

/**
 * The one colour a site trace is drawn in. The site is named in the selector
 * and the legend, so colour is not asked to carry identity.
 */
export const SERIES_TRACE = SERIES_PALETTE[0].varName;

/** The one trace that is deliberately outside the palette (see the header). */
export const NON_IDENTITY_TRACE = '--secondary';
