import { describe, expect, it } from 'vitest';
import vectors from './parityVectors.json';
import { RISK_THRESHOLDS, inferRisk } from './randomForestRisk';

/**
 * Parity against the firmware.
 *
 * src/utils/parityVectors.json is generated from models/rf-model.json by
 * scripts/export-parity-vectors.js, and firmware/test/test_parity.cpp runs the
 * same cases through RandomForest::predict. If either side drifts — a rounding
 * change, a unit change, a different traversal — one of the two tests fails.
 */
describe('inference parity with the firmware', () => {
  it('was generated from the model the app ships', () => {
    expect(vectors.generatedFrom).toBe('models/rf-model.json');
    expect(vectors.cases.length).toBeGreaterThan(0);
    expect(RISK_THRESHOLDS.warningKpa).toBe(45);
  });

  it('matches every generated case', () => {
    const mismatches = vectors.cases
      .map((expected) => {
        const actual = inferRisk({
          peakPressure: expected.peak,
          sustainedDuration: expected.sustained,
        });
        const same =
          actual.level === expected.level &&
          actual.score === expected.score &&
          actual.votes.safe === expected.safeVotes &&
          actual.votes.warning === expected.warningVotes;

        return same
          ? null
          : `peak=${expected.peak} sustained=${expected.sustained}: expected ${expected.level}/${expected.score} (${expected.safeVotes}/${expected.warningVotes}), got ${actual.level}/${actual.score} (${actual.votes.safe}/${actual.votes.warning})`;
      })
      .filter((entry): entry is string => entry !== null);

    expect(mismatches.slice(0, 5)).toEqual([]);
  });

  it('covers both sides of the warning threshold', () => {
    const below = vectors.cases.filter(
      (entry) => entry.level === 'safe' && entry.peak < RISK_THRESHOLDS.warningKpa
    );
    const atOrAbove = vectors.cases.filter(
      (entry) => entry.level === 'warning' && entry.peak >= RISK_THRESHOLDS.warningKpa
    );

    expect(below.length).toBeGreaterThan(0);
    expect(atOrAbove.length).toBeGreaterThan(0);
  });
});
