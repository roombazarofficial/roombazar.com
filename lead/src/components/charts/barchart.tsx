"use client";

import { useState } from "react";
import { formatCount, formatRupees, percent } from "@/lib/format";
import { CHROME } from "./palette";

export interface BarSeries {
  key: string;
  label: string;
  color: string;
  /** Noun for the tooltip and screen readers: "leads", "visits & calls". */
  unit: string;
  /** For the share in the tooltip; omit when shares mean nothing. */
  total?: number;
  /** Values are whole rupees: printed as ₹9,000. */
  money?: boolean;
}

export interface BarRow {
  key: string;
  label: string;
  /** A short second line under the label, such as "Inactive". */
  note?: string;
  /** One value per series, in series order. */
  values: number[];
}

/**
 * Horizontal bars from one baseline, rows in the order given (pipeline order
 * for statuses, largest first for agents). Each bar's value is printed at its
 * tip; hovering or focusing a bar adds its share. With two series the bars are
 * grouped per row, 2px apart.
 */
export function BarChart({ series, rows, label }: { series: BarSeries[]; rows: BarRow[]; label: string }) {
  const [active, setActive] = useState<string | null>(null);
  const max = Math.max(1, ...rows.flatMap((row) => row.values));
  const grouped = series.length > 1;
  // Thin marks: never fill the row; grouped bars split the same height.
  const thickness = grouped ? 10 : 16;

  return (
    <ul aria-label={label} className="space-y-2">
      {rows.map((row) => (
        <li key={row.key} className="grid grid-cols-[minmax(5rem,8.5rem)_1fr] items-center gap-3">
          <span className="min-w-0">
            <span className="block truncate text-sm text-ink" title={row.label}>
              {row.label}
            </span>
            {/* Wraps rather than truncates: a note can carry a figure, such as pending commission. */}
            {row.note && <span className="block text-xs break-words text-ink-muted">{row.note}</span>}
          </span>

          <div className="flex flex-col gap-[2px] border-l" style={{ borderColor: CHROME.baseline }}>
            {series.map((s, index) => {
              const value = row.values[index] ?? 0;
              const id = `${row.key}:${s.key}`;
              const share = s.total ? percent(value, s.total) : null;
              const name = row.note ? `${row.label} (${row.note})` : row.label;
              const shown = s.money ? formatRupees(value) : formatCount(value);
              const description = `${grouped ? `${s.label}, ` : ""}${name}: ${shown}${s.money ? "" : ` ${s.unit}`}${share ? ` (${share})` : ""}`;

              return (
                <div
                  key={s.key}
                  tabIndex={0}
                  aria-label={description}
                  onPointerEnter={() => setActive(id)}
                  // A lifted finger also "leaves": keep the tooltip until a tap elsewhere (blur).
                  onPointerLeave={(event) => {
                    if (event.pointerType !== "touch") setActive((current) => (current === id ? null : current));
                  }}
                  onFocus={() => setActive(id)}
                  onBlur={() => setActive(null)}
                  // The hit area is the whole lane, not just the painted bar.
                  className="relative flex items-center py-[3px] outline-offset-1"
                >
                  <span
                    aria-hidden
                    className="block rounded-r-[4px] transition-opacity"
                    style={{
                      // Room at the tip for the printed value; rupees run longer.
                      width: `calc((100% - ${s.money ? "5.5rem" : "3.25rem"}) * ${value / max})`,
                      height: thickness,
                      backgroundColor: s.color,
                      opacity: active === id ? 0.8 : 1,
                    }}
                  />
                  <span aria-hidden className="ml-1.5 text-xs tabular-nums text-ink">
                    {shown}
                  </span>

                  {active === id && (
                    <span
                      role="presentation"
                      className="pointer-events-none absolute bottom-full left-0 z-10 mb-1 whitespace-nowrap rounded-control border border-line bg-surface px-3 py-2 text-xs shadow-raised"
                    >
                      <span className="block text-ink-muted">{name}</span>
                      <span className="mt-1 flex items-center gap-2">
                        <span aria-hidden className="h-0.5 w-3 rounded-full" style={{ backgroundColor: s.color }} />
                        <strong className="font-semibold tabular-nums text-ink">{shown}</strong>
                        <span className="text-ink-muted">
                          {s.label}
                          {share && ` · ${share}`}
                        </span>
                      </span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </li>
      ))}
    </ul>
  );
}
