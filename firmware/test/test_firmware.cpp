/**
 * test_firmware.cpp — native unit tests for the firmware's pure logic.
 *
 * Four groups, one binary (PlatformIO runs one suite per test directory):
 *   1. The two-class contract and the forest's score bands.
 *   2. Parity with models/rf-model.json and the dashboard, over a fixed grid.
 *   3. The battery gauge: ADC counts -> pack millivolts -> percent.
 *   4. Window coverage: a starved one-second window is not trusted.
 *
 * Kontrak 2 kelas: `safe` dan `warning`. Ambang dari header model
 * (WARNING_PEAK_KPA, sekarang 45). Tidak ada level bahaya, dan durasi tidak
 * pernah menaikkan level sendiri — ia hanya fitur model.
 *
 * Run: pio test -e native
 */

#include <unity.h>
#include <cstdio>
#include "battery.h"
#include "RandomForest.h"
#include "rf-model-data.h"
#include "parity_vectors.h"
#include "windowPolicy.h"

static RandomForest rf;

// ── Contract test cases ─────────────────────────────────────
// {peak, sustained_seconds, expected_level}

struct TestCase {
  float peak;
  float sustained;
  RiskLevel expected;
  const char* label;
};

static const TestCase CASES[] = {
  // Safe: well below the warning limit
  {0,  0,  RISK_SAFE, "0 kPa, 0s"},
  {12, 0,  RISK_SAFE, "12 kPa, 0s"},
  {25, 0,  RISK_SAFE, "25 kPa, 0s"},
  {40, 0,  RISK_SAFE, "40 kPa, 0s"},
  {40, 3,  RISK_SAFE, "40 kPa, 3s"},

  // Warning: at or above the warning limit
  {45, 1,  RISK_WARNING, "45 kPa, 1s (batas)"},
  {50, 1,  RISK_WARNING, "50 kPa, 1s"},
  {60, 5,  RISK_WARNING, "60 kPa, 5s"},
  {80, 2,  RISK_WARNING, "80 kPa, 2s"},

  // Tidak ada level bahaya: tekanan sangat tinggi tetap warning
  {200, 1,  RISK_WARNING, "200 kPa, 1s"},
  {210, 45, RISK_WARNING, "210 kPa, 45s"},
  {500, 60, RISK_WARNING, "500 kPa, 60s"},
};

static const int NUM_CASES = sizeof(CASES) / sizeof(TestCase);

// ── Individual test functions ───────────────────────────────

void test_contract(void) {
  for (int i = 0; i < NUM_CASES; i++) {
    const TestCase& tc = CASES[i];
    RiskResult r = rf.predict(tc.peak, tc.sustained);
    char msg[128];
    snprintf(msg, sizeof(msg), "Case [%s]: expected %s, got %s",
             tc.label,
             RandomForest::levelToString(tc.expected),
             RandomForest::levelToString(r.level));
    TEST_ASSERT_EQUAL_MESSAGE(tc.expected, r.level, msg);
  }
}

void test_safe_low_pressure(void) {
  RiskResult r = rf.predict(20, 0);
  TEST_ASSERT_EQUAL(RISK_SAFE, r.level);
  TEST_ASSERT_TRUE(r.score >= 0 && r.score <= 47);
}

void test_warning_at_limit(void) {
  RiskResult r = rf.predict((float)WARNING_PEAK_KPA, 1);
  TEST_ASSERT_EQUAL(RISK_WARNING, r.level);
  TEST_ASSERT_TRUE(r.score >= 48 && r.score <= 74);
}

void test_crossover_between_40_and_limit(void) {
  // Jangan mengunci titik potong persis: pohon memilih ambang dari kandidat
  // kuantil, jadi bisa meleset beberapa persepuluh kPa dari angka bulat.
  // Yang dikunci adalah kontrak di kedua sisinya.
  TEST_ASSERT_EQUAL(RISK_SAFE, rf.predict(40, 0).level);
  TEST_ASSERT_EQUAL(RISK_WARNING, rf.predict((float)WARNING_PEAK_KPA, 1).level);
}

void test_no_danger_level(void) {
  // Level tertinggi adalah warning, sekeras apa pun tekanannya.
  RiskResult r = rf.predict(500, 60);
  TEST_ASSERT_EQUAL(RISK_WARNING, r.level);
  TEST_ASSERT_TRUE(r.score <= 74);
}

void test_nan_input_safe(void) {
  RiskResult r = rf.predict(NAN, NAN);
  TEST_ASSERT_EQUAL(RISK_SAFE, r.level);
}

void test_negative_input_safe(void) {
  RiskResult r = rf.predict(-10, -5);
  TEST_ASSERT_EQUAL(RISK_SAFE, r.level);
}

void test_vote_counts_are_positive(void) {
  // Votes are raw leaf counts, so they sum to the leaf population across the
  // forest, not to the number of trees. What matters is that both are real
  // counts and that the pair is non-empty.
  RiskResult r = rf.predict(50, 5);
  TEST_ASSERT_TRUE(r.safeVotes + r.warningVotes > 0);
  TEST_ASSERT_TRUE(r.safeVotes >= 0);
  TEST_ASSERT_TRUE(r.warningVotes >= 0);
}

void test_pressure_relief_resets(void) {
  RiskResult high = rf.predict(80, 5);
  TEST_ASSERT_EQUAL(RISK_WARNING, high.level);

  RiskResult relief = rf.predict(12, 0);
  TEST_ASSERT_EQUAL(RISK_SAFE, relief.level);
}

void test_scores_in_band(void) {
  RiskResult safe = rf.predict(15, 0);
  RiskResult warning = rf.predict(50, 5);

  TEST_ASSERT_TRUE(safe.score >= 0 && safe.score <= 47);
  TEST_ASSERT_TRUE(warning.score >= 48 && warning.score <= 74);
}

// ── Parity with the model and the dashboard ─────────────────
// parity_vectors.h is generated from models/rf-model.json by
// scripts/export-parity-vectors.js; parityVectors.test.ts checks the same
// cases against the web inference. A rounding or traversal change on one side
// only fails here.

void test_parity_grid(void) {
  char firstMismatch[224] = {0};
  int mismatches = 0;

  for (int i = 0; i < PARITY_CASE_COUNT; i++) {
    const ParityCase& expected = PARITY_CASES[i];
    RiskResult actual = rf.predict(expected.peak, expected.sustainedSeconds);

    bool same = (int)actual.level == expected.level &&
                actual.score == expected.score &&
                actual.safeVotes == expected.safeVotes &&
                actual.warningVotes == expected.warningVotes;

    if (!same) {
      mismatches++;
      if (firstMismatch[0] == '\0') {
        snprintf(firstMismatch, sizeof firstMismatch,
                 "case %d (peak=%.1f, sustained=%.1fs): expected level=%d "
                 "score=%d votes=%d/%d, got level=%d score=%d votes=%d/%d",
                 i, expected.peak, expected.sustainedSeconds, expected.level,
                 expected.score, expected.safeVotes, expected.warningVotes,
                 (int)actual.level, actual.score, actual.safeVotes,
                 actual.warningVotes);
      }
    }
  }

  if (mismatches > 0) {
    char summary[320];
    snprintf(summary, sizeof summary, "%d of %d cases differ; first: %s",
             mismatches, PARITY_CASE_COUNT, firstMismatch);
    TEST_FAIL_MESSAGE(summary);
  }
}

void test_parity_grid_covers_the_contract(void) {
  bool sawSafeBelow = false;
  bool sawWarningAt = false;

  for (int i = 0; i < PARITY_CASE_COUNT; i++) {
    if (PARITY_CASES[i].level == 0 && PARITY_CASES[i].peak < WARNING_PEAK_KPA) {
      sawSafeBelow = true;
    }
    if (PARITY_CASES[i].level == 1 &&
        PARITY_CASES[i].peak >= WARNING_PEAK_KPA) {
      sawWarningAt = true;
    }
  }

  TEST_ASSERT_TRUE(sawSafeBelow);
  TEST_ASSERT_TRUE(sawWarningAt);
}

// ── Battery gauge ───────────────────────────────────────────
// Pure conversions only. The ADC's real full scale on this board is not
// modelled here; it needs one multimeter comparison once the divider is
// soldered, and that reading is what READY.md will record.

void test_battery_percent_endpoints(void) {
  TEST_ASSERT_EQUAL(0, batteryPercentFromMillivolts(3000));  // below empty
  TEST_ASSERT_EQUAL(0, batteryPercentFromMillivolts(BATTERY_EMPTY_MV));
  TEST_ASSERT_EQUAL(100, batteryPercentFromMillivolts(BATTERY_FULL_MV));
  TEST_ASSERT_EQUAL(100, batteryPercentFromMillivolts(4300));  // above full
}

void test_battery_percent_midpoint(void) {
  TEST_ASSERT_EQUAL(50, batteryPercentFromMillivolts(3750));

  int low = batteryPercentFromMillivolts(3600);
  int high = batteryPercentFromMillivolts(3900);
  TEST_ASSERT_TRUE(low > 20 && low < 50);
  TEST_ASSERT_TRUE(high > 50 && high < 80);
}

void test_battery_percent_never_decreases(void) {
  int previous = 0;
  for (int mv = BATTERY_EMPTY_MV; mv <= BATTERY_FULL_MV; mv += 10) {
    int percent = batteryPercentFromMillivolts(mv);
    TEST_ASSERT_TRUE(percent >= previous);
    TEST_ASSERT_TRUE(percent >= 0 && percent <= 100);
    previous = percent;
  }
}

void test_battery_raw_full_scale(void) {
  TEST_ASSERT_EQUAL(0, batteryMillivoltsFromRaw(0, 2.0f));
  TEST_ASSERT_EQUAL(6600, batteryMillivoltsFromRaw(4095, 2.0f));
}

void test_battery_raw_undoes_the_divider(void) {
  // Half scale on the pin is 1650 mV, which is a 3.30 V pack.
  TEST_ASSERT_INT_WITHIN(10, 3300, batteryMillivoltsFromRaw(2048, 2.0f));
  // A 3.75 V pack sits at about 1875 mV on the pin.
  TEST_ASSERT_INT_WITHIN(10, 3750, batteryMillivoltsFromRaw(2326, 2.0f));
}

// ── Window coverage ─────────────────────────────────────────
// A one-second window is closed on the clock, not on a sample count, so a
// blocking TLS push can leave it holding a handful of samples. Those windows
// are now skipped instead of being uploaded as if they were full. The rule
// lives in windowPolicy.h because closeSecond() is static and untestable here.

void test_window_covered_at_full_rate(void) {
  TEST_ASSERT_TRUE(windowCovered(200));  // 200 Hz for one second
  TEST_ASSERT_TRUE(windowCovered(WINDOW_MIN_SAMPLES));  // exactly at the limit
  TEST_ASSERT_TRUE(windowCovered(199));
}

void test_window_starved_is_rejected(void) {
  TEST_ASSERT_FALSE(windowCovered(0));
  TEST_ASSERT_FALSE(windowCovered(1));
  TEST_ASSERT_FALSE(windowCovered(WINDOW_MIN_SAMPLES - 1));
}

// ── Main ─────────────────────────────────────────────────────
int main() {
  UNITY_BEGIN();

  RUN_TEST(test_contract);
  RUN_TEST(test_safe_low_pressure);
  RUN_TEST(test_warning_at_limit);
  RUN_TEST(test_crossover_between_40_and_limit);
  RUN_TEST(test_no_danger_level);
  RUN_TEST(test_nan_input_safe);
  RUN_TEST(test_negative_input_safe);
  RUN_TEST(test_vote_counts_are_positive);
  RUN_TEST(test_pressure_relief_resets);
  RUN_TEST(test_scores_in_band);
  RUN_TEST(test_parity_grid);
  RUN_TEST(test_parity_grid_covers_the_contract);
  RUN_TEST(test_battery_percent_endpoints);
  RUN_TEST(test_battery_percent_midpoint);
  RUN_TEST(test_battery_percent_never_decreases);
  RUN_TEST(test_battery_raw_full_scale);
  RUN_TEST(test_battery_raw_undoes_the_divider);
  RUN_TEST(test_window_covered_at_full_rate);
  RUN_TEST(test_window_starved_is_rejected);

  return UNITY_END();
}
