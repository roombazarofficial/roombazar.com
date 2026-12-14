"use client";

import { useEffect, useRef, useState } from "react";
import { formatCount } from "@/lib/format";
import { CHROME } from "./palette";

export interface TrendSeries {
  key: string;
  /** Full name, for the tooltip. */
  label: string;
  /** Short name printed at the line's end. */
  endLabel: string;
  color: string;
  values: number[];
}

const PLOT_HEIGHT = 200;
const TOP = 12;
/** The x-axis labels sit in this band under the plot, inside the chart's height. */
const AXIS_BAND = 26;
const LEFT = 36;
/** Room for the end labels; without them, just for the end markers. */
const RIGHT_LABELLED = 60;
const RIGHT_BARE = 10;
const MIN_TICK_GAP = 64;

/**
 * Counts over time, one or more series on a single shared axis.
 *
 * Measured to its container so text never scales; a crosshair snaps to the
 * nearest bucket and one tooltip reads out every series there. Arrow keys do
 * the same as the pointer.
 */
export function TrendChart({
  ticks,
  titles,
  series,
  label,
  partialLast = false,
}: {
  /** Axis label per bucket. */
  ticks: string[];
  /** Tooltip heading per bucket. */
  titles: string[];
  series: TrendSeries[];
  /** What the chart shows, for screen readers. */
  label: string;
  /** The last bucket is still filling up (today, this week): its segment is dashed. */
  partialLast?: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<number | null>(null);
  const n = ticks.length;

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(260, Math.floor(entry.contentRect.width)));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const scale = niceScale(Math.max(0, ...series.flatMap((s) => s.values)));
  const y = (value: number) => TOP + PLOT_HEIGHT - (value / scale.top) * PLOT_HEIGHT;
  const height = TOP + PLOT_HEIGHT + AXIS_BAND;

  // End labels name each line, unless two ends sit too close to tell apart;
  // then the legend and the tooltip carry identity, and their room goes back
  // to the plot.
  const ends = series.map((s) => ({ s, y: y(s.values[n - 1] ?? 0) }));
  const endsApart = ends.every((a, i) => ends.every((b, j) => i === j || Math.abs(a.y - b.y) >= 14));

  const plotWidth = Math.max(40, width - LEFT - (endsApart ? RIGHT_LABELLED : RIGHT_BARE));
  const step = n > 1 ? plotWidth / (n - 1) : 0;
  const x = (index: number) => LEFT + (n > 1 ? index * step : plotWidth / 2);

  // Label the latest bucket, then every k-th one back, so ticks never collide.
  const every = n > 1 ? Math.max(1, Math.ceil(MIN_TICK_GAP / step)) : 1;
  const shownTicks: number[] = [];
  for (let index = n - 1; index >= 0; index -= every) shownTicks.push(index);


  function indexAt(clientX: number, target: SVGRectElement): number {
    const box = target.ownerSVGElement?.getBoundingClientRect();
    if (!box || n <= 1) return 0;
    const raw = Math.round((clientX - box.left - LEFT) / step);
    return Math.min(n - 1, Math.max(0, raw));
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const current = active ?? n - 1;
    const next =
      event.key === "ArrowLeft"
        ? current - 1
        : event.key === "ArrowRight"
          ? current + 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? n - 1
              : null;
    if (next === null) return;
    event.preventDefault();
    setActive(Math.min(n - 1, Math.max(0, next)));
  }

  const readout =
    active === null
      ? ""
      : `${titles[active]}: ${series.map((s) => `${s.values[active] ?? 0} ${s.label.toLowerCase()}`).join(", ")}`;

  return (
    <div
      ref={wrapRef}
      className="relative"
      tabIndex={0}
      role="group"
      aria-label={`${label}. Use the left and right arrow keys to read each point.`}
      onKeyDown={onKeyDown}
      onFocus={() => setActive((current) => current ?? n - 1)}
      onBlur={() => setActive(null)}
    >
      {/* viewBox matches the measured width, so drawing is 1:1; before the first
          measurement it scales down instead of overflowing a phone screen. */}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="block h-auto w-full overflow-visible"
        aria-hidden
      >
        {scale.ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={LEFT}
              x2={LEFT + plotWidth}
              y1={y(tick)}
              y2={y(tick)}
              stroke={tick === 0 ? CHROME.baseline : CHROME.grid}
              strokeWidth={1}
              shapeRendering="crispEdges"
            />
            <text
              x={LEFT - 8}
              y={y(tick)}
              dy="0.32em"
              textAnchor="end"
              fontSize={11}
              fill={CHROME.inkMuted}
              style={{ fontVariantNumeric: "tabular-nums" }}
            >
              {formatTick(tick)}
            </text>
          </g>
        ))}

        {shownTicks.map((index) => (
          <text
            key={index}
            x={x(index)}
            y={TOP + PLOT_HEIGHT + 18}
            textAnchor={n > 1 && index === 0 ? "start" : index === n - 1 && n > 1 ? "end" : "middle"}
            fontSize={11}
            fill={CHROME.inkMuted}
          >
            {ticks[index]}
          </text>
        ))}

        {/* A soft wash under each line, fading to the baseline. Overlapping
            washes stay light enough that both lines read on top of them. */}
        <defs>
          {series.map((s) => (
            <linearGradient key={s.key} id={`trend-fill-${s.key}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity={0.22} />
              <stop offset="100%" stopColor={s.color} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        {n > 1 &&
          series.map((s) => (
            <path
              key={`area-${s.key}`}
              d={`M${x(0).toFixed(1)},${y(0).toFixed(1)}L${s.values
                .map((value, index) => `${x(index).toFixed(1)},${y(value).toFixed(1)}`)
                .join("L")}L${x(n - 1).toFixed(1)},${y(0).toFixed(1)}Z`}
              fill={`url(#trend-fill-${s.key})`}
            />
          ))}

        {series.map((s) => {
          const points = s.values.map((value, index) => `${x(index).toFixed(1)},${y(value).toFixed(1)}`);
          const dashed = partialLast && points.length > 1;
          const solid = dashed ? points.slice(0, -1) : points;
          return (
            <g key={s.key}>
              {solid.length > 1 && (
                <path
                  d={`M${solid.join("L")}`}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}
              {dashed && (
                <path
                  d={`M${points[points.length - 2]}L${points[points.length - 1]}`}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeDasharray="5 4"
                />
              )}
            </g>
          );
        })}

        {active !== null && (
          <line
            x1={x(active)}
            x2={x(active)}
            y1={TOP}
            y2={TOP + PLOT_HEIGHT}
            stroke={CHROME.baseline}
            strokeWidth={1}
            shapeRendering="crispEdges"
          />
        )}

        {/* End markers, or the hovered point's markers: 8px, ringed in the surface color. */}
        {series.map((s) => {
          const index = active ?? n - 1;
          return (
            <circle
              key={s.key}
              cx={x(index)}
              cy={y(s.values[index] ?? 0)}
              r={4}
              fill={s.color}
              stroke={CHROME.surface}
              strokeWidth={2}
            />
          );
        })}

        {endsApart &&
          ends.map(({ s, y: endY }) => (
            <text key={s.key} x={x(n - 1) + 9} y={endY} dy="0.32em" fontSize={12} fill={CHROME.inkMuted}>
              {s.endLabel}
            </text>
          ))}

        {/* The hit area is the whole chart, margins included, so the first and
            last points are as easy to reach as the rest. Horizontal drags scrub
            (pan-y leaves vertical ones to page scrolling). */}
        <rect
          x={0}
          y={0}
          width={width}
          height={height}
          fill="transparent"
          style={{ touchAction: "pan-y" }}
          onPointerMove={(event) => setActive(indexAt(event.clientX, event.currentTarget))}
          onPointerDown={(event) => setActive(indexAt(event.clientX, event.currentTarget))}
          // A lifted finger also "leaves": keep its reading until a tap elsewhere (blur).
          onPointerLeave={(event) => {
            if (event.pointerType !== "touch") setActive(null);
          }}
          // The browser took the gesture over to scroll the page.
          onPointerCancel={() => setActive(null)}
        />
      </svg>

      {active !== null && (
        <div
          className="pointer-events-none absolute z-10 min-w-40 rounded-control border border-line bg-surface px-3 py-2 text-xs shadow-raised"
          style={
            x(active) < width / 2
              ? { left: x(active) + 12, top: TOP }
              : { right: width - x(active) + 12, top: TOP }
          }
        >
          <p className="text-ink-muted">{titles[active]}</p>
          {series.map((s) => (
            <p key={s.key} className="mt-1 flex items-center gap-2 whitespace-nowrap">
              <span aria-hidden className="h-0.5 w-3 rounded-full" style={{ backgroundColor: s.color }} />
              <strong className="font-semibold tabular-nums text-ink">{formatCount(s.values[active] ?? 0)}</strong>
              <span className="text-ink-muted">{s.label}</span>
            </p>
          ))}
        </div>
      )}

      <p className="sr-only" aria-live="polite">
        {readout}
      </p>
    </div>
  );
}

/** A round top and 3–5 ticks of whole numbers: counts never land between. */
function niceScale(max: number): { top: number; ticks: number[] } {
  if (max <= 0) return { top: 4, ticks: [0, 1, 2, 3, 4] };

  const rough = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * magnitude).find((s) => s >= rough) ?? 10 * magnitude);
  const top = Math.ceil(max / step) * step;

  const ticks: number[] = [];
  for (let tick = 0; tick <= top; tick += step) ticks.push(tick);
  return { top, ticks };
}

function formatTick(value: number): string {
  if (value < 10_000) return formatCount(value);
  return new Intl.NumberFormat("en-IN", { notation: "compact" }).format(value);
}
