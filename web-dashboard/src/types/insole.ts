/**
 * Shared types for the data contract between the ESP32 firmware and the
 * dashboard.
 *
 * The firmware pushes one JSON packet per sample to Firebase RTDB; the
 * dashboard reads it back. Nothing else checks that both sides agree — there
 * is no server to validate the shape — so this file is the single place that
 * states what the wire carries. firmware/src/main.cpp builds the same field
 * names; keep the two in step.
 */

/** The two clinical risk categories, worst last. */
export type RiskLevel = 'safe' | 'warning';

/**
 * The five plantar sensor sites, medial to lateral across the forefoot with the
 * heel last. This order is the anatomical order the dashboard renders and the
 * order the firmware's `s1_*` … `s5_*` field names follow.
 */
export const SENSOR_SITES = ['hallux', 'mt1', 'mt3', 'mt5', 'heel'] as const;

export type SensorSite = (typeof SENSOR_SITES)[number];

/** One pressure value per sensor site, without any derived field. */
export type SensorMap = Record<SensorSite, number>;

/**
 * Which foot a board sits in.
 *
 * A patient wears one board per foot, and the flashing convention names them
 * `insole-01` (left) and `insole-02` (right). Anything else is a board whose
 * side nobody stated, and guessing would put a footprint on the wrong foot.
 */
export type FootSide = 'left' | 'right';

/** What the dashboard knows about one foot's board right now. */
export interface FootReading {
  /** True when a paired board belongs to this foot. */
  fitted: boolean;
  /**
   * Latest sample from that board, or null when the board is paired but has not
   * sent a packet yet. Null is "not measured", never zero kPa.
   */
  readings: SensorMap | null;
}

/** The five sites plus the duration derived from them. */
export interface SensorReadings extends SensorMap {
  sustainedDuration: number;
}

/**
 * The raw packet as it arrives from `readings/latest` or one push under
 * `readings/history`.
 *
 * Every field is `unknown` on purpose. The device is a trust boundary: an
 * out-of-date firmware, a hand-edited database entry, or a mistyped field can
 * put anything here. The mappers coerce each field defensively; typing them as
 * `number` would only move the lie into the compiler.
 *
 * `forefoot_kpa` and `heel_kpa` are the legacy 3-region fields. The 5-site
 * firmware still sends them as derived values so older readers keep working;
 * `midfoot_kpa` has no site and is only read from legacy packets.
 */
export interface WireReadingPacket {
  deviceId?: unknown;
  timestamp?: unknown;
  s1_hallux_kpa?: unknown;
  s2_mt1_kpa?: unknown;
  s3_mt3_kpa?: unknown;
  s4_mt5_kpa?: unknown;
  s5_heel_kpa?: unknown;
  forefoot_kpa?: unknown;
  midfoot_kpa?: unknown;
  heel_kpa?: unknown;
  sustained_duration_sec?: unknown;
  risk_score?: unknown;
  risk_status?: unknown;
  battery_percent?: unknown;
  [key: string]: unknown;
}

/**
 * One packet after validation. This is what the rest of the app consumes.
 *
 * Nullable fields mean "the device did not send a usable value", which the UI
 * must render as unknown rather than as zero.
 */
export interface MappedReading {
  readings: SensorReadings;
  peakPressure: number;
  riskLevel: RiskLevel | null;
  riskScore: number | null;
  batteryPercent: number | null;
  deviceId: string | null;
  /** Epoch milliseconds, or null when no plausible time was sent. */
  timestamp: number | null;
}

/** A history row: a validated packet plus its push key. */
export interface HistoryEntry extends MappedReading {
  id: string;
}

/**
 * Clinical thresholds, in kPa and seconds.
 *
 * Constants, not settings: the dashboard and the firmware compile the same
 * numbers, so there is no editor and no runtime override to drift from them.
 */
export interface RiskThresholds {
  warningKpa: number;
}

/**
 * The Realtime Database surface InsoleContext consumes. The provider receives
 * this instead of importing the service, so tests inject a stub and the
 * wiring can be re-pointed without touching the context. Only the readings
 * feed is required; the history subscription is optional so a minimal stub
 * still satisfies the contract.
 */
export interface InsoleTransport {
  /**
   * Device-scoped ingestion. When a user has a paired device, the provider
   * prefers these over the legacy single-tenant paths.
   */
  subscribeToDeviceReadings?: (
    deviceId: string,
    onData: (reading: MappedReading) => void,
    onError?: (error: Error) => void
  ) => () => void;
  subscribeToDeviceHistory?: (
    deviceId: string,
    onData: (rows: HistoryEntry[]) => void,
    onError?: (error: Error) => void,
    limit?: number
  ) => () => void;
  subscribeToReadings: (
    onData: (reading: MappedReading) => void,
    onError?: (error: Error) => void
  ) => () => void;
  subscribeToHistory?: (
    onData: (rows: HistoryEntry[]) => void,
    onError?: (error: Error) => void,
    limit?: number
  ) => () => void;
}
