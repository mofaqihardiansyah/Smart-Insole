import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { RISK_THRESHOLDS, alignScoreToLevel, inferRisk, levelFromScore } from '../utils/randomForestRisk';
import { playAlertBeep, stopAlertBeep } from '../utils/audioAlert';
import * as defaultTransport from '../services/firebaseRealtime';
import { SENSOR_SITES } from '../types/insole';
import type {
  FootReading,
  FootSide,
  HistoryEntry,
  InsoleTransport,
  MappedReading,
  RiskLevel,
  RiskThresholds,
  SensorMap,
} from '../types/insole';
import { deviceSide, otherSide } from '../utils/deviceSide';
import { incidentsFromHistory, type StoredIncident } from '../utils/incidents';

/**
 * InsoleContext: the single source of live insole state for the whole app.
 *
 * There is exactly ONE ingestion source: FIREBASE, the Realtime Database
 * listener at `readings/latest`, carrying the real insole hardware's samples.
 * The demo scenario generator that used to sit beside it was removed on
 * purpose: a device the app falls back to fabricating numbers for is not a
 * monitoring tool, and the dashboard must never show a reading the patient's
 * foot did not produce. When no device answers, the app says so - connection
 * state `connecting`, then `error` - and shows an empty dashboard instead.
 *
 * One effect derives sustained duration, risk and history from the incoming
 * sample, so there is exactly one place where a reading becomes a risk
 * verdict.
 *
 * Risk verdict precedence: when the device publishes its own `risk_status` /
 * `risk_score`, those win, because the firmware measured the foot. The
 * client only runs its own RF inference when the device has not sent a verdict.
 */

/** One sample travelling down the ingestion pipeline. */
export interface LiveSample {
  readings: SensorMap;
  deviceRiskLevel: RiskLevel | null;
  deviceRiskScore: number | null;
  batteryPercent: number | null;
  timestamp: number | null;
}

/** One buffered sample: the reading plus what was derived from it. */
export interface HistoryRecord {
  readings: SensorMap & { sustainedDuration: number };
  peakPressure: number;
  risk: RiskLevel;
  score: number;
  timestamp: number;
}

/** A logged risk transition (never `safe`). */
export interface IncidentLog {
  type: RiskLevel;
  readings: HistoryRecord['readings'];
  score: number;
  timestamp: number;
}

/** Where the device feed currently stands. */
export type ConnectionState = 'idle' | 'connecting' | 'live' | 'error';

/** Everything `useInsole()` hands its callers. */
export interface InsoleContextValue {
  readings: SensorMap & { sustainedDuration: number };
  peakPressure: number;
  risk: RiskLevel;
  riskScore: number;
  severity: number;
  reconnect: () => void;
  connectionState: ConnectionState;
  sourceReason: string | null;
  isLive: boolean;
  batteryPercent: number | null;
  /**
   * The clinical constants the risk engine runs on. Read-only: the same
   * numbers are compiled into the firmware, and changing one side without the
   * other would make the dashboard disagree with the device that measured the
   * foot. There is no editor, and no runtime override.
   */
  thresholds: RiskThresholds;
  history: HistoryRecord[];
  incidentLogs: IncidentLog[];
  /**
   * The incident register rebuilt from `readings/history`, newest last.
   *
   * Kept apart from `incidentLogs` on purpose: that live register drives the
   * alert modal and the unread count, so replaying stored incidents into it
   * would resurface an old alert on every refresh.
   */
  storedIncidents: StoredIncident[];
  unreadIncidentCount: number;
  acknowledgeIncidents: () => void;
  alertOpen: boolean;
  isMuted: boolean;
  toggleMute: () => void;
  language: string;
  setLanguage: React.Dispatch<React.SetStateAction<string>>;
  /**
   * The paired board this provider is reading (`insole-01`, `insole-02`, …),
   * or null on the public pages. Exposed so views that draw a body part can
   * say which foot the numbers belong to instead of guessing.
   */
  deviceId: string | null;
  /**
   * Both feet, side by side, for views that draw a body part — today the
   * pressure map.
   *
   * Read-only and deliberately narrow: `readings`, `risk`, `history`, the
   * incident log and the alarm stay owned by the board selected in the header.
   * Widening them to two feet would change what an alarm means, which is a
   * separate decision.
   *
   * Null when the selected board's id does not name a foot: the map then draws
   * one sole rather than guessing which side the numbers belong to.
   */
  readingsBySide: Record<FootSide, FootReading> | null;
  setReadings: (nextReadings: Partial<SensorMap>) => void;
}

export const InsoleContext = createContext<InsoleContextValue | undefined>(undefined);

/** Ring buffer length for the live chart. */
export const HISTORY_LIMIT = 30;

/** localStorage key for the "mark as read" marker. */
const ACKNOWLEDGED_KEY = "incidentsAcknowledgedAt";

const readAcknowledgedAt = (): number => {
  try {
    const value = Number(localStorage.getItem(ACKNOWLEDGED_KEY));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
};

/**
 * How many stored rows to pull from `readings/history` for the register.
 *
 * The firmware pushes once a second, so 200 rows is a little over three
 * minutes of monitoring — enough to survive a refresh without pulling the
 * whole, unbounded database node.
 */
export const STORED_HISTORY_LIMIT = 200;

/**
 * How long to wait for the first device packet before declaring the connection
 * dead. Long enough for a slow mobile network, short enough that nobody sits in
 * front of an empty dashboard.
 */
export const FIREBASE_GRACE_MS = 4000;

/**
 * Two device packets further apart than this never formed a sustained run.
 * The firmware pushes once per second, so a wider gap means a WiFi drop, a
 * reboot or a page reload sat between them — offline minutes must not count
 * as sustained pressure on a diabetic foot.
 */
export const MAX_PACKET_GAP_MS = 3000;

const ZERO_READINGS: SensorMap = { hallux: 0, mt1: 0, mt3: 0, mt5: 0, heel: 0 };

/** One sample travelling down the ingestion pipeline. */
const INITIAL_SAMPLE: LiveSample = Object.freeze({
  readings: ZERO_READINGS,
  deviceRiskLevel: null,
  deviceRiskScore: null,
  batteryPercent: null,
  timestamp: null,
});

export const peakOf = (readings: SensorMap): number =>
  Math.max(...SENSOR_SITES.map((site) => Number(readings[site]) || 0));

/**
 * Sustained duration is counted in consecutive samples, walking backwards
 * from the newest sample. One buffered sample is one real second because the
 * firmware pushes at the same cadence it samples (FIREBASE_PUSH_MS =
 * SAMPLE_INTERVAL_MS = 1000 ms). A sample below the threshold resets it to
 * zero, and so does a packet gap longer than MAX_PACKET_GAP_MS: offline
 * minutes are not sustained pressure.
 *
 * Durasi tidak menaikkan level; ia dilaporkan sebagai lama tekanan sudah
 * tinggi, dan menjadi fitur `sustained` saat inferensi.
 *
 * @param {Array<{ readings: object, timestamp?: number|null }>} previousHistory
 * @param {number} currentMax peak pressure of the incoming sample
 * @param {object} [thresholds]
 * @param {number|null} [currentTimestamp] wall-clock ms of the incoming sample
 * @returns {{ warningDuration: number }}
 */
export const measureSustainedDurations = (
  previousHistory: Array<Pick<HistoryRecord, 'readings' | 'timestamp'>>,
  currentMax: number,
  thresholds: RiskThresholds = RISK_THRESHOLDS,
  currentTimestamp: number | null = null
): { warningDuration: number } => {
  const { warningKpa } = thresholds;
  let warningDuration = 0;

  // The firmware pushes once per second, so two packets further apart than
  // this did not form a run — a WiFi drop, a reboot, or a page reload sat in
  // between.
  const breaksRun = (
    newerTimestamp: number | null,
    olderTimestamp: number | null
  ) =>
    newerTimestamp != null &&
    olderTimestamp != null &&
    newerTimestamp - olderTimestamp > MAX_PACKET_GAP_MS;

  if (currentMax >= warningKpa) {
    warningDuration = 1;
    const newest = previousHistory[previousHistory.length - 1];
    if (!breaksRun(currentTimestamp, newest?.timestamp)) {
      for (let i = previousHistory.length - 1; i >= 0; i -= 1) {
        const newerTimestamp =
          i === previousHistory.length - 1
            ? currentTimestamp
            : previousHistory[i + 1].timestamp;
        if (breaksRun(newerTimestamp, previousHistory[i].timestamp)) break;
        if (peakOf(previousHistory[i].readings) < warningKpa) break;
        warningDuration += 1;
      }
    }
  }

  return { warningDuration };
};

const readStoredLanguage = () => {
  try {
    // Indonesian is the only shipped language, so a preference left over from
    // an earlier build must not decide what this app renders. Force the
    // contract value and correct the stored copy so later readers agree.
    localStorage.setItem('language', 'id');
  } catch {
    /* storage unavailable (private mode); the default still applies */
  }
  return 'id';
};

/**
 * @param {object} props
 * @param {React.ReactNode} props.children
 * @param {boolean} [props.autoConnect=false]
 *   When true the provider attempts a Firebase connection on mount. When the
 *   device never answers it sits on `connecting` and then `error` with the
 *   retry button. It never invents readings. Tests leave this off so they
 *   never open a socket.
 * @param {object} [props.transport]
 *   Injectable Realtime Database transport. Defaults to the real service; tests
 *   pass a stub.
 */
export const InsoleProvider = ({
  children,
  autoConnect = false,
  transport = defaultTransport,
  deviceId = null,
  deviceIds = [],
}: {
  children: React.ReactNode;
  autoConnect?: boolean;
  transport?: InsoleTransport;
  /** Paired device to read. Null keeps the legacy single-tenant paths. */
  deviceId?: string | null;
  /** Every board paired to the account, so the map can read the other foot. */
  deviceIds?: string[];
}) => {
  const [sample, setSample] = useState<LiveSample>(INITIAL_SAMPLE);
  const [sustainedDuration, setSustainedDuration] = useState(0);
  const [risk, setRisk] = useState<RiskLevel>('safe');
  const [riskScore, setRiskScore] = useState(0);
  const [severity, setSeverity] = useState(0);
  const [connectionState, setConnectionState] = useState<ConnectionState>(
    autoConnect ? 'connecting' : 'idle'
  );
  const [sourceReason, setSourceReason] = useState<string | null>(null);
  const [batteryPercent, setBatteryPercent] = useState<number | null>(null);
  // Clinical constants, identical to the firmware's compiled thresholds. No
  // editor, no localStorage override, no fleet config: a dashboard that could
  // move the boundary without reflashing the device would disagree with it.
  const thresholds: RiskThresholds = RISK_THRESHOLDS;
  const [isMuted, setIsMuted] = useState(() => {
    try {
      return localStorage.getItem('isMuted') === 'true';
    } catch {
      return false;
    }
  });
  const [language, setLanguage] = useState<string>(readStoredLanguage);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [incidentLogs, setIncidentLogs] = useState<IncidentLog[]>([]);
  // Raw rows from `readings/history`. The incidents are derived, not stored:
  // the same rows re-derive under a new threshold like the live path does.
  const [storedHistory, setStoredHistory] = useState<HistoryEntry[]>([]);
  const [acknowledgedAt, setAcknowledgedAt] = useState(readAcknowledgedAt);
  /**
   * Bumped by `reconnect`. The subscription effect is keyed on it, so asking
   * for a new subscription actually tears the old listener down and opens a
   * new one.
   */
  const [connectNonce, setConnectNonce] = useState(0);

  /**
   * Which foot the selected board is on, and which board sits on the other one.
   *
   * Both come from the flashing convention in `utils/deviceSide`; a board whose
   * id names no foot has no side, and then no second channel is opened — the
   * map draws one sole instead of inventing a foot.
   */
  const activeSide: FootSide | null = deviceSide(deviceId);
  const partnerId = activeSide
    ? deviceIds.find(
        (id) => id !== deviceId && deviceSide(id) === otherSide(activeSide)
      ) ?? null
    : null;

  /**
   * The other foot's latest packet.
   *
   * This second channel is deliberately narrow: it feeds the pressure map and
   * nothing else. It never touches `readings`, `risk`, `history`, the incident
   * log or the connection state — those belong to the board selected in the
   * header, and letting a quiet left foot blank a live right one would be
   * worse than the gap it fills.
   */
  const [partner, setPartner] = useState<{
    side: FootSide;
    readings: SensorMap;
  } | null>(null);

  const historyRef = useRef<HistoryRecord[]>([]);
  const previousRiskRef = useRef<RiskLevel>('safe');
  // Identity of the last processed sample. Seeded with the initial sample so
  // the mount render is not treated as a reading, and StrictMode's
  // double-invoked effect cannot append a duplicate.
  const lastProcessedRef = useRef<LiveSample>(INITIAL_SAMPLE);

  /* ------------------------------ persistence ----------------------------- */

  useEffect(() => {
    try {
      localStorage.setItem('isMuted', String(isMuted));
    } catch {
      /* storage unavailable (private mode); mute simply will not persist */
    }
  }, [isMuted]);

  useEffect(() => {
    try {
      localStorage.setItem('language', language);
    } catch {
      /* ignore */
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }
  }, [language]);

  /* ---------------------------- device switch ------------------------------ */

  /**
   * Switching feet must not leave the previous foot's numbers on screen while
   * the new subscription opens (up to FIREBASE_GRACE_MS). Keyed on `deviceId`
   * alone: `reconnect` keeps the last reading on purpose, so a retry does not
   * blank a live dashboard.
   */
  useEffect(() => {
    setSample(INITIAL_SAMPLE);
    lastProcessedRef.current = INITIAL_SAMPLE;
    setSustainedDuration(0);
    setRisk('safe');
    setRiskScore(0);
    setSeverity(0);
    setBatteryPercent(null);
    historyRef.current = [];
    setHistory([]);
    setIncidentLogs([]);
    setStoredHistory([]);
    previousRiskRef.current = 'safe';
    setSourceReason(null);
    setConnectionState(autoConnect ? 'connecting' : 'idle');
  }, [deviceId, autoConnect]);

  /* -------------------------------- firebase ------------------------------- */

  useEffect(() => {
    if (!autoConnect) return undefined;

    setConnectionState('connecting');
    let unsubscribe = () => {};

    const onData = (reading: MappedReading) => {
      setConnectionState('live');
      setSourceReason(null);
      setBatteryPercent(reading.batteryPercent ?? null);
      setSample({
        readings: {
          hallux: reading.readings.hallux,
          mt1: reading.readings.mt1,
          mt3: reading.readings.mt3,
          mt5: reading.readings.mt5,
          heel: reading.readings.heel,
        },
        deviceRiskLevel: reading.riskLevel,
        deviceRiskScore: reading.riskScore,
        batteryPercent: reading.batteryPercent ?? null,
        timestamp: reading.timestamp ?? Date.now(),
      });
    };

    const onError = (error: Error) => {
      // A device we trust has gone quiet: say so, and wait for the next real
      // packet or the retry button. The old behaviour silently fell back to a
      // fabricated reading stream here; that trade (WR-02) was reversed when
      // the simulator was removed. An empty, honest dashboard beats a full,
      // invented one.
      setConnectionState('error');
      setSourceReason(error?.message || 'firebase-error');
    };

    try {
      unsubscribe =
        deviceId && transport.subscribeToDeviceReadings
          ? transport.subscribeToDeviceReadings(deviceId, onData, onError)
          : transport.subscribeToReadings(onData, onError);
    } catch (error) {
      onError(error instanceof Error ? error : new Error(String(error)));
    }

    const graceTimer = setTimeout(() => {
      setConnectionState((prev) => (prev === 'live' ? prev : 'error'));
      setSourceReason((prev) => prev || 'no-device-data');
    }, FIREBASE_GRACE_MS);

    return () => {
      clearTimeout(graceTimer);
      unsubscribe?.();
    };
  }, [transport, autoConnect, connectNonce, deviceId]);

  /**
   * Stored history: the register that survives a reload.
   *
   * Read-only, and deliberately quiet on failure — the readings feed is what
   * owns the connection state, and an unreadable history must not turn a live
   * dashboard into an error screen. Keyed on `connectNonce` so the page's
   * "reload" control refreshes the register too.
   */
  useEffect(() => {
    const deviceHistory = deviceId
      ? transport.subscribeToDeviceHistory
      : undefined;
    if (!autoConnect || (!deviceHistory && typeof transport.subscribeToHistory !== 'function')) {
      return undefined;
    }
    let unsubscribe = () => {};
    try {
      const onRows = (rows: HistoryEntry[]) => setStoredHistory(rows);
      unsubscribe = deviceId && deviceHistory
        ? deviceHistory(deviceId, onRows, undefined, STORED_HISTORY_LIMIT)
        : transport.subscribeToHistory!(onRows, undefined, STORED_HISTORY_LIMIT);
    } catch {
      /* denied or unconfigured: the register stays as whatever is in memory */
    }
    return () => unsubscribe?.();
  }, [transport, autoConnect, connectNonce, deviceId]);

  /**
   * Second channel: the board on the other foot.
   *
   * Opened only when the selected board's side is known and a board for the
   * opposite foot is paired. Errors are swallowed on purpose — a failed second
   * subscription leaves one sole waiting for data, which the map says out loud;
   * it must not turn a working dashboard into an error screen.
   */
  useEffect(() => {
    setPartner(null);
    if (!autoConnect || !partnerId || !transport.subscribeToDeviceReadings) {
      return undefined;
    }
    const side = deviceSide(partnerId);
    if (!side) return undefined;

    let unsubscribe = () => {};
    try {
      unsubscribe = transport.subscribeToDeviceReadings(
        partnerId,
        (reading: MappedReading) => {
          setPartner({
            side,
            readings: {
              hallux: reading.readings.hallux,
              mt1: reading.readings.mt1,
              mt3: reading.readings.mt3,
              mt5: reading.readings.mt5,
              heel: reading.readings.heel,
            },
          });
        },
        () => {
          /* the map keeps saying "waiting for data" for that foot */
        }
      );
    } catch {
      /* denied or unconfigured: one sole stays unmeasured */
    }
    return () => unsubscribe?.();
  }, [transport, autoConnect, connectNonce, partnerId]);

  /* ------------------------------ ingestion ------------------------------- */

  // Single ingestion effect. It is keyed on the sample only — the thresholds
  // are constants now — and everything it derives is written to *other* state,
  // so it cannot re-trigger itself.
  useEffect(() => {
    if (sample === lastProcessedRef.current) return;
    lastProcessedRef.current = sample;

    const readings = sample.readings;
    const currentMax = peakOf(readings);
    const { warningDuration } = measureSustainedDurations(
      historyRef.current,
      currentMax,
      thresholds,
      sample.timestamp ?? null
    );

    const inference = inferRisk({
      peakPressure: currentMax,
      sustainedDuration: warningDuration,
      thresholds,
    });

    // Device verdict wins when present — as a PAIR, always inside one band. A
    // packet may carry a level without a score (or the reverse); the missing
    // half is derived from the present one. The score is then clamped into its
    // level's band, because a legacy device can still send 90 (the old danger
    // band) and the chip may only show two levels now: a "Waspada" chip beside
    // a 90 would claim more urgency than the product has.
    const level =
      sample.deviceRiskLevel ??
      (sample.deviceRiskScore != null
        ? levelFromScore(sample.deviceRiskScore)
        : inference.level);
    const score = alignScoreToLevel(
      sample.deviceRiskScore ?? inference.score,
      level
    );

    setSustainedDuration(warningDuration);
    setRisk(level);
    setRiskScore(score);
    setSeverity(inference.severity);

    const sampleReadings = { ...readings, sustainedDuration: warningDuration };
    const record = {
      readings: sampleReadings,
      peakPressure: currentMax,
      risk: level,
      score,
      timestamp: sample.timestamp ?? Date.now(),
    };

    const nextHistory = [...historyRef.current, record];
    if (nextHistory.length > HISTORY_LIMIT) {
      nextHistory.splice(0, nextHistory.length - HISTORY_LIMIT);
    }

    historyRef.current = nextHistory;
    setHistory(nextHistory);

    if (level !== previousRiskRef.current && level !== 'safe') {
      setIncidentLogs((prevLogs) => [
        ...prevLogs,
        { type: level, readings: sampleReadings, score, timestamp: record.timestamp },
      ]);
    }
    previousRiskRef.current = level;
  }, [sample]);

  /* -------------------------------- audio --------------------------------- */

  // Audio needs a user gesture before the browser will let it start. The mute
  // toggle doubles as that gesture, so an alert triggered before any
  // interaction still appears visually and in the incident log.
  useEffect(() => {
    try {
      if (risk === 'safe') {
        stopAlertBeep();
        return;
      }
      playAlertBeep(isMuted);
    } catch {
      /* audio is a nicety; never let it break the dashboard */
    }
  }, [risk, isMuted]);

  /* ------------------------------- actions -------------------------------- */

  const toggleMute = useCallback(() => setIsMuted((prev) => !prev), []);

  /**
   * Ask the device feed again, right now.
   *
   * This is what a retry button calls. Firebase is the only source, so the
   * retry re-opens the subscription by bumping the nonce: the subscription
   * effect is keyed on it, and without the bump a retry after an explicit
   * failure would be a dead control.
   */
  const reconnect = useCallback(() => {
    setConnectNonce((prev) => prev + 1);
  }, []);

  /**
   * Raw ingestion path: used by tests, and available for a future on-device
   * manual reading entry.
   */
  const setReadings = useCallback((nextReadings: Partial<SensorMap>) => {
    setSample({
      readings: {
        hallux: Number(nextReadings?.hallux) || 0,
        mt1: Number(nextReadings?.mt1) || 0,
        mt3: Number(nextReadings?.mt3) || 0,
        mt5: Number(nextReadings?.mt5) || 0,
        heel: Number(nextReadings?.heel) || 0,
      },
      deviceRiskLevel: null,
      deviceRiskScore: null,
      batteryPercent: null,
      timestamp: Date.now(),
    });
  }, []);

  const acknowledgeIncidents = useCallback(() => {
    const next = incidentLogs.length
      ? incidentLogs[incidentLogs.length - 1].timestamp
      : Date.now();
    setAcknowledgedAt(next);
    // Persisted so a reload does not resurrect alerts the carer already read.
    // Per browser: the device has no write path.
    try {
      localStorage.setItem(ACKNOWLEDGED_KEY, String(next));
    } catch {
      /* private mode: the marker still holds for this session */
    }
  }, [incidentLogs]);

  /* ------------------------------- derived -------------------------------- */

  const readings = useMemo(
    () => ({ ...sample.readings, sustainedDuration }),
    [sample.readings, sustainedDuration]
  );

  const peakPressure = useMemo(() => peakOf(sample.readings), [sample.readings]);

  // The register rebuilt from stored rows. Re-derives when a threshold
  // changes, exactly like the live ingestion effect does.
  const storedIncidents = useMemo(
    () => incidentsFromHistory(storedHistory, thresholds),
    [storedHistory, thresholds]
  );

  const latestIncident = incidentLogs.length
    ? incidentLogs[incidentLogs.length - 1]
    : null;

  const unreadIncidentCount = useMemo(
    () => incidentLogs.filter((log) => log.timestamp > acknowledgedAt).length,
    [incidentLogs, acknowledgedAt]
  );

  // The early-warning modal opens when the foot is not safe and the current
  // incident has not been acknowledged.
  const alertOpen =
    risk !== 'safe' &&
    latestIncident !== null &&
    latestIncident.timestamp > acknowledgedAt;

  const isLive = connectionState === 'live';

  /**
   * Both feet for the map. The selected board keeps its own channel; the other
   * foot is only as current as the second subscription above.
   *
   * `readings: null` means the board exists but has not measured yet — the map
   * says "waiting for data" instead of drawing five 0 kPa dots that were never
   * taken.
   */
  const readingsBySide = useMemo<Record<FootSide, FootReading> | null>(() => {
    if (!activeSide) return null;
    const own: FootReading = {
      fitted: true,
      readings: sample === INITIAL_SAMPLE ? null : sample.readings,
    };
    const mateSide = otherSide(activeSide);
    const mate: FootReading = {
      fitted: Boolean(partnerId),
      readings: partner?.side === mateSide ? partner.readings : null,
    };
    return activeSide === 'left'
      ? { left: own, right: mate }
      : { left: mate, right: own };
  }, [activeSide, partnerId, partner, sample]);

  const contextValue: InsoleContextValue = {
    // Live data
    readings,
    peakPressure,
    risk,
    riskScore,
    severity,
    reconnect,
    connectionState,
    sourceReason,
    isLive,
    batteryPercent,
    // Thresholds: clinical constants, identical to the firmware's
    thresholds,
    // Alerts and history
    history,
    incidentLogs,
    storedIncidents,
    unreadIncidentCount,
    acknowledgeIncidents,
    alertOpen,
    // Preferences
    isMuted,
    toggleMute,
    language,
    setLanguage,
    // Which board these numbers came from
    deviceId,
    readingsBySide,
    // Escape hatch for tests and manual entry
    setReadings,
  };

  return (
    <InsoleContext.Provider value={contextValue}>
      {children}
    </InsoleContext.Provider>
  );
};

export const useInsole = (): InsoleContextValue => {
  const context = useContext(InsoleContext);
  if (context === undefined) {
    throw new Error('useInsole must be used within an InsoleProvider');
  }
  return context;
};

export default InsoleProvider;
