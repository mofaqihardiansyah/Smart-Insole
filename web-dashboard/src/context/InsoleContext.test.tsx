import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import React from 'react';
import { InsoleProvider, useInsole, measureSustainedDurations, MAX_PACKET_GAP_MS } from './InsoleContext';
import type { HistoryRecord, InsoleContextValue } from './InsoleContext';
import type { SensorMap } from '../types/insole';
import type { HistoryEntry, InsoleTransport, MappedReading } from '../types/insole';
import { t } from '../utils/i18n';

/**
 * The context is consumed by a test child component; the latest context object
 * is mirrored into `ctxRef` so tests can call setters without ever invoking
 * `useContext` outside of a React component.
 */
const ctxRef = { current: null as InsoleContextValue | null };

const ctx = (): InsoleContextValue => {
  if (!ctxRef.current) throw new Error('the InsoleProvider is not mounted');
  return ctxRef.current;
};

const TestComponent = () => {
  const ctx = useInsole();
  ctxRef.current = ctx;
  return (
    <div>
      <span data-testid="readings">{JSON.stringify(ctx.readings)}</span>
      <span data-testid="risk">{ctx.risk}</span>
      <span data-testid="riskLabel">{t(`risk.${ctx.risk}`, ctx.language)}</span>
      <span data-testid="riskScore">{String(ctx.riskScore)}</span>
      <span data-testid="severity">{String(ctx.severity)}</span>
      <span data-testid="peakPressure">{String(ctx.peakPressure)}</span>
      <span data-testid="connectionState">{ctx.connectionState}</span>
      <span data-testid="isMuted">{String(ctx.isMuted)}</span>
      <span data-testid="language">{ctx.language}</span>
      <span data-testid="warningKpa">{String(ctx.thresholds.warningKpa)}</span>
      <span data-testid="historyLength">{String(ctx.history.length)}</span>
      <span data-testid="historyFirst">
        {ctx.history.length ? JSON.stringify(ctx.history[0]) : ''}
      </span>
      <span data-testid="historyLast">
        {ctx.history.length
          ? JSON.stringify(ctx.history[ctx.history.length - 1])
          : ''}
      </span>
      <span data-testid="incidentTypes">
        {JSON.stringify(ctx.incidentLogs.map((log) => log.type))}
      </span>
      <span data-testid="storedIncidentTypes">
        {JSON.stringify(ctx.storedIncidents.map((log) => log.type))}
      </span>
      <span data-testid="alertOpen">{String(ctx.alertOpen)}</span>
    </div>
  );
};

/**
 * A stub Realtime Database transport. Tests must never open a socket, so the
 * provider is always given this instead of the real service.
 */
const stubTransport: InsoleTransport = {
  subscribeToReadings: () => () => {},
  subscribeToHistory: () => () => {},
};

const renderProvider = (props: { autoConnect?: boolean } = {}) =>
  render(
    <InsoleProvider transport={stubTransport} {...props}>
      <TestComponent />
    </InsoleProvider>
  );

const text = (testId: string): string => screen.getByTestId(testId).textContent ?? '';
const currentReadings = () => JSON.parse(text('readings'));
const setReadings = (next: Partial<SensorMap>) =>
  act(() => {
    ctx().setReadings(next);
  });
const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

describe('InsoleProvider', () => {
  beforeEach(() => {
    localStorage.clear();
    ctxRef.current = null;
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it('initializes with default values', () => {
    renderProvider();

    expect(currentReadings()).toEqual({
      hallux: 0, mt1: 0, mt3: 0, mt5: 0, heel: 0,
      sustainedDuration: 0,
    });
    expect(text('risk')).toBe('safe');
    expect(text('riskLabel')).toBe('Aman'); // t('risk.safe', 'id')
    expect(text('riskScore')).toBe('0');
    expect(text('peakPressure')).toBe('0');
    // No simulator exists: an unconnected provider is an idle one, not a
    // fabricated one.
    expect(text('connectionState')).toBe('idle');
    expect(text('isMuted')).toBe('false');
    expect(text('language')).toBe('id');
    expect(text('warningKpa')).toBe('45');
    expect(text('historyLength')).toBe('0');
    expect(text('incidentTypes')).toBe('[]');
  });

  it('starts connecting when autoConnect is on', () => {
    renderProvider({ autoConnect: true });

    // The app asks for Firebase on mount; with no device answering it reports
    // the connection as failed rather than showing zeros as readings.
    expect(text('connectionState')).toBe('connecting');
  });

  it('forces Indonesian and corrects the stored language when hydration finds a foreign value', () => {
    localStorage.setItem('language', 'en');
    localStorage.setItem('isMuted', 'true');

    renderProvider();

    expect(text('language')).toBe('id');
    expect(text('isMuted')).toBe('true');
    expect(text('riskLabel')).toBe('Aman'); // t('risk.safe', 'id')
    // The migration writes the forced value back, so any later reader in this
    // session agrees with the copy that is on screen.
    expect(localStorage.getItem('language')).toBe('id');
    expect(document.documentElement.lang).toBe('id');
  });

  it('falls back to Indonesian when a stored language value is invalid', () => {
    localStorage.setItem('language', 'fr');

    renderProvider();

    expect(text('language')).toBe('id');
  });

  it('survives storage that refuses writes and still forces Indonesian', () => {
    // Private-mode storage throws on write. A migration that wrote without
    // catching would break the provider's first render, which is a white
    // screen rather than a language preference.
    const originalStorage = globalThis.localStorage;
    const seeded = new Map([['language', 'en']]);
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (key: string) =>
          seeded.has(String(key)) ? seeded.get(String(key)) : null,
        setItem: () => {
          throw new Error('storage is read-only');
        },
        removeItem: (key: string) => seeded.delete(String(key)),
        clear: () => seeded.clear(),
        key: (index: number) => Array.from(seeded.keys())[index] ?? null,
        get length() {
          return seeded.size;
        },
      },
      configurable: true,
      writable: true,
    });

    try {
      expect(() => renderProvider()).not.toThrow();
      expect(text('language')).toBe('id');
      expect(text('riskLabel')).toBe('Aman');
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        value: originalStorage,
        configurable: true,
        writable: true,
      });
    }
  });

  it('forces Indonesian on a second mount without depending on the first', () => {
    localStorage.setItem('language', 'en');
    const first = renderProvider();
    expect(text('language')).toBe('id');
    first.unmount();

    localStorage.setItem('language', 'en');
    renderProvider();
    expect(text('language')).toBe('id');
  });

  it('persists language and mute changes back to localStorage', () => {
    renderProvider();

    expect(localStorage.getItem('language')).toBe('id');
    expect(localStorage.getItem('isMuted')).toBe('false');

    act(() => {
      ctx().setLanguage('en');
    });
    expect(localStorage.getItem('language')).toBe('en');
    expect(text('language')).toBe('en');

    act(() => {
      ctx().toggleMute();
    });
    expect(localStorage.getItem('isMuted')).toBe('true');

    act(() => {
      ctx().toggleMute();
    });
    expect(localStorage.getItem('isMuted')).toBe('false');
  });

  it('classifies risk transitions safe -> warning -> safe with sustained duration', () => {
    renderProvider();

    expect(text('risk')).toBe('safe');

    // 48 kPa peak: above the 45 kPa warning limit
    setReadings({ hallux: 48, mt1: 0, mt3: 22, mt5: 0, heel: 18 });
    expect(text('risk')).toBe('warning');
    expect(text('riskLabel')).toBe('Waspada'); // t('risk.warning', 'id')
    expect(Number(text('riskScore'))).toBeGreaterThanOrEqual(48);
    expect(Number(text('riskScore'))).toBeLessThanOrEqual(74);
    expect(currentReadings().sustainedDuration).toBe(1);
    expect(text('incidentTypes')).toBe('["warning"]');

    // One more second above the warning limit extends the sustained duration
    setReadings({ hallux: 48, mt1: 0, mt3: 25, mt5: 0, heel: 20 });
    expect(text('risk')).toBe('warning');
    expect(currentReadings().sustainedDuration).toBe(2);
    expect(text('historyLength')).toBe('2');

    // Pressure relief resets duration and returns to safe, keeping the log
    setReadings({ hallux: 12, mt1: 0, mt3: 9, mt5: 0, heel: 11 });
    expect(text('risk')).toBe('safe');
    expect(text('riskLabel')).toBe('Aman');
    expect(Number(text('riskScore'))).toBeLessThanOrEqual(49);
    expect(currentReadings().sustainedDuration).toBe(0);
    expect(text('incidentTypes')).toBe('["warning"]');
  });

  it('never reports a level above warning, even at extreme pressure', () => {
    renderProvider();

    // The product has two levels. 220 kPa is warning, not a higher state: past
    // the warning limit the patient is already numb, so a third level would
    // describe a state the device is not worn in.
    setReadings({ hallux: 220, mt1: 0, mt3: 215, mt5: 0, heel: 210 });
    expect(text('risk')).toBe('warning');
    expect(text('riskLabel')).toBe('Waspada');
    expect(Number(text('riskScore'))).toBeLessThanOrEqual(74);
    expect(text('incidentTypes')).toBe('["warning"]');
  });

  it('returns to safe when high pressure immediately subsides', () => {
    renderProvider();

    setReadings({ hallux: 220, mt1: 0, mt3: 215, mt5: 0, heel: 210 });
    expect(text('risk')).toBe('warning');

    // Relief below the limit resets the run and the level.
    setReadings({ hallux: 30, mt1: 0, mt3: 25, mt5: 0, heel: 20 });
    expect(text('risk')).toBe('safe');
    expect(text('incidentTypes')).toBe('["warning"]');
  });

  it('reads the paired device path when the account has one', () => {
    const calls: string[] = [];
    const transport = {
      subscribeToReadings: () => {
        calls.push('legacy');
        return () => {};
      },
      subscribeToDeviceReadings: (deviceId: string) => {
        calls.push(deviceId);
        return () => {};
      },
    };

    render(
      <InsoleProvider transport={transport} autoConnect deviceId="insole-07">
        <TestComponent />
      </InsoleProvider>
    );

    expect(calls).toEqual(['insole-07']);
  });

  it('keeps the legacy path when no device is paired', () => {
    const calls: string[] = [];
    const transport = {
      subscribeToReadings: () => {
        calls.push('legacy');
        return () => {};
      },
      subscribeToDeviceReadings: (deviceId: string) => {
        calls.push(deviceId);
        return () => {};
      },
    };

    render(
      <InsoleProvider transport={transport} autoConnect>
        <TestComponent />
      </InsoleProvider>
    );

    expect(calls).toEqual(['legacy']);
  });

  it('keeps the acknowledged marker across a reload', () => {
    // A carer who marked the queue read must not see it unread again after a
    // refresh. The marker is written on acknowledge and read on mount.
    const readAt = Date.now() + 60_000;
    localStorage.setItem('incidentsAcknowledgedAt', String(readAt));

    render(
      <InsoleProvider>
        <TestComponent />
      </InsoleProvider>
    );

    act(() => {
      ctx().setReadings({ hallux: 220, mt1: 0, mt3: 10, mt5: 0, heel: 5 });
    });

    expect(ctx().incidentLogs).toHaveLength(1);
    expect(ctx().unreadIncidentCount).toBe(0);
    expect(ctx().alertOpen).toBe(false);
  });

  it('writes the marker when the queue is acknowledged', () => {
    render(
      <InsoleProvider>
        <TestComponent />
      </InsoleProvider>
    );

    act(() => {
      ctx().setReadings({ hallux: 220, mt1: 0, mt3: 10, mt5: 0, heel: 5 });
    });
    expect(ctx().unreadIncidentCount).toBe(1);

    act(() => {
      ctx().acknowledgeIncidents();
    });

    expect(ctx().unreadIncidentCount).toBe(0);
    const last = ctx().incidentLogs[ctx().incidentLogs.length - 1];
    expect(localStorage.getItem('incidentsAcknowledgedAt')).toBe(
      String(last.timestamp)
    );
  });

  it('caps the history ring buffer at 30 entries, evicting the oldest sample', () => {
    renderProvider();

    for (let i = 0; i < 35; i += 1) {
      setReadings({ hallux: i, mt1: 0, mt3: 0, mt5: 0, heel: 0 });
    }

    expect(text('historyLength')).toBe('30');

    const first = JSON.parse(text('historyFirst'));
    const last = JSON.parse(text('historyLast'));
    expect(first.readings.hallux).toBe(5); // samples 0..4 were evicted
    expect(last.readings.hallux).toBe(34);
    expect(first.risk).toBe('safe');
    expect(typeof first.timestamp).toBe('number');
    expect(first.readings).toHaveProperty('mt3');
    expect(first.readings).toHaveProperty('heel');
    expect(first.readings).toHaveProperty('sustainedDuration');
  });

  it('reconnect tears the old subscription down and opens a new one', async () => {
    // The retry controls used to call setSource('FIREBASE'). React bails out on
    // an unchanged value, so the subscription effect never re-ran and the retry
    // button did nothing. `reconnect` bumps a nonce the effect is keyed on.
    const unsubscribes: Array<ReturnType<typeof vi.fn>> = [];
    const transport = {
      subscribeToReadings: vi.fn(() => {
        const unsubscribe = vi.fn();
        unsubscribes.push(unsubscribe);
        return unsubscribe;
      }),
      subscribeToHistory: () => () => {},
    };

    render(
      <InsoleProvider transport={transport} autoConnect>
        <TestComponent />
      </InsoleProvider>
    );

    const subscriptionsBefore = transport.subscribeToReadings.mock.calls.length;
    // The listener opened by the first effect. Cleanup releases exactly this
    // one, so it is the honest thing to assert on.
    const firstUnsubscribe = unsubscribes[0];

    await act(async () => {
      ctx().reconnect();
    });

    expect(transport.subscribeToReadings.mock.calls.length).toBe(
      subscriptionsBefore + 1
    );
    expect(firstUnsubscribe).toHaveBeenCalled();
  });

  it('keeps a device verdict as a pair: level without score gets a score in its band', () => {
    let onData: ((reading: MappedReading) => void) | null = null;
    const transport = {
      subscribeToReadings: (callback: (reading: MappedReading) => void) => {
        onData = callback;
        return () => {};
      },
      subscribeToHistory: () => () => {},
    };

    render(
      <InsoleProvider transport={transport} autoConnect>
        <TestComponent />
      </InsoleProvider>
    );

    // A firmware packet carrying a level but no score must not produce a
    // "Waspada" chip beside a 0 score: the missing half is derived from it.
    act(() => {
      onData?.({
        readings: { hallux: 40, mt1: 0, mt3: 22, mt5: 0, heel: 18 },
        riskLevel: 'warning',
        riskScore: undefined,
        timestamp: Date.now(),
      } as unknown as MappedReading);
    });

    expect(text('risk')).toBe('warning');
    const score = Number(text('riskScore'));
    expect(score).toBeGreaterThanOrEqual(48);
    expect(score).toBeLessThanOrEqual(74);
  });

  it('keeps a device verdict as a pair: score without level derives the level', () => {
    let onData: ((reading: MappedReading) => void) | null = null;
    const transport = {
      subscribeToReadings: (callback: (reading: MappedReading) => void) => {
        onData = callback;
        return () => {};
      },
      subscribeToHistory: () => () => {},
    };

    render(
      <InsoleProvider transport={transport} autoConnect>
        <TestComponent />
      </InsoleProvider>
    );

    act(() => {
      onData?.({
        readings: { hallux: 40, mt1: 0, mt3: 22, mt5: 0, heel: 18 },
        riskScore: 90,
        timestamp: Date.now(),
      } as unknown as MappedReading);
    });

    // 90 is the old danger band. The level folds to warning and the score is
    // clamped into that band, so the chip and the number agree.
    expect(text('risk')).toBe('warning');
    expect(text('riskScore')).toBe('74');
  });

  /**
   * A stored row, as `readings/history` hands it over after mapping.
   */
  const storedRow = (
    timestamp: number,
    level: 'safe' | 'warning'
  ): HistoryEntry => ({
    id: `row-${timestamp}`,
    readings: { hallux: 80, mt1: 0, mt3: 20, mt5: 0, heel: 15, sustainedDuration: 2 },
    peakPressure: 80,
    riskLevel: level,
    riskScore: 60,
    batteryPercent: null,
    deviceId: 'insole-01',
    timestamp,
  });

  it('rebuilds the stored register without touching the live alert log', () => {
    let historyOnData: ((rows: HistoryEntry[]) => void) | null = null;
    const transport = {
      subscribeToReadings: () => () => {},
      subscribeToHistory: (callback: (rows: HistoryEntry[]) => void) => {
        historyOnData = callback;
        return () => {};
      },
    };

    render(
      <InsoleProvider transport={transport} autoConnect>
        <TestComponent />
      </InsoleProvider>
    );

    act(() => {
      historyOnData?.([storedRow(5000, 'warning')]);
    });

    // The stored register is populated...
    expect(text('storedIncidentTypes')).toBe('["warning"]');
    // ...but the live log stays empty, so an old incident cannot open the
    // alert modal on load.
    expect(text('incidentTypes')).toBe('[]');
    expect(text('alertOpen')).toBe('false');
  });

  it('survives a history subscription that throws', () => {
    const transport = {
      subscribeToReadings: () => () => {},
      subscribeToHistory: () => {
        throw new Error('PERMISSION_DENIED');
      },
    };

    expect(() =>
      render(
        <InsoleProvider transport={transport} autoConnect>
          <TestComponent />
        </InsoleProvider>
      )
    ).not.toThrow();
    expect(text('storedIncidentTypes')).toBe('[]');
  });

  it('releases and reopens the history subscription on unmount and on reconnect', async () => {
    const unsubscribes: Array<ReturnType<typeof vi.fn>> = [];
    const transport = {
      subscribeToReadings: () => () => {},
      subscribeToHistory: vi.fn(() => {
        const unsubscribe = vi.fn();
        unsubscribes.push(unsubscribe);
        return unsubscribe;
      }),
    };

    const view = render(
      <InsoleProvider transport={transport} autoConnect>
        <TestComponent />
      </InsoleProvider>
    );

    expect(transport.subscribeToHistory).toHaveBeenCalledTimes(1);
    const firstUnsubscribe = unsubscribes[0];

    await act(async () => {
      ctx().reconnect();
    });

    // The page's reload control must refresh the register too, not just the
    // live reading: a retry that leaves a stale history on screen is a lie.
    expect(transport.subscribeToHistory).toHaveBeenCalledTimes(2);
    expect(firstUnsubscribe).toHaveBeenCalled();

    view.unmount();
    expect(unsubscribes[1]).toHaveBeenCalled();
  });
});

describe('measureSustainedDurations across packet gaps', () => {
  const HIGH: HistoryRecord['readings'] = {
    hallux: 50, mt1: 0, mt3: 20, mt5: 0, heel: 15,
    sustainedDuration: 0,
  };

  it('counts one second per buffered sample when packets arrive a second apart', () => {
    const history = [
      { readings: HIGH, timestamp: 1_000 },
      { readings: HIGH, timestamp: 2_000 },
    ];
    const { warningDuration } = measureSustainedDurations(history, 50, undefined, 3_000);
    expect(warningDuration).toBe(3);
  });

  it('breaks the run when the device went quiet longer than the gap budget', () => {
    const history = [
      { readings: HIGH, timestamp: 1_000 },
      { readings: HIGH, timestamp: 2_000 },
    ];
    // The next packet arrives minutes later — the offline stretch is not
    // sustained pressure on a diabetic foot.
    const { warningDuration } = measureSustainedDurations(
      history,
      50,
      undefined,
      2_000 + MAX_PACKET_GAP_MS + 1
    );
    expect(warningDuration).toBe(1);
  });
});

describe('switching the paired device', () => {
  beforeEach(() => {
    localStorage.clear();
    ctxRef.current = null;
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it('clears the previous foot before the next packet arrives', () => {
    const emitters: Record<string, (reading: MappedReading) => void> = {};
    const transport: InsoleTransport = {
      subscribeToReadings: () => () => {},
      subscribeToHistory: () => () => {},
      subscribeToDeviceReadings: (
        deviceId: string,
        onData: (reading: MappedReading) => void
      ) => {
        emitters[deviceId] = onData;
        return () => {};
      },
      subscribeToDeviceHistory: () => () => {},
    };

    const { rerender } = render(
      <InsoleProvider transport={transport} autoConnect deviceId="insole-01">
        <TestComponent />
      </InsoleProvider>
    );

    act(() => {
      emitters['insole-01']?.({
        readings: { hallux: 40, mt1: 0, mt3: 22, mt5: 0, heel: 18 },
        riskLevel: 'warning',
        riskScore: 60,
        timestamp: Date.now(),
      } as unknown as MappedReading);
    });

    expect(currentReadings().hallux).toBe(40);
    expect(Number(text('historyLength'))).toBeGreaterThan(0);

    // The other foot: the dashboard must show nothing from the first one while
    // the new subscription opens, or the label and the numbers disagree.
    rerender(
      <InsoleProvider transport={transport} autoConnect deviceId="insole-02">
        <TestComponent />
      </InsoleProvider>
    );

    expect(currentReadings()).toEqual({
      hallux: 0, mt1: 0, mt3: 0, mt5: 0, heel: 0,
      sustainedDuration: 0,
    });
    expect(text('historyLength')).toBe('0');
    expect(text('incidentTypes')).toBe('[]');
    expect(text('risk')).toBe('safe');
    expect(emitters['insole-02']).toBeTypeOf('function');
  });
});
