/**
 * battery.h — LiPo state-of-charge for the dashboard's battery figure.
 *
 * The pack (3.7 V LiPo, 600-1000 mAh) sits behind a 10k/10k divider on
 * PIN_BATTERY. That gives 2.10 V at 4.20 V and 1.65 V at 3.30 V, inside the
 * ESP32's 11 dB ADC range, and draws 210 uA.
 *
 * Both conversions are pure functions so the native tests can check them
 * without an ADC or a battery.
 */

#pragma once

#include <stdint.h>

// Endpoints of the usable range. Below 3.3 V the regulator is already dropping
// out; above 4.2 V the pack is over-charged, which the TP4056 prevents.
#define BATTERY_EMPTY_MV 3300
#define BATTERY_FULL_MV 4200

// 12-bit ADC with 11 dB attenuation: about 3.3 V at 4095 counts. The real full
// scale per chip is 3.1-3.3 V, which is why a measured comparison is still
// owed before the percentage is trusted to the last few points.
#define BATTERY_ADC_FULL_SCALE_MV 3300

/** Undo the divider: raw ADC counts -> pack millivolts. */
inline int batteryMillivoltsFromRaw(int raw, float divider,
                                    int adcFullScaleMv = BATTERY_ADC_FULL_SCALE_MV) {
  if (raw < 0) raw = 0;
  float pinMv = raw * (adcFullScaleMv / 4095.0f);
  return (int)(pinMv * divider + 0.5f);
}

/**
 * Linear state of charge between empty and full.
 *
 * A LiPo's discharge curve is flat through the middle, so this is a coarse
 * gauge, not a fuel gauge. It answers "is it nearly dead", which is the only
 * question the dashboard asks of it.
 */
inline int batteryPercentFromMillivolts(int batteryMv) {
  if (batteryMv <= BATTERY_EMPTY_MV) return 0;
  if (batteryMv >= BATTERY_FULL_MV) return 100;
  const int span = BATTERY_FULL_MV - BATTERY_EMPTY_MV;
  return ((batteryMv - BATTERY_EMPTY_MV) * 100 + span / 2) / span;
}
