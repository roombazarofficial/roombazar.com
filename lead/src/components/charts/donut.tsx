"use client";

import { useState } from "react";
import Link from "next/link";
import { formatCount, formatRupees } from "@/lib/format";
import { cn } from "@/lib/utils/classnames";
import { CHROME } from "./palette";

export interface DonutSegment {
  key: string;
  label: string;
  value: number;
  color: string;
  /** Where the legend row leads, e.g. the leads with this status. */
  href?: string;
  /** A second figure for the legend row, e.g. what a plan sold for. */
  note?: string;
}

const SIZE = 168;
const STROKE = 22;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
/** The 2px surface gap between neighbouring segments. */
const GAP = 2;

/**
 * One whole split into a few parts. The total sits in the middle; pointing at
 * a segment or its legend row puts that part's figure there instead. Every
 * part's count and share is printed in the legend, so no figure depends on
 * telling two colors apart.
 */
export function Donut({
  segments,
  totalLabel,
  label,
  money = false,
  emptyText = "Nothing yet",
}: {
  segments: DonutSegment[];
  /** Under the total in the middle, e.g. "leads". */
  totalLabel: string;
  /** What the chart shows, for screen readers. */
  label: string;
  money?: boolean;
  emptyText?: string;
}) {
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  const shown = segments.filter((segment) => segment.value > 0);
  const format = money ? formatRupees : formatCount;
  const active = shown.find((segment) => segment.key === activeKey) ?? null;
  const gap = shown.length > 1 ? GAP : 0;

  let offset = 0;
  const arcs = shown.map((segment) => {
    const length = (segment.value / total) * CIRCUMFERENCE;
    const arc = { segment, start: offset, length };
    offset += length;
    return arc;
  });

  return (
    // Side by side only when the card is wide enough (ChartFrame's body is the
    // container); in a narrow column the legend goes under the donut, so names
    // never get cut.
    <div className="flex flex-col items-center gap-5 @lg:flex-row">
      <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE} role="img" aria-label={label}>
          <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" stroke={CHROME.grid} strokeWidth={STROKE} />
          <g transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}>
            {arcs.map(({ segment, start, length }) => (
              <circle
                key={segment.key}
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={RADIUS}
                fill="none"
                stroke={segment.color}
                strokeWidth={active?.key === segment.key ? STROKE + 4 : STROKE}
                strokeDasharray={`${Math.max(0, length - gap)} ${CIRCUMFERENCE}`}
                strokeDashoffset={-start}
                className="cursor-pointer transition-[stroke-width,opacity] duration-150"
                opacity={active && active.key !== segment.key ? 0.35 : 1}
                onPointerEnter={() => setActiveKey(segment.key)}
                onPointerLeave={() => setActiveKey(null)}
              />
            ))}
          </g>
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          {total === 0 ? (
            <span className="max-w-24 text-xs text-ink-muted">{emptyText}</span>
          ) : (
            <>
              <span className="text-2xl font-semibold tracking-tight tabular-nums text-ink">
                {format(active ? active.value : total)}
              </span>
              <span className="max-w-24 truncate text-xs text-ink-muted">
                {active ? active.label : totalLabel}
              </span>
              {active && (
                <span className="text-2xs font-medium tabular-nums text-ink-muted">{share(active.value, total)}</span>
              )}
            </>
          )}
        </div>
      </div>

      <ul className="w-full min-w-0 space-y-1" aria-label={`${label}: figures`}>
        {segments.map((segment) => {
          const row = (
            <>
              <span aria-hidden className="size-3 shrink-0 rounded-[3px]" style={{ backgroundColor: segment.color }} />
              <span className="min-w-0 flex-1 truncate text-ink">{segment.label}</span>
              {segment.note && <span className="text-xs tabular-nums text-ink-muted">{segment.note}</span>}
              <span className="font-semibold tabular-nums text-ink">{format(segment.value)}</span>
              <span className="w-10 text-right text-xs tabular-nums text-ink-muted">{share(segment.value, total)}</span>
            </>
          );
          const className = cn(
            "flex items-center gap-2 rounded-control px-2 py-1.5 text-sm transition-colors",
            activeKey === segment.key ? "bg-surface-sunken" : "hover:bg-surface-muted",
          );
          const events = {
            onPointerEnter: () => setActiveKey(segment.key),
            onPointerLeave: () => setActiveKey(null),
            onFocus: () => setActiveKey(segment.key),
            onBlur: () => setActiveKey(null),
          };
          return (
            <li key={segment.key}>
              {segment.href ? (
                <Link href={segment.href} className={className} {...events}>
                  {row}
                </Link>
              ) : (
                <div className={className} {...events}>
                  {row}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function share(value: number, total: number): string {
  if (total === 0) return "–";
  return `${Math.round((value / total) * 100)}%`;
}
