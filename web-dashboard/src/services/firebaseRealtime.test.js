import { describe, it, expect } from 'vitest';
import { mapReadingPacket, mapHistory, mapIncident } from './firebaseRealtime';

/**
 * The RTDB wire format is snake_case with a `_kpa` suffix; the app speaks
 * camelCase. All of that translation lives in these two functions, so this is
 * the only place a firmware field rename can break the client, and the only
 * place it needs to be caught.
 */
describe('mapReadingPacket', () => {
  const packet = {
    deviceId: 'insole-01',
    timestamp: 1791244800000,
    s1_hallux_kpa: 12.4,
    s2_mt1_kpa: 42.5,
    s3_mt3_kpa: 33.1,
    s4_mt5_kpa: 28.6,
    s5_heel_kpa: 84.1,
    forefoot_kpa: 42.5,
    heel_kpa: 84.1,
    sustained_duration_sec: 35,
    risk_score: 82.4,
    risk_status: 'DANGER',
    battery_percent: 94,
  };

  it('maps a full 5-site firmware packet', () => {
    const mapped = mapReadingPacket(packet);

    expect(mapped.readings).toEqual({
      hallux: 12.4,
      mt1: 42.5,
      mt3: 33.1,
      mt5: 28.6,
      heel: 84.1,
      sustainedDuration: 35,
    });
    expect(mapped.peakPressure).toBe(84.1);
    expect(mapped.riskLevel).toBe('warning');
    expect(mapped.riskScore).toBe(82);
    expect(mapped.batteryPercent).toBe(94);
    expect(mapped.deviceId).toBe('insole-01');
    expect(mapped.timestamp).toBe(1791244800000);
  });

  it('distinguishes an empty snapshot from a real reading', () => {
    // This is what lets the UI say "waiting for the device" instead of showing
    // a row of zeros as if they were measurements.
    expect(mapReadingPacket(null)).toBeNull();
    expect(mapReadingPacket(undefined)).toBeNull();
    expect(mapReadingPacket({})).not.toBeNull(); // explicit zeros are data
  });

  it('defaults missing sensor fields to zero rather than NaN', () => {
    const mapped = mapReadingPacket({ timestamp: 1 });
    expect(mapped.readings.hallux).toBe(0);
    expect(mapped.readings.mt1).toBe(0);
    expect(mapped.readings.mt3).toBe(0);
    expect(mapped.readings.mt5).toBe(0);
    expect(mapped.readings.heel).toBe(0);
    expect(mapped.peakPressure).toBe(0);
  });

  it('accepts numeric strings from the device', () => {
    const mapped = mapReadingPacket({
      s1_hallux_kpa: '30.5',
      s2_mt1_kpa: '20',
      s3_mt3_kpa: '10',
    });
    expect(mapped.readings.hallux).toBe(30.5);
    expect(mapped.peakPressure).toBe(30.5);
  });

  it('places a legacy 3-region packet at MT3 instead of inventing four sites', () => {
    // An older firmware measured one forefoot region and cannot say which
    // metatarsal head it was. Placing it at the centre of the forefoot is a
    // known approximation; copying it into hallux/MT1/MT5 would claim four
    // measurements the device never took.
    const mapped = mapReadingPacket({ forefoot_kpa: 42.5, heel_kpa: 84.1 });

    expect(mapped.readings).toEqual({
      hallux: 0,
      mt1: 0,
      mt3: 42.5,
      mt5: 0,
      heel: 84.1,
      sustainedDuration: 0,
    });
    expect(mapped.peakPressure).toBe(84.1);
  });

  it('reports an absent device verdict as null, not as a made up level', () => {
    const mapped = mapReadingPacket({ s1_hallux_kpa: 10 });
    expect(mapped.riskLevel).toBeNull();
    expect(mapped.riskScore).toBeNull();
    expect(mapped.batteryPercent).toBeNull();
  });

  it('normalises the risk level and rejects unknown values', () => {
    // Legacy packets still say DANGER; the two-level contract folds it up.
    expect(mapReadingPacket({ risk_status: 'DANGER' }).riskLevel).toBe('warning');
    expect(mapReadingPacket({ risk_status: ' warning ' }).riskLevel).toBe(
      'warning'
    );
    expect(mapReadingPacket({ risk_status: 'Safe' }).riskLevel).toBe('safe');
    expect(mapReadingPacket({ risk_status: 'banana' }).riskLevel).toBeNull();
    expect(mapReadingPacket({ risk_status: 42 }).riskLevel).toBeNull();
  });

  it('reads a seconds timestamp as seconds, not as milliseconds', () => {
    // An ESP32 sketch pushing time(nullptr) sends seconds. Treating that as
    // milliseconds would place every reading in 1970 and destroy ordering.
    const seconds = mapReadingPacket({ timestamp: 1791244800 });
    expect(seconds.timestamp).toBe(1791244800000);

    const millis = mapReadingPacket({ timestamp: 1791244800000 });
    expect(millis.timestamp).toBe(1791244800000);
  });
});

describe('mapHistory', () => {
  const historyObject = {
    '-OAAA': { timestamp: 1000, s1_hallux_kpa: 10, s2_mt1_kpa: 5, s5_heel_kpa: 4 },
    '-OCCC': { timestamp: 3000, s1_hallux_kpa: 30, s2_mt1_kpa: 15, s5_heel_kpa: 14 },
    '-OBBB': { timestamp: 2000, s1_hallux_kpa: 20, s2_mt1_kpa: 10, s5_heel_kpa: 9 },
  };

  it('returns entries newest first with their push id', () => {
    const rows = mapHistory(historyObject);

    expect(rows).toHaveLength(3);
    expect(rows[0].id).toBe('-OCCC');
    expect(rows[0].readings.hallux).toBe(30);
    expect(rows[2].id).toBe('-OAAA');
  });

  it('honours the limit', () => {
    expect(mapHistory(historyObject, 2)).toHaveLength(2);
  });

  it('returns an empty array for an absent history', () => {
    expect(mapHistory(null)).toEqual([]);
    expect(mapHistory(undefined)).toEqual([]);
    expect(mapHistory({})).toEqual([]);
  });

  it('drops malformed entries instead of throwing', () => {
    const rows = mapHistory({
      '-OK': { timestamp: 5000, s1_hallux_kpa: 1, s2_mt1_kpa: 1, s5_heel_kpa: 1 },
      '-BAD': null,
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe('-OK');
  });
});

/**
 * Warning episodes are keyed by their start time in milliseconds. The key is
 * also the fallback start when a row predates the `started_at` field.
 */
describe('mapIncident', () => {
  const startedAt = 1791244800000;

  it('maps an open episode', () => {
    const row = mapIncident(String(startedAt), {
      started_at: startedAt,
      ended_at: 0,
      peak_kpa: 88.4,
      sustained_duration_sec: 42,
      max_risk_score: 91,
      status: 'open',
    });

    expect(row).toEqual({
      id: String(startedAt),
      startedAt,
      endedAt: null,
      peakKpa: 88.4,
      sustainedDurationSec: 42,
      maxRiskScore: 91,
      status: 'open',
    });
  });

  it('maps a closed episode with its end time', () => {
    const row = mapIncident(String(startedAt), {
      ended_at: startedAt + 90000,
      status: 'closed',
    });

    expect(row.endedAt).toBe(startedAt + 90000);
    expect(row.status).toBe('closed');
  });

  it('falls back to the key for a row without started_at', () => {
    expect(mapIncident(String(startedAt), { peak_kpa: 50 }).startedAt).toBe(
      startedAt
    );
  });

  it('treats a missing row as no incident', () => {
    expect(mapIncident('-OAAA', null)).toBeNull();
    expect(mapIncident('-OAAA', 'nope')).toBeNull();
  });
});
