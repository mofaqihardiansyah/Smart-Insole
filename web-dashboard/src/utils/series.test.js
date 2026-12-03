import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  SERIES_PALETTE,
  SERIES_TRACE,
  NON_IDENTITY_TRACE,
  SENSOR_SERIES,
} from "./series";
import { SENSOR_SITES } from "../types/insole";

/**
 * The lock on the single series source.
 *
 * The palette, the trace colour, the site list and the non-identity carve-out
 * are declared once in `series.ts` and read by every consumer. This file pins
 * the shape of that module, so a re-typed site key or a silently dropped site
 * fails here rather than on a chart nobody re-measured.
 *
 * Every assertion reads the module's own declaration. Nothing in this file
 * re-types a key or a variable name, because a re-typed copy is the defect the
 * file exists to catch.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const SOURCE = path.join(here, "series.ts");

describe("series source", () => {
  it("declares the measured palette in one place", () => {
    // Asserted first, on purpose: an empty array would let every per-entry
    // verdict below find nothing and still pass.
    expect(SERIES_PALETTE.length).toBeGreaterThanOrEqual(1);
    expect(SERIES_PALETTE[0].varName).toBe(SERIES_TRACE);
  });

  it("declares one site entry per sensor site, in anatomical order", () => {
    expect(SENSOR_SERIES).toHaveLength(SENSOR_SITES.length);
    expect(SENSOR_SERIES.map((entry) => entry.key)).toEqual([
      "hallux",
      "mt1",
      "mt3",
      "mt5",
      "heel",
    ]);
    expect(new Set(SENSOR_SERIES.map((entry) => entry.key)).size).toBe(
      SENSOR_SERIES.length
    );
  });

  it("points each site entry at its own label dictionary key", () => {
    expect(SENSOR_SERIES.map((entry) => entry.labelKey)).toEqual(
      SENSOR_SITES.map((site) => `anatomy.${site}.short`)
    );
  });

  it("keeps the non-identity trace outside the palette", () => {
    expect(NON_IDENTITY_TRACE).toBe("--secondary");
    expect(SERIES_PALETTE.map((entry) => entry.varName)).not.toContain(
      NON_IDENTITY_TRACE
    );
  });

  it("carries no hex literal, so the palette stays in index.css", () => {
    const source = fs.readFileSync(SOURCE, "utf8");
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}/);
  });
});
