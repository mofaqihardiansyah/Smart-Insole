import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, within, act } from '@testing-library/react';
import React from 'react';
import PlantarHeatmap from './PlantarHeatmap';
import { InsoleProvider, useInsole } from '../context/InsoleContext';
import type { InsoleContextValue } from '../context/InsoleContext';

/**
 * readingsOverride lets the heatmap be driven deterministically without a
 * provider: 15 kPa (safe green) and 45/210 kPa (warning amber, the top level,
 * pulsing) cover both pressure states the risk tokens define.
 */
const OVERRIDE = { hallux: 15, mt1: 45, mt3: 210, mt5: 30, heel: 60 };

type HeatmapProps = React.ComponentProps<typeof PlantarHeatmap>;

const renderOverride = (props: Partial<HeatmapProps> = {}) =>
  render(<PlantarHeatmap readingsOverride={OVERRIDE} {...props} />);

const nodeCircle = (nodeId: string) =>
  screen.getByTestId(nodeId).querySelector('circle') as SVGElement;

/** All stop-color values of a node's radialGradient, in document order. */
const gradientStops = (
  container: HTMLElement,
  nodeKey: string
): Array<string | null> =>
  Array.from(
    container.querySelectorAll(`#heatmap-grad-${nodeKey} stop`)
  ).map((stop) => stop.getAttribute('stop-color'));

/** Mirrors the provider value so tests can drive live context updates. */
let ctxRef: InsoleContextValue | null = null;

/** The mounted harness's context; fails loudly if the provider never ran. */
const liveContext = (): InsoleContextValue => {
  if (!ctxRef) throw new Error('ContextHarness is not mounted');
  return ctxRef;
};
const ContextHarness = () => {
  ctxRef = useInsole();
  return <PlantarHeatmap />;
};

const NODE_IDS = ['hallux', 'mt1', 'mt3', 'mt5', 'heel'];

describe('PlantarHeatmap', () => {
  beforeEach(() => {
    localStorage.clear();
    ctxRef = null;
  });

  it('renders the sole outline and five pressure nodes inside InsoleProvider', () => {
    const { container } = render(
      <InsoleProvider>
        <PlantarHeatmap readingsOverride={OVERRIDE} />
      </InsoleProvider>
    );

    const svg = container.querySelector('svg') as SVGSVGElement;
    expect(svg).toBeInTheDocument();
    expect(svg.getAttribute('viewBox')).toBe('0 0 200 400');
    expect(svg.getAttribute('width')).toBe('100%');
    expect(container.querySelector('path')).toBeInTheDocument();

    expect(container.querySelectorAll('[data-testid^="node-"]')).toHaveLength(
      NODE_IDS.length
    );
    for (const id of NODE_IDS) {
      expect(screen.getByTestId(`node-${id}`)).toBeInTheDocument();
    }
  });

  it('renders standalone with readingsOverride and no provider', () => {
    const { container } = render(
      <PlantarHeatmap readingsOverride={OVERRIDE} />
    );

    expect(container.querySelector('svg')).toBeInTheDocument();
    for (const id of NODE_IDS) {
      expect(screen.getByTestId(`node-${id}`)).toBeInTheDocument();
    }
  });

  it('maps each pressure value to its gradient color family', () => {
    const { container } = renderOverride();

    // 15 kPa (< 45) -> safe, transparent at the edge
    const halluxStops = gradientStops(container, 'hallux');
    expect(halluxStops).toHaveLength(3);
    expect(halluxStops.every((c) => c === 'rgb(var(--safe))')).toBe(true);
    expect(
      (container.querySelector(
        '#heatmap-grad-hallux stop:last-child'
      ) as Element).getAttribute('stop-opacity')
    ).toBe('0');

    // 45 kPa (at the limit) -> warning
    expect(
      gradientStops(container, 'mt1').every((c) => c === 'rgb(var(--warning))')
    ).toBe(true);

    // 210 kPa -> still warning: there is no danger zone any more
    expect(
      gradientStops(container, 'mt3').every((c) => c === 'rgb(var(--warning))')
    ).toBe(true);

    // 60 kPa -> warning, above the limit
    expect(
      gradientStops(container, 'heel').every((c) => c === 'rgb(var(--warning))')
    ).toBe(true);
  });

  it('uses the engine boundary: at exactly the limit is already warning', () => {
    // The map and the risk chip must agree at the boundary. The engine calls
    // 45 kPa a warning (>=), so the map paints the same — no strict `>` amber
    // just below the limit.
    const { container } = render(
      <PlantarHeatmap
        readingsOverride={{ hallux: 44.9, mt1: 45, mt3: 44.9, mt5: 44.9, heel: 44.9 }}
      />
    );

    expect(
      gradientStops(container, 'hallux').every((c) => c === 'rgb(var(--safe))')
    ).toBe(true);
    expect(
      gradientStops(container, 'mt1').every((c) => c === 'rgb(var(--warning))')
    ).toBe(true);
    expect(nodeCircle('node-mt1').getAttribute('class')).toContain(
      'plantar-node-pulse'
    );
    expect(nodeCircle('node-heel').getAttribute('class') || '').not.toContain(
      'plantar-node-pulse'
    );
  });

  it('renders each node with its kPa value and a pressure-scaled radius', () => {
    renderOverride();

    expect(
      within(screen.getByTestId('node-hallux')).getByText('15')
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('node-mt3')).getByText('210')
    ).toBeInTheDocument();

    // r = 14 + min(kPa, 100) * 0.16
    expect(Number(nodeCircle('node-hallux').getAttribute('r'))).toBeCloseTo(
      14 + 15 * 0.16,
      5
    );
    // The radius caps at 100 kPa, so 210 kPa draws at the maximum size.
    expect(Number(nodeCircle('node-mt3').getAttribute('r'))).toBeCloseTo(
      14 + 100 * 0.16,
      5
    );
  });

  it('pulses every node at or above the warning limit', () => {
    renderOverride();

    const pulseClass = (nodeId: string) =>
      nodeCircle(nodeId).getAttribute('class') || '';

    expect(pulseClass('node-mt1')).toContain('plantar-node-pulse');
    expect(pulseClass('node-mt3')).toContain('plantar-node-pulse');
    expect(pulseClass('node-heel')).toContain('plantar-node-pulse');
    expect(pulseClass('node-hallux')).not.toContain('plantar-node-pulse');
    expect(pulseClass('node-mt5')).not.toContain('plantar-node-pulse');
  });

  it('hides anatomical labels when showLabels is false', () => {
    renderOverride({ showLabels: false });

    expect(screen.queryByText('Tumit (Calcaneus)')).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId('node-heel')).getByText('60')
    ).toBeInTheDocument();
  });

  it('keeps Indonesian labels when storage holds a foreign language preference', () => {
    const renderLocalized = () =>
      render(
        <InsoleProvider>
          <PlantarHeatmap readingsOverride={OVERRIDE} />
        </InsoleProvider>
      );

    const first = renderLocalized();
    expect(
      within(screen.getByTestId('node-heel')).getByText('Tumit (Calcaneus)')
    ).toBeInTheDocument();
    first.unmount();

    // The setter (used by the toggle and the profile control) stays the only
    // route to English while the switch exists, so a value left in storage by
    // an earlier build must not decide what the component renders.
    localStorage.setItem('language', 'en');
    renderLocalized();
    expect(
      within(screen.getByTestId('node-heel')).getByText('Tumit (Calcaneus)')
    ).toBeInTheDocument();
    expect(screen.queryByText('Heel (Calcaneus)')).not.toBeInTheDocument();
  });

  it('reads live readings and language from InsoleContext when no override is given', () => {
    render(
      <InsoleProvider>
        <ContextHarness />
      </InsoleProvider>
    );

    // Language default (id) applies with zeroed readings.
    expect(
      within(screen.getByTestId('node-heel')).getByText('Tumit (Calcaneus)')
    ).toBeInTheDocument();

    act(() => {
      liveContext().setReadings({ hallux: 12, mt1: 44, mt3: 20, mt5: 8, heel: 210 });
    });
    expect(
      within(screen.getByTestId('node-heel')).getByText('210')
    ).toBeInTheDocument();
    expect(nodeCircle('node-heel').getAttribute('class')).toContain(
      'plantar-node-pulse'
    );

    act(() => {
      liveContext().setLanguage('en');
    });
    expect(
      within(screen.getByTestId('node-heel')).getByText('Heel (Calcaneus)')
    ).toBeInTheDocument();
  });
});
