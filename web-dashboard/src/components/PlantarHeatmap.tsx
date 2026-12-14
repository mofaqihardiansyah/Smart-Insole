import React, { useContext, useId, useRef, useState } from 'react';
import { InsoleContext } from '../context/InsoleContext';
import type {
  FootReading,
  FootSide,
  SensorMap,
  SensorSite,
} from '../types/insole';
import { RISK_THRESHOLDS } from '../utils/randomForestRisk';
import { deviceSide } from '../utils/deviceSide';
import { PLANTAR_FOOTPRINT } from '../utils/plantarFootprint';
import { t } from '../utils/i18n';

/**
 * Anatomical sensor points on ONE foot sole, in the local coordinates of the
 * footprint below (viewBox units, toes up / heel down).
 *
 * The five positions follow the sensor layout of the real insole: one under the
 * hallux, three across the metatarsal heads (medial to lateral), one under the
 * calcaneus. They are anatomical approximations, not measured coordinates —
 * the printed sole and the FSR's active area decide the exact millimetres.
 */
const NODES: Array<{
  key: SensorSite;
  cx: number;
  cy: number;
  labelKey: string;
  abbrKey: string;
}> = [
  { key: 'hallux', cx: 58, cy: 100, labelKey: 'anatomy.hallux', abbrKey: 'anatomy.hallux.short' },
  { key: 'mt1', cx: 64, cy: 144, labelKey: 'anatomy.mt1', abbrKey: 'anatomy.mt1.short' },
  { key: 'mt3', cx: 116, cy: 128, labelKey: 'anatomy.mt3', abbrKey: 'anatomy.mt3.short' },
  { key: 'mt5', cx: 160, cy: 146, labelKey: 'anatomy.mt5', abbrKey: 'anatomy.mt5.short' },
  { key: 'heel', cx: 100, cy: 330, labelKey: 'anatomy.heel', abbrKey: 'anatomy.heel.short' },
];

const ZERO_READINGS: SensorMap = { hallux: 0, mt1: 0, mt3: 0, mt5: 0, heel: 0 };

/**
 * Pair layout. The two soles sit side by side with their medial edges facing
 * each other, the way a pair of footprints does: the left sole is the mirror of
 * the drawn right one.
 */
const FOOT_W = 200;
const LEFT_ORIGIN = 10;
const GAP = 30;
const RIGHT_ORIGIN = LEFT_ORIGIN + FOOT_W + GAP;
const VIEW_W = RIGHT_ORIGIN + FOOT_W + 10;
/** Tall enough for the sole plus the two caption lines under a quiet foot. */
const VIEW_H_WITH_CAPTION = 440;
/** Just the sole: no caption is drawn when every foot has measured. */
const VIEW_H_BARE = 402;
/** Where a lone sole sits when the foot's side is unknown. */
const SINGLE_ORIGIN = (VIEW_W - FOOT_W) / 2;

/**
 * Zone colour per pressure value, on the SAME threshold and boundary the risk
 * engine uses (at or above the warning limit is warning). The map cannot keep
 * its own constants with a strict `>`: a high-pressure foot would then read
 * "warning" on the chip and amber on the map.
 *
 * There is no danger band: the highest level is warning, so the map has
 * exactly two colours.
 */
const zoneColor = (kpa: number, warningKpa: number) =>
  kpa < warningKpa ? 'rgb(var(--safe))' : 'rgb(var(--warning))';

/**
 * Radius of a point's pressure field, in viewBox units.
 *
 * The field is the soft halo that makes the map read as pressure rather than as
 * five dots; it is clipped to the footprint, so a large radius can never spill
 * outside the sole. It grows gently with kPa and caps at 100, the sensor's
 * ceiling — above that every blob would already be the same size.
 */
const fieldRadius = (kpa: number) => 30 + Math.min(kpa, 100) * 0.3;

/** "42.5" style value: one decimal max, no trailing ".0". */
const formatKpa = (kpa: number) => String(parseFloat(Number(kpa || 0).toFixed(1)));

const STYLE_CSS = `
@keyframes plantar-node-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
}
.plantar-node-pulse {
  animation: plantar-node-pulse 1.8s ease-in-out infinite;
}
.plantar-node { cursor: pointer; }
@media (prefers-reduced-motion: reduce) {
  .plantar-node-pulse { animation: none; opacity: 1; }
}
`;

/* Anatomical parts resolve through the palette variables, so the figure reads
   the same in both themes without a second component. */
const SOLE_FILL = 'rgb(var(--surface-3))';
const SOLE_EMPTY_FILL = 'rgb(var(--surface-2))';
const SOLE_STROKE = 'rgb(var(--border-control))';
const INK = 'rgb(var(--fg))';
const MUTED_INK = 'rgb(var(--muted))';
const RING_FILL = 'rgb(var(--surface))';

/** One foot as the map draws it. */
interface FootView {
  /** Stable key for refs and test ids; `left` / `right`, or `single`. */
  id: string;
  side: FootSide | null;
  fitted: boolean;
  readings: SensorMap | null;
  origin: number;
}

/** The point whose value the readout line and the chip row are following. */
interface ActivePoint {
  foot: string;
  key: SensorSite;
}

/**
 * PlantarHeatmap: the pair of soles, with the five pressure points drawn on the
 * foot that is actually wearing an insole.
 *
 * Two channels: `readingsBySide` carries the selected board and — when a second
 * board is paired — the other foot too. Only the map reads both; risk, history,
 * alarms and the incident log still follow the board selected in the header.
 * When the board's id names no foot, or there is no provider, one sole is drawn
 * and no side is claimed.
 *
 * Pressures are drawn as a soft field clipped to the footprint, with a crisp
 * marker at each site. Values are never printed on the drawing — at two-sole
 * scale five stamped numbers per foot turned the soles into coins — they sit in
 * the chip row underneath, and the line below that names the point under the
 * pointer.
 *
 * Interaction: hover, tap, focus or the arrow keys pick a point. Each foot is
 * one tab stop (roving focus inside it), so a keyboard user reaches both feet
 * without walking ten points.
 *
 * `readingsOverride` wins over live context readings on the selected foot, so
 * tests and the landing page can drive values without a provider.
 *
 * Accessibility: the SVG is a labelled `group` whose buttons are the points,
 * each carrying its own foot, name, value and level. The chip row is decorative
 * (`aria-hidden`): the same numbers already reach assistive tech through the
 * group label and the buttons.
 */
interface PlantarHeatmapProps {
  readingsOverride?: SensorMap | null;
  className?: string;
}

export default function PlantarHeatmap({
  readingsOverride = null,
  className = '',
}: PlantarHeatmapProps) {
  // Raw context rather than useInsole, so the component renders standalone with
  // readingsOverride even outside an InsoleProvider.
  const context = useContext(InsoleContext);
  const language = context?.language ?? 'id';
  // The same thresholds the risk engine runs on, so the map can never disagree
  // with the status chip beside it.
  const thresholds = context?.thresholds ?? RISK_THRESHOLDS;
  const warningKpa = thresholds.warningKpa;

  const contextSide = deviceSide(context?.deviceId ?? null);
  const bySide = context?.readingsBySide ?? null;

  const feet: FootView[] = [];
  if (bySide && contextSide) {
    for (const side of ['left', 'right'] as const) {
      const data: FootReading = bySide[side];
      const readings =
        side === contextSide ? readingsOverride ?? data.readings : data.readings;
      feet.push({
        id: side,
        side,
        fitted: data.fitted,
        readings,
        origin: side === 'left' ? LEFT_ORIGIN : RIGHT_ORIGIN,
      });
    }
  } else {
    feet.push({
      id: 'single',
      side: null,
      fitted: true,
      readings: readingsOverride ?? context?.readings ?? ZERO_READINGS,
      origin: SINGLE_ORIGIN,
    });
  }

  const [hovered, setHovered] = useState<ActivePoint | null>(null);
  const [pinned, setPinned] = useState<ActivePoint | null>(null);
  const nodeRefs = useRef<Record<string, SVGGElement | null>>({});
  const hintId = useId();

  /**
   * Height of the drawing. The caption band only exists for a foot that has not
   * measured, so a map where both feet report is not followed by two empty
   * centimetres of SVG.
   */
  const viewH = feet.some((foot) => !foot.readings)
    ? VIEW_H_WITH_CAPTION
    : VIEW_H_BARE;

  const kpaAt = (foot: FootView, key: SensorSite) =>
    Number(foot.readings?.[key] ?? 0);

  /** The highest point of one foot, or null when that foot has no packet yet. */
  const peakOf = (foot: FootView): SensorSite | null => {
    if (!foot.readings) return null;
    return NODES.reduce((best, node) =>
      kpaAt(foot, node.key) > kpaAt(foot, best.key) ? node : best
    ).key;
  };

  /**
   * What the readout opens on: the highest point across both feet, so the first
   * thing the map says is the place that needs relief.
   */
  const defaultPoint: ActivePoint | null = (() => {
    let best: ActivePoint | null = null;
    let bestKpa = -1;
    for (const foot of feet) {
      const key = peakOf(foot);
      if (!key) continue;
      const kpa = kpaAt(foot, key);
      if (kpa > bestKpa) {
        best = { foot: foot.id, key };
        bestKpa = kpa;
      }
    }
    return best;
  })();

  const active = hovered ?? pinned ?? defaultPoint;
  const activeFoot = active ? feet.find((foot) => foot.id === active.foot) ?? null : null;
  const activeKpa = active && activeFoot ? kpaAt(activeFoot, active.key) : 0;
  const activeHigh = activeKpa >= warningKpa;
  const activeNode = active
    ? NODES.find((node) => node.key === active.key) ?? null
    : null;

  const sideLabel = (side: FootSide | null) =>
    side ? t(`dashboard.side.${side}`, language) : '';

  const focusNode = (footId: string, key: SensorSite) => {
    const node = nodeRefs.current[`${footId}:${key}`];
    if (node && typeof node.focus === 'function') node.focus();
  };

  const move = (foot: FootView, from: SensorSite, delta: number) => {
    const index = NODES.findIndex((node) => node.key === from);
    const next = NODES[(index + delta + NODES.length) % NODES.length];
    setPinned({ foot: foot.id, key: next.key });
    setHovered(null);
    focusNode(foot.id, next.key);
  };

  const onKeyDown = (
    event: React.KeyboardEvent<SVGGElement>,
    foot: FootView,
    key: SensorSite
  ) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      move(foot, key, 1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      move(foot, key, -1);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      move(foot, key, event.key === 'Home' ? -NODES.length : NODES.length);
    }
  };

  /** One foot's summary for the group label. */
  const footSummary = (foot: FootView) => {
    const label = sideLabel(foot.side);
    const prefix = label ? `${label}: ` : '';
    if (!foot.fitted) return `${prefix}${t('dashboard.side.off', language)}`;
    if (!foot.readings) return `${prefix}${t('dashboard.side.waiting', language)}`;
    return (
      prefix +
      NODES.map(
        (node) =>
          `${t(node.labelKey, language)} ${formatKpa(kpaAt(foot, node.key))} kPa`
      ).join(', ')
    );
  };

  const renderFoot = (foot: FootView) => {
    const mirrored = foot.side === 'left';
    const transform = mirrored
      ? `translate(${foot.origin + FOOT_W} 0) scale(-1 1)`
      : `translate(${foot.origin} 0)`;
    const pointX = (cx: number) =>
      mirrored ? foot.origin + FOOT_W - cx : foot.origin + cx;
    const clipId = `heatmap-mask-${foot.id}`;
    const caption = !foot.fitted
      ? t('dashboard.side.off', language)
      : !foot.readings
        ? t('dashboard.side.waiting', language)
        : null;
    const peakKey = peakOf(foot);
    // Roving focus: one tab stop per foot, on the point the map is describing.
    const tabKey =
      active && active.foot === foot.id ? active.key : peakKey;

    return (
      <g key={foot.id}>
        <defs>
          {/* A softened silhouette, not a hard clip: a gradient circle cut by
              the sole edge leaves a visible crescent along the outline. */}
          <filter
            id={`heatmap-soften-${foot.id}`}
            x="-10%"
            y="-10%"
            width="120%"
            height="120%"
          >
            <feGaussianBlur stdDeviation="3.5" />
          </filter>
          <mask
            id={clipId}
            maskUnits="userSpaceOnUse"
            x="0"
            y="0"
            width={VIEW_W}
            height={viewH}
          >
            <path
              d={PLANTAR_FOOTPRINT}
              transform={`${transform} translate(100 215) scale(0.93) translate(-100 -215)`}
              fill="#fff"
              filter={`url(#heatmap-soften-${foot.id})`}
            />
          </mask>
        </defs>

        <title>{footSummary(foot)}</title>

        <g transform={transform}>
          <path
            d={PLANTAR_FOOTPRINT}
            fill={foot.fitted ? SOLE_FILL : SOLE_EMPTY_FILL}
            fillOpacity={foot.fitted ? 1 : 0.55}
            stroke={SOLE_STROKE}
            strokeWidth="1.5"
            strokeDasharray={foot.fitted ? undefined : '8 7'}
          />
        </g>

        {/* The pressure field, in absolute coordinates so the mirror cannot be
            applied twice: the mask already carries it. */}
        {foot.readings && (
          <g mask={`url(#${clipId})`}>
            {NODES.map((node) => (
              <circle
                key={node.key}
                data-testid={`field-${foot.id}-${node.key}`}
                cx={pointX(node.cx)}
                cy={node.cy}
                r={fieldRadius(kpaAt(foot, node.key))}
                fill={`url(#heatmap-grad-${foot.id}-${node.key})`}
              />
            ))}
          </g>
        )}

        {/* Captions are drawn upright, outside the mirrored group. */}
        {caption && (
          <text
            x={foot.origin + FOOT_W / 2}
            y={viewH - 26}
            textAnchor="middle"
            fontSize="13"
            fill={MUTED_INK}
          >
            {caption}
          </text>
        )}
        {/* A foot that has not measured needs its name here, next to its
            status; a measured foot is named by its value row below, so
            repeating the name under the sole read as a duplicate. */}
        {foot.side && !foot.readings && (
          <text
            x={foot.origin + FOOT_W / 2}
            y={viewH - 6}
            textAnchor="middle"
            fontSize="12"
            fontWeight="700"
            letterSpacing="1.5"
            fill={MUTED_INK}
          >
            {sideLabel(foot.side).toUpperCase()}
          </text>
        )}

        {foot.readings &&
          NODES.map((node) => {
            const kpa = kpaAt(foot, node.key);
            const high = kpa >= warningKpa;
            const color = zoneColor(kpa, warningKpa);
            const x = pointX(node.cx);
            const label = t(node.labelKey, language);
            const value = formatKpa(kpa);
            const isActive = active?.foot === foot.id && active.key === node.key;

            return (
              <g
                key={node.key}
                ref={(element) => {
                  nodeRefs.current[`${foot.id}:${node.key}`] = element;
                }}
                data-testid={`node-${foot.id}-${node.key}`}
                className="plantar-node"
                role="button"
                tabIndex={tabKey === node.key ? 0 : -1}
                aria-pressed={isActive}
                aria-label={`${sideLabel(foot.side) ? `${sideLabel(foot.side)}, ` : ''}${label}: ${value} kPa, ${t(
                  `risk.${high ? 'warning' : 'safe'}`,
                  language
                )}`}
                onMouseEnter={() => setHovered({ foot: foot.id, key: node.key })}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => {
                  setPinned({ foot: foot.id, key: node.key });
                  setHovered(null);
                }}
                onClick={() => setPinned({ foot: foot.id, key: node.key })}
                onKeyDown={(event) => onKeyDown(event, foot, node.key)}
              >
                <title>{`${label}: ${value} kPa`}</title>

                {/* The tap target, larger than the marker: at phone width the
                    pair is ~330px wide, so this stays ~35px across. */}
                <circle cx={x} cy={node.cy} r={24} fill="transparent" />

                {/* Solid core with a surface ring, so it reads as a measured
                    spot on top of the soft field. */}
                <circle cx={x} cy={node.cy} r={8} fill={color} />
                <circle
                  cx={x}
                  cy={node.cy}
                  r={8}
                  fill="none"
                  stroke={RING_FILL}
                  strokeWidth="2.5"
                />

                {/* A high point gets a second, thicker ring that breathes: the
                    state survives greyscale and does not rely on colour. */}
                {high && (
                  <circle
                    data-testid={`pulse-${foot.id}-${node.key}`}
                    className="plantar-node-pulse"
                    cx={x}
                    cy={node.cy}
                    r={15}
                    fill="none"
                    stroke={color}
                    strokeWidth="2.5"
                  />
                )}

                {/* Selected / hovered marker. Keyboard focus also gets the
                    app's global focus-visible outline. */}
                {isActive && (
                  <circle
                    cx={x}
                    cy={node.cy}
                    r={21}
                    fill="none"
                    stroke={INK}
                    strokeWidth="1.5"
                  />
                )}
              </g>
            );
          })}
      </g>
    );
  };

  const measuredFeet = feet.filter((foot) => foot.fitted && foot.readings);

  return (
    <div className="flex w-full flex-col gap-2">
      <svg
        viewBox={`0 0 ${VIEW_W} ${viewH}`}
        width="100%"
        preserveAspectRatio="xMidYMid meet"
        role="group"
        aria-label={`${t('dashboard.plantarView', language)}. ${feet
          .map(footSummary)
          .join('. ')}`}
        aria-describedby={hintId}
        className={className}
        style={{ height: 'auto' }}
      >
        <style>{STYLE_CSS}</style>

        <defs>
          {feet.map((foot) =>
            NODES.map((node) => (
              <radialGradient
                key={`${foot.id}-${node.key}`}
                id={`heatmap-grad-${foot.id}-${node.key}`}
                cx="50%"
                cy="50%"
                r="50%"
              >
                <stop
                  offset="0%"
                  stopColor={zoneColor(kpaAt(foot, node.key), warningKpa)}
                  stopOpacity={0.85}
                />
                <stop
                  offset="55%"
                  stopColor={zoneColor(kpaAt(foot, node.key), warningKpa)}
                  stopOpacity={0.4}
                />
                <stop
                  offset="100%"
                  stopColor={zoneColor(kpaAt(foot, node.key), warningKpa)}
                  stopOpacity={0}
                />
              </radialGradient>
            ))
          )}
        </defs>

        {feet.map(renderFoot)}
      </svg>

      {/* Values live here, not on the drawing: one row per measured foot, in
          the order the feet are drawn, so the pair stays readable at phone
          width where a per-foot column would only fit four chips. */}
      {measuredFeet.length > 0 && (
        <div className="mx-auto flex w-fit max-w-full flex-col gap-1">
          {measuredFeet.map((foot) => (
            <div
              key={foot.id}
              data-testid={`chips-${foot.id}`}
              className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1"
            >
              {foot.side && (
                <span className="text-micro w-10 shrink-0 whitespace-nowrap pr-1 text-right uppercase tracking-wide text-muted">
                  {sideLabel(foot.side)}
                </span>
              )}
              {NODES.map((node) => {
                const kpa = kpaAt(foot, node.key);
                const high = kpa >= warningKpa;
                const selected =
                  active?.foot === foot.id && active.key === node.key;
                return (
                  <span
                    key={node.key}
                    aria-hidden="true"
                    className={`flex flex-col items-center rounded-control border px-1 py-0.5 ${
                      high
                        ? 'border-warning/40 text-warning-ink'
                        : 'border-border text-fg'
                    } ${selected ? 'bg-surface-2 ring-1 ring-fg/70' : ''}`}
                  >
                    <span className="text-micro text-muted">
                      {t(node.abbrKey, language)}
                    </span>
                    <span className="tabular-data text-body-sm font-semibold">
                      {formatKpa(kpa)}
                    </span>
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      )}

      <p
        data-testid="heatmap-readout"
        className="flex min-h-[1.5rem] flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-body-sm"
      >
        {activeNode && activeFoot?.readings ? (
          <>
            {/* Two units that wrap as units: the point's name stays with its
                foot, and the value stays with its level. Splitting every token
                instead left "Waspada" alone on a second line at phone width. */}
            <span className="inline-flex items-center gap-x-1.5 whitespace-nowrap">
              <span
                aria-hidden="true"
                className={`inline-block h-2 w-2 rounded-full ${
                  activeHigh ? 'bg-warning' : 'bg-safe'
                }`}
              />
              {activeFoot.side && (
                <span className="text-muted">{sideLabel(activeFoot.side)}</span>
              )}
              <span className="font-semibold text-fg">
                {t(activeNode.labelKey, language)}
              </span>
            </span>
            <span className="inline-flex items-center gap-x-1.5 whitespace-nowrap">
              <span aria-hidden="true" className="text-muted">
                &middot;
              </span>
              <span className="tabular-data text-fg">
                {formatKpa(activeKpa)} {t('metrics.unit.kpa', language)}
              </span>
              <span aria-hidden="true" className="text-muted">
                &middot;
              </span>
              <span
                className={`font-semibold ${
                  activeHigh ? 'text-warning-ink' : 'text-safe-ink'
                }`}
              >
                {t(`risk.${activeHigh ? 'warning' : 'safe'}`, language)}
              </span>
            </span>
          </>
        ) : (
          <span className="text-muted">
            {t('dashboard.side.waiting', language)}
          </span>
        )}
      </p>

      <p id={hintId} className="sr-only">
        {t('dashboard.readoutHint', language)}
      </p>
    </div>
  );
}
