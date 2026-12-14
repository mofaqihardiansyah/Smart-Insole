import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, within, act, fireEvent } from '@testing-library/react';
import React from 'react';
import PlantarHeatmap from './PlantarHeatmap';
import { InsoleProvider, useInsole } from '../context/InsoleContext';
import type { InsoleContextValue } from '../context/InsoleContext';
import type {
  InsoleTransport,
  MappedReading,
  SensorMap,
} from '../types/insole';

/**
 * readingsOverride lets the heatmap be driven deterministically without a
 * provider: 15 kPa (safe green) and 45/210 kPa (warning amber, the top level,
 * pulsing) cover both pressure states the risk tokens define.
 */
const OVERRIDE = { hallux: 15, mt1: 45, mt3: 210, mt5: 30, heel: 60 };

const NODE_IDS = ['hallux', 'mt1', 'mt3', 'mt5', 'heel'];

/** A packet as the transport hands it over. */
const packet = (values: SensorMap): MappedReading => ({
  readings: { ...values, sustainedDuration: 0 },
  peakPressure: Math.max(...Object.values(values)),
  riskLevel: null,
  riskScore: null,
  batteryPercent: null,
  deviceId: null,
  timestamp: 1_700_000_000_000,
});

/** Two boards answering on the device channels, one packet each. */
const twoBoards = (byId: Record<string, SensorMap>): InsoleTransport => ({
  subscribeToReadings: () => () => {},
  subscribeToDeviceReadings: (deviceId, onData) => {
    const values = byId[deviceId];
    if (values) onData(packet(values));
    return () => {};
  },
});

const readout = () => screen.getByTestId('heatmap-readout');

const node = (foot: string, key: string) => screen.getByTestId(`node-${foot}-${key}`);

const fieldR = (foot: string, key: string) =>
  Number(screen.getByTestId(`field-${foot}-${key}`).getAttribute('r'));

/** All stop-color values of a node's radialGradient, in document order. */
const gradientStops = (
  container: HTMLElement,
  foot: string,
  key: string
): Array<string | null> =>
  Array.from(
    container.querySelectorAll(`#heatmap-grad-${foot}-${key} stop`)
  ).map((stop) => stop.getAttribute('stop-color'));

/** Mirrors the provider value so tests can drive live context updates. */
let ctxRef: InsoleContextValue | null = null;

const liveContext = (): InsoleContextValue => {
  if (!ctxRef) throw new Error('ContextHarness is not mounted');
  return ctxRef;
};
const ContextHarness = () => {
  ctxRef = useInsole();
  return <PlantarHeatmap />;
};

describe('PlantarHeatmap', () => {
  beforeEach(() => {
    localStorage.clear();
    ctxRef = null;
  });

  it('draws both soles and puts the five points on the instrumented one', () => {
    const { container } = render(
      <InsoleProvider deviceId="insole-01" deviceIds={['insole-01']}>
        <PlantarHeatmap readingsOverride={OVERRIDE} />
      </InsoleProvider>
    );

    const svg = container.querySelector('svg[role="group"]') as SVGSVGElement;
    expect(svg).toBeInTheDocument();
    expect(svg.getAttribute('viewBox')).toBe('0 0 450 440');
    expect(svg.getAttribute('width')).toBe('100%');

    // One empty sole, drawn dashed rather than merely faded.
    const dash = ['stroke', 'dasharray'].join('-');
    const dashed = Array.from(container.querySelectorAll('path')).filter(
      (path) => path.getAttribute(dash)
    );
    expect(dashed).toHaveLength(1);

    // One insole exists, so five points exist — never ten mirrored guesses.
    expect(container.querySelectorAll('[data-testid^="node-"]')).toHaveLength(
      NODE_IDS.length
    );
    for (const key of NODE_IDS) {
      expect(node('left', key)).toBeInTheDocument();
    }
    expect(screen.getByText('Belum terpasang')).toBeInTheDocument();
  });

  it('draws one sole, with no side claimed, when the board id names no foot', () => {
    render(
      <InsoleProvider deviceId="board-9" deviceIds={['board-9']}>
        <PlantarHeatmap readingsOverride={OVERRIDE} />
      </InsoleProvider>
    );

    // Guessing "left" here would put a footprint on a foot nobody named.
    expect(node('single', 'heel')).toBeInTheDocument();
    expect(screen.queryByText('KIRI')).not.toBeInTheDocument();
    expect(screen.queryByText('KANAN')).not.toBeInTheDocument();
  });

  it('renders standalone with readingsOverride and no provider', () => {
    const { container } = render(
      <PlantarHeatmap readingsOverride={OVERRIDE} />
    );

    expect(container.querySelector('svg[role="group"]')).toBeInTheDocument();
    for (const key of NODE_IDS) {
      expect(node('single', key)).toBeInTheDocument();
    }
  });

  it('maps each pressure value to its gradient color family', () => {
    const { container } = render(
      <InsoleProvider deviceId="insole-01">
        <PlantarHeatmap readingsOverride={OVERRIDE} />
      </InsoleProvider>
    );

    // 15 kPa (< 45) -> safe, transparent at the edge
    const halluxStops = gradientStops(container, 'left', 'hallux');
    expect(halluxStops).toHaveLength(3);
    expect(halluxStops.every((c) => c === 'rgb(var(--safe))')).toBe(true);
    expect(
      (container.querySelector(
        '#heatmap-grad-left-hallux stop:last-child'
      ) as Element).getAttribute('stop-opacity')
    ).toBe('0');

    // 45 kPa (at the limit) -> warning
    expect(
      gradientStops(container, 'left', 'mt1').every(
        (c) => c === 'rgb(var(--warning))'
      )
    ).toBe(true);

    // 210 kPa -> still warning: there is no danger zone any more
    expect(
      gradientStops(container, 'left', 'mt3').every(
        (c) => c === 'rgb(var(--warning))'
      )
    ).toBe(true);
  });

  it('uses the engine boundary: at exactly the limit is already warning', () => {
    render(
      <InsoleProvider deviceId="insole-01">
        <PlantarHeatmap
          readingsOverride={{
            hallux: 44.9,
            mt1: 45,
            mt3: 44.9,
            mt5: 44.9,
            heel: 44.9,
          }}
        />
      </InsoleProvider>
    );

    // The map and the risk chip must agree at the boundary: the engine calls
    // 45 kPa a warning (>=), so the map marks the same point.
    expect(screen.getByTestId('pulse-left-mt1')).toBeInTheDocument();
    expect(screen.queryByTestId('pulse-left-hallux')).not.toBeInTheDocument();
  });

  it('sizes each pressure field from its value', () => {
    render(
      <InsoleProvider deviceId="insole-01">
        <PlantarHeatmap readingsOverride={OVERRIDE} />
      </InsoleProvider>
    );

    // r = 30 + min(kPa, 100) * 0.3
    expect(fieldR('left', 'hallux')).toBeCloseTo(30 + 15 * 0.3, 5);
    // The radius caps at 100 kPa, so 210 kPa draws at the maximum size.
    expect(fieldR('left', 'mt3')).toBeCloseTo(30 + 100 * 0.3, 5);
  });

  it('pulses every point at or above the warning limit', () => {
    render(
      <InsoleProvider deviceId="insole-01">
        <PlantarHeatmap readingsOverride={OVERRIDE} />
      </InsoleProvider>
    );

    const pulsing = (key: string) =>
      Boolean(screen.queryByTestId(`pulse-left-${key}`));

    expect(pulsing('mt1')).toBe(true);
    expect(pulsing('mt3')).toBe(true);
    expect(pulsing('heel')).toBe(true);
    expect(pulsing('hallux')).toBe(false);
    expect(pulsing('mt5')).toBe(false);
  });

  it('reads out the highest point first, then follows hover and tap', () => {
    render(
      <InsoleProvider deviceId="insole-01">
        <PlantarHeatmap readingsOverride={OVERRIDE} />
      </InsoleProvider>
    );

    // 210 kPa is the peak, so the map opens on it: the point that needs relief.
    expect(readout()).toHaveTextContent('Metatarsal 3 (Tengah Depan)');
    expect(readout()).toHaveTextContent('210 kPa');
    expect(readout()).toHaveTextContent('Waspada');

    fireEvent.mouseEnter(node('left', 'mt1'));
    expect(readout()).toHaveTextContent('Metatarsal 1 (Bawah Jempol)');
    expect(readout()).toHaveTextContent('45 kPa');

    // Leaving clears the hover, and the reading falls back to the peak.
    fireEvent.mouseLeave(node('left', 'mt1'));
    expect(readout()).toHaveTextContent('Metatarsal 3 (Tengah Depan)');

    // A tap pins a point even after the pointer leaves it.
    fireEvent.click(node('left', 'mt5'));
    expect(readout()).toHaveTextContent('Metatarsal 5 (Sisi Luar)');
    expect(readout()).toHaveTextContent('30 kPa');
    expect(readout()).toHaveTextContent('Aman');
  });

  it('walks the points with the arrow keys, one tab stop per foot', () => {
    render(
      <InsoleProvider deviceId="insole-01">
        <PlantarHeatmap readingsOverride={OVERRIDE} />
      </InsoleProvider>
    );

    const peakNode = node('left', 'mt3');
    expect(peakNode).toHaveAttribute('tabindex', '0');
    expect(node('left', 'hallux')).toHaveAttribute('tabindex', '-1');

    fireEvent.focus(peakNode);
    fireEvent.keyDown(peakNode, { key: 'ArrowRight' });

    // NODES order is hallux, mt1, mt3, mt5, heel.
    expect(readout()).toHaveTextContent('Metatarsal 5 (Sisi Luar)');
    expect(node('left', 'mt5')).toHaveAttribute('tabindex', '0');
    expect(peakNode).toHaveAttribute('tabindex', '-1');
  });

  it('draws the reading set on the foot named by the paired board', () => {
    // No side control: `insole-01` is the left board, `insole-02` the right,
    // so the diagram cannot disagree with the header's device switcher.
    const left = render(
      <InsoleProvider deviceId="insole-01">
        <PlantarHeatmap readingsOverride={OVERRIDE} />
      </InsoleProvider>
    );
    expect(Number(node('left', 'hallux').querySelector('circle[fill="transparent"]')?.getAttribute('cx'))).toBe(152);
    left.unmount();

    render(
      <InsoleProvider deviceId="insole-02">
        <PlantarHeatmap readingsOverride={OVERRIDE} />
      </InsoleProvider>
    );
    // hallux sits at 240 + 58 on the right sole, past the left sole band.
    expect(Number(node('right', 'hallux').querySelector('circle[fill="transparent"]')?.getAttribute('cx'))).toBe(298);
    expect(screen.getByText('Belum terpasang')).toBeInTheDocument();
  });

  it('says a paired foot is waiting when it has not measured yet', () => {
    render(
      <InsoleProvider deviceId="insole-01" deviceIds={['insole-01', 'insole-02']}>
        <PlantarHeatmap readingsOverride={OVERRIDE} />
      </InsoleProvider>
    );

    // Paired but silent is not the same as absent, and neither is 0 kPa.
    expect(screen.getByText('Menunggu data')).toBeInTheDocument();
    expect(screen.queryByText('Belum terpasang')).not.toBeInTheDocument();
  });

  it('draws both feet when both boards send a packet', () => {
    const { container } = render(
      <InsoleProvider
        autoConnect
        deviceId="insole-01"
        deviceIds={['insole-01', 'insole-02']}
        transport={twoBoards({
          'insole-01': { hallux: 18, mt1: 52, mt3: 31, mt5: 12, heel: 74 },
          'insole-02': { hallux: 61, mt1: 24, mt3: 44, mt5: 9, heel: 58 },
        })}
      >
        <PlantarHeatmap />
      </InsoleProvider>
    );

    expect(container.querySelectorAll('[data-testid^="node-"]')).toHaveLength(10);
    expect(node('right', 'hallux')).toBeInTheDocument();

    // One value row per measured foot, and five readings on each.
    expect(screen.getByTestId('chips-left')).toBeInTheDocument();
    expect(screen.getByTestId('chips-right')).toBeInTheDocument();
    expect(within(screen.getByTestId('chips-right')).getByText('61')).toBeInTheDocument();
  });

  it('keeps Indonesian labels when storage holds a foreign language preference', () => {
    const renderLocalized = () =>
      render(
        <InsoleProvider deviceId="insole-01">
          <PlantarHeatmap readingsOverride={OVERRIDE} />
        </InsoleProvider>
      );

    const first = renderLocalized();
    expect(node('left', 'heel').textContent).toContain('Tumit (Calcaneus)');
    first.unmount();

    // The setter (used by the toggle and the profile control) stays the only
    // route to English while the switch exists, so a value left in storage by
    // an earlier build must not decide what the component renders.
    localStorage.setItem('language', 'en');
    renderLocalized();
    expect(node('left', 'heel').textContent).toContain('Tumit (Calcaneus)');
    expect(node('left', 'heel').textContent).not.toContain('Heel (Calcaneus)');
  });

  it('reads live readings and language from InsoleContext when no override is given', () => {
    render(
      <InsoleProvider deviceId="insole-01">
        <ContextHarness />
      </InsoleProvider>
    );

    // No packet has arrived, so the map says so instead of drawing 0 kPa.
    expect(readout()).toHaveTextContent('Menunggu data');

    act(() => {
      liveContext().setReadings({ hallux: 12, mt1: 44, mt3: 20, mt5: 8, heel: 210 });
    });
    fireEvent.mouseEnter(node('left', 'heel'));
    expect(readout()).toHaveTextContent('210 kPa');
    expect(screen.getByTestId('pulse-left-heel')).toBeInTheDocument();

    act(() => {
      liveContext().setLanguage('en');
    });
    expect(readout()).toHaveTextContent('Heel (Calcaneus)');
    expect(node('left', 'heel').textContent).toContain('Heel (Calcaneus): 210 kPa');
  });
});
