/**
 * Realtime Database ingestion for the insole.
 *
 * One job: turn whatever the ESP32 publishes into the app's internal shape, and
 * report failures honestly instead of silently showing zeros.
 *
 * The wire format is the one documented in the technical spec:
 *
 *   devices/<id>/readings/latest    { deviceId, timestamp, forefoot_kpa, ... }
 *   devices/<id>/readings/history   { <pushId>: { timestamp, ... } }
 *
 * The legacy single-tenant `readings/...` paths are still read when the account
 * has no paired device, so the dashboard survives the migration to per-device
 * data until every insole is reflashed.
 *
 * The firmware computes its own Random Forest risk. When it provides
 * `risk_status` and `risk_score`, those are authoritative and the client uses
 * them; the client only runs its own inference when the device has not sent a
 * verdict. That keeps the client and the firmware from disagreeing about the
 * same foot.
 */

import {
  ref,
  onValue,
  query,
  limitToLast,
  limitToFirst,
  orderByKey,
  startAfter,
  set,
  update,
  push,
  get,
  remove,
} from 'firebase/database';
import { realtimeDb } from './firebaseConfig';
import { SENSOR_SITES } from '../types/insole';
import type {
  HistoryEntry,
  MappedReading,
  RiskLevel,
  SensorReadings,
  WireReadingPacket,
} from '../types/insole';

export const READINGS_PATH = 'readings/latest';
export const HISTORY_PATH = 'readings/history';

/**
 * Per-device paths. The firmware writes under its own device id, and the rules
 * only let a user read a device they are paired with, so two accounts can no
 * longer watch the same foot.
 */
export const deviceReadingsPath = (deviceId: string) =>
  `devices/${deviceId}/readings/latest`;
export const deviceHistoryPath = (deviceId: string) =>
  `devices/${deviceId}/readings/history`;
export const deviceIncidentsPath = (deviceId: string) =>
  `devices/${deviceId}/incidents`;
export const userDevicesPath = (uid: string) => `users/${uid}/devices`;

/** Admin-only audit trail, one node per action: `/audit/<pushId>`. */
export const AUDIT_PATH = 'audit';

/** Admin-only incident triage: `/triage/<deviceId>/<pushId>`. */
export const triagePath = (deviceId: string) =>
  `triage/${deviceId}`;

/** One administrative action, as the console records it. */
export interface AuditEntry {
  actorUid: string;
  actorEmail: string | null;
  /** Stable verb, e.g. "user.deactivate", "device.pair". */
  action: string;
  /** uid, deviceId, or another identifier the action touched. */
  target: string | null;
  /** Free-form before/after summary, already human readable. */
  detail?: string | null;
  at: number;
}

/** The five sensor points, in anatomical order. */
export const SENSOR_KEYS = SENSOR_SITES;

const toFiniteNumber = (value: unknown): number | null => {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};

/**
 * Normalise a device timestamp to milliseconds.
 *
 * The spec's example is milliseconds, but an ESP32 sketch that pushes
 * `time(nullptr)` gives seconds. Treating a seconds value as milliseconds would
 * place the reading in 1970 and break ordering, so values below the
 * millisecond epoch of 2001 are read as seconds.
 */
const toMillis = (value: unknown): number | null => {
  const n = toFiniteNumber(value);
  if (n === null) return null;
  return n < 1e12 ? Math.round(n * 1000) : Math.round(n);
};

/**
 * Wire status → two-level contract. Legacy packets may still say 'danger';
 * it folds into 'warning', the highest level that exists now. Anything
 * unrecognised → null, so the UI shows "unknown" instead of guessing.
 */
const normaliseRiskLevel = (value: unknown): RiskLevel | null => {
  if (typeof value !== 'string') return null;
  const lowered = value.trim().toLowerCase();
  if (lowered === 'danger') return 'warning';
  return lowered === 'safe' || lowered === 'warning' ? lowered : null;
};

/**
 * Map one raw packet onto the internal reading shape.
 *
 * Returns `null` for an empty snapshot so callers can distinguish "the device
 * has never written" from "the device wrote zeros".
 *
 * Legacy packets carry one forefoot value instead of four metatarsal sites.
 * They cannot say which head was measured, so the value lands on MT3 — the
 * centre of the forefoot — rather than being copied into four sites that would
 * claim measurements the device never took. A legacy midfoot value has no site
 * and is dropped; the peak is then the peak of what was actually measured.
 */
export function mapReadingPacket(packet: unknown): MappedReading | null {
  if (!packet || typeof packet !== 'object') return null;
  const wire = packet as WireReadingPacket;

  const legacyForefoot = toFiniteNumber(wire.forefoot_kpa);
  const legacyHeel = toFiniteNumber(wire.heel_kpa);

  const readings: SensorReadings = {
    hallux: toFiniteNumber(wire.s1_hallux_kpa) ?? 0,
    mt1: toFiniteNumber(wire.s2_mt1_kpa) ?? 0,
    mt3: toFiniteNumber(wire.s3_mt3_kpa) ?? legacyForefoot ?? 0,
    mt5: toFiniteNumber(wire.s4_mt5_kpa) ?? 0,
    heel: toFiniteNumber(wire.s5_heel_kpa) ?? legacyHeel ?? 0,
    sustainedDuration: toFiniteNumber(wire.sustained_duration_sec) ?? 0,
  };

  const riskScore = toFiniteNumber(wire.risk_score);

  return {
    readings,
    peakPressure: Math.max(...SENSOR_SITES.map((site) => readings[site])),
    riskLevel: normaliseRiskLevel(wire.risk_status),
    riskScore: riskScore === null ? null : Math.round(riskScore),
    batteryPercent: toFiniteNumber(wire.battery_percent),
    deviceId: typeof wire.deviceId === 'string' ? wire.deviceId : null,
    timestamp: toMillis(wire.timestamp),
  };
}

/**
 * Map the `readings/history` object into an array, newest first.
 */
export function mapHistory(historyObject: unknown, limit = 50): HistoryEntry[] {
  if (!historyObject || typeof historyObject !== 'object') return [];

  return Object.entries(historyObject as Record<string, unknown>)
    .map(([id, packet]): HistoryEntry | null => {
      const mapped = mapReadingPacket(packet);
      return mapped ? { id, ...mapped } : null;
    })
    .filter((entry): entry is HistoryEntry => entry !== null)
    .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0))
    .slice(0, limit);
}

/**
 * Subscribe to the latest reading.
 *
 * @param onData Called on every device update. Not called for an empty snapshot.
 * @param onError Called for permission and network failures so the caller can
 *   report the connection as failed and show the retry control.
 * @returns unsubscribe
 */
export function subscribeToReadings(
  onData: (reading: MappedReading) => void,
  onError?: (error: Error) => void
): () => void {
  const readingRef = ref(realtimeDb, READINGS_PATH);

  const unsubscribe = onValue(
    readingRef,
    (snapshot) => {
      const mapped = mapReadingPacket(snapshot.val());
      if (mapped) onData(mapped);
    },
    (error) => {
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );

  return unsubscribe;
}

/**
 * Subscribe to recent history entries, newest first.
 */
export function subscribeToHistory(
  onData: (rows: HistoryEntry[]) => void,
  onError?: (error: Error) => void,
  limit = 50
): () => void {
  const historyQuery = query(ref(realtimeDb, HISTORY_PATH), limitToLast(limit));

  const unsubscribe = onValue(
    historyQuery,
    (snapshot) => {
      onData(mapHistory(snapshot.val(), limit));
    },
    (error) => {
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );

  return unsubscribe;
}

/**
 * Subscribe to one device's latest reading.
 */
export function subscribeToDeviceReadings(
  deviceId: string,
  onData: (reading: MappedReading) => void,
  onError?: (error: Error) => void
): () => void {
  const readingRef = ref(realtimeDb, deviceReadingsPath(deviceId));

  return onValue(
    readingRef,
    (snapshot) => {
      const mapped = mapReadingPacket(snapshot.val());
      if (mapped) onData(mapped);
    },
    (error) => {
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

/**
 * Subscribe to one device's recent history, newest first.
 */
export function subscribeToDeviceHistory(
  deviceId: string,
  onData: (rows: HistoryEntry[]) => void,
  onError?: (error: Error) => void,
  limit = 50
): () => void {
  const historyQuery = query(
    ref(realtimeDb, deviceHistoryPath(deviceId)),
    limitToLast(limit)
  );

  return onValue(
    historyQuery,
    (snapshot) => {
      onData(mapHistory(snapshot.val(), limit));
    },
    (error) => {
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

/**
 * The device ids paired with this account. Empty until an admin pairs one; the
 * provider then falls back to the legacy single-tenant paths so a demo keeps
 * working before the firmware is reflashed.
 */
export function subscribeToUserDevices(
  uid: string,
  onData: (deviceIds: string[]) => void,
  onError?: (error: Error) => void
): () => void {
  return onValue(
    ref(realtimeDb, userDevicesPath(uid)),
    (snapshot) => {
      const value = snapshot.val() as Record<string, unknown> | null;
      onData(
        value
          ? Object.keys(value).filter((key) => value[key] === true)
          : []
      );
    },
    (error) => {
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

/* ---------------------------- admin console ---------------------------- */

/** Every device id that has ever reported. Admin-only by rules. */
export function subscribeToDeviceIds(
  onData: (deviceIds: string[]) => void,
  onError?: (error: Error) => void
): () => void {
  return onValue(
    ref(realtimeDb, 'devices'),
    (snapshot) => {
      const value = snapshot.val() as Record<string, unknown> | null;
      onData(value ? Object.keys(value) : []);
    },
    (error) => {
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

/** Pairing map for the whole fleet: `{ uid: [deviceId, ...] }`. */
export function subscribeToAllUserDevices(
  onData: (byUid: Record<string, string[]>) => void,
  onError?: (error: Error) => void
): () => void {
  return onValue(
    ref(realtimeDb, 'users'),
    (snapshot) => {
      const value = snapshot.val() as Record<string, { devices?: Record<string, unknown> }> | null;
      const map: Record<string, string[]> = {};
      for (const [uid, entry] of Object.entries(value ?? {})) {
        const devices = entry?.devices ?? {};
        map[uid] = Object.keys(devices).filter((key) => devices[key] === true);
      }
      onData(map);
    },
    (error) => {
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

/** Pair one device with one account. Admin-only by rules. */
export function pairDevice(uid: string, deviceId: string): Promise<void> {
  return set(ref(realtimeDb, `${userDevicesPath(uid)}/${deviceId}`), true);
}

/** Remove one pairing. */
export function unpairDevice(uid: string, deviceId: string): Promise<void> {
  return remove(ref(realtimeDb, `${userDevicesPath(uid)}/${deviceId}`));
}

/**
 * Mirror an account flag into RTDB, which is the only store the database rules
 * can read. Firestore stays the source of truth for the admin console.
 */
export function mirrorAccountFlag(
  uid: string,
  field: 'role' | 'active',
  value: string | boolean
): Promise<void> {
  return set(ref(realtimeDb, `users/${uid}/${field}`), value);
}

/** Drop the whole pair of RTDB mirrors for a deleted account. */
export function removeUserMirror(uid: string): Promise<void> {
  return remove(ref(realtimeDb, `users/${uid}`));
}

/** Append one audit entry. Admin-only by rules. */
export function appendAudit(entry: AuditEntry): Promise<void> {
  return push(ref(realtimeDb, AUDIT_PATH), entry).then(() => undefined);
}

/** Newest audit entries first. */
export function subscribeToAudit(
  onData: (entries: AuditEntry[]) => void,
  limit = 50,
  onError?: (error: Error) => void
): () => void {
  const auditQuery = query(ref(realtimeDb, AUDIT_PATH), limitToLast(limit));
  return onValue(
    auditQuery,
    (snapshot) => {
      const value = snapshot.val() as Record<string, AuditEntry> | null;
      const rows = Object.values(value ?? {});
      onData(rows.sort((a, b) => b.at - a.at));
    },
    (error) => {
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

/**
 * One warning episode, from `/devices/<id>/incidents/<startedAtMs>`.
 *
 * The firmware writes a row when the level becomes warning and closes it when
 * the foot is relieved, so the console lists events rather than seconds.
 */
export interface IncidentEntry {
  /** Node key: the start time in milliseconds. Triage marks key on it. */
  id: string;
  startedAt: number | null;
  endedAt: number | null;
  peakKpa: number | null;
  sustainedDurationSec: number | null;
  maxRiskScore: number | null;
  status: 'open' | 'closed';
}

export function mapIncident(key: string, raw: unknown): IncidentEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const wire = raw as Record<string, unknown>;
  const endedAt = toMillis(wire.ended_at);

  return {
    id: key,
    startedAt: toMillis(wire.started_at) ?? toMillis(key),
    // The firmware writes 0 while the episode is open, so zero is "no end".
    endedAt: endedAt && endedAt > 0 ? endedAt : null,
    peakKpa: toFiniteNumber(wire.peak_kpa),
    sustainedDurationSec: toFiniteNumber(wire.sustained_duration_sec),
    maxRiskScore: toFiniteNumber(wire.max_risk_score),
    status: wire.status === 'closed' ? 'closed' : 'open',
  };
}

/** Newest episodes first. Keys are start times, so the database sorts them. */
export function subscribeToIncidents(
  deviceId: string,
  onData: (incidents: IncidentEntry[]) => void,
  limit = 200,
  onError?: (error: Error) => void
): () => void {
  const incidentQuery = query(
    ref(realtimeDb, deviceIncidentsPath(deviceId)),
    limitToLast(limit)
  );

  return onValue(
    incidentQuery,
    (snapshot) => {
      const value = snapshot.val() as Record<string, unknown> | null;
      const rows = Object.entries(value ?? {})
        .map(([key, raw]) => mapIncident(key, raw))
        .filter((row): row is IncidentEntry => row !== null)
        .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0));
      onData(rows);
    },
    (error) => {
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

export interface TriageMark {
  ackBy: string;
  ackAt: number;
}

export function subscribeToTriage(
  deviceId: string,
  onData: (marks: Record<string, TriageMark>) => void,
  onError?: (error: Error) => void
): () => void {
  return onValue(
    ref(realtimeDb, triagePath(deviceId)),
    (snapshot) => {
      onData((snapshot.val() as Record<string, TriageMark> | null) ?? {});
    },
    (error) => {
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

export function acknowledgeIncident(
  deviceId: string,
  incidentKey: string,
  uid: string
): Promise<void> {
  return set(ref(realtimeDb, `${triagePath(deviceId)}/${incidentKey}`), {
    ackBy: uid,
    ackAt: Date.now(),
  });
}

export function clearIncidentAck(
  deviceId: string,
  incidentKey: string
): Promise<void> {
  return remove(ref(realtimeDb, `${triagePath(deviceId)}/${incidentKey}`));
}

/**
 * Retention scan.
 *
 * A month at 1 Hz is millions of rows; reading the whole path into the tab is
 * what used to crash it. The scan walks the path oldest-first in pages and
 * stops at `maxRows`, so both the count and the archive stay bounded.
 */
const RETENTION_PAGE = 500;
/** Keys per multi-path delete. One request per batch instead of per row. */
const DELETE_BATCH = 500;

/** Rows per archive download. Above this the JSON stops being a file a browser
 * can hold, so the console says so instead of freezing. */
export const ARCHIVE_ROW_LIMIT = 50000;

export interface StaleScan {
  /** Keyed by node id, ready to serialise as the archive. */
  rows: Record<string, unknown>;
  keys: string[];
  /** True when the row cap stopped the scan: more rows qualify than were read. */
  truncated: boolean;
}

/** Timestamp a history row is sorted and pruned by. */
const historyTimestamp = (row: Record<string, unknown>): number | null =>
  toFiniteNumber(row.timestamp);

/** A closed incident is prunable once it ended before the cutoff. */
const incidentTimestamp = (row: Record<string, unknown>): number | null =>
  row.status === 'closed' ? toFiniteNumber(row.ended_at) : null;

async function scanOlderThan(
  basePath: string,
  beforeMs: number,
  maxRows: number,
  timestampOf: (row: Record<string, unknown>) => number | null
): Promise<StaleScan> {
  const rows: Record<string, unknown> = {};
  const keys: string[] = [];
  let lastKey: string | null = null;

  for (;;) {
    const pageQuery = lastKey
      ? query(
          ref(realtimeDb, basePath),
          orderByKey(),
          startAfter(lastKey),
          limitToFirst(RETENTION_PAGE)
        )
      : query(ref(realtimeDb, basePath), orderByKey(), limitToFirst(RETENTION_PAGE));

    const snapshot = await get(pageQuery);
    const page = Object.entries(
      (snapshot.val() as Record<string, unknown> | null) ?? {}
    );
    if (page.length === 0) break;

    let staleInPage = 0;
    for (const [key, raw] of page) {
      const row = (raw ?? {}) as Record<string, unknown>;
      const at = timestampOf(row);
      if (at !== null && at < beforeMs) {
        rows[key] = raw;
        keys.push(key);
        staleInPage += 1;
        if (keys.length >= maxRows) {
          return { rows, keys, truncated: true };
        }
      }
    }

    lastKey = page[page.length - 1][0];
    // Keys are push ids, so once a whole page is newer than the cutoff there is
    // nothing older left behind it.
    if (staleInPage === 0) break;
  }

  return { rows, keys, truncated: false };
}

/** Readings older than `beforeMs`, oldest first, at most `maxRows`. */
export function scanStaleReadings(
  deviceId: string,
  beforeMs: number,
  maxRows = ARCHIVE_ROW_LIMIT
): Promise<StaleScan> {
  return scanOlderThan(
    deviceHistoryPath(deviceId),
    beforeMs,
    maxRows,
    historyTimestamp
  );
}

/** Closed incidents that ended before `beforeMs`. Open ones are never prunable. */
export function scanStaleIncidents(
  deviceId: string,
  beforeMs: number,
  maxRows = ARCHIVE_ROW_LIMIT
): Promise<StaleScan> {
  return scanOlderThan(
    deviceIncidentsPath(deviceId),
    beforeMs,
    maxRows,
    incidentTimestamp
  );
}

/** Delete the given node keys in batches, reporting partial failure honestly. */
export async function deleteKeys(
  basePath: string,
  keys: string[]
): Promise<{ deleted: number; failed: number }> {
  let deleted = 0;
  let failed = 0;

  for (let start = 0; start < keys.length; start += DELETE_BATCH) {
    const batch = keys.slice(start, start + DELETE_BATCH);
    const updates = Object.fromEntries(
      batch.map((key) => [`${basePath}/${key}`, null])
    );
    try {
      await update(ref(realtimeDb), updates);
      deleted += batch.length;
    } catch {
      // A 500-key batch is atomic at the server: either every node in it is
      // gone or none is. The count says which happened.
      failed += batch.length;
    }
  }

  return { deleted, failed };
}

export default {
  READINGS_PATH,
  HISTORY_PATH,
  SENSOR_KEYS,
  subscribeToReadings,
  subscribeToHistory,
  mapReadingPacket,
  mapHistory,
  subscribeToDeviceReadings,
  subscribeToDeviceHistory,
  subscribeToUserDevices,
  subscribeToDeviceIds,
  subscribeToAllUserDevices,
  pairDevice,
  unpairDevice,
  mirrorAccountFlag,
  removeUserMirror,
  appendAudit,
  subscribeToAudit,
  subscribeToIncidents,
  mapIncident,
  subscribeToTriage,
  acknowledgeIncident,
  clearIncidentAck,
  scanStaleReadings,
  scanStaleIncidents,
  deleteKeys,
};
