"use client";

import { useState } from "react";
import { cn } from "@/lib/utils/classnames";

export interface LegendItem {
  label: string;
  color: string;
  /** Legends mirror the mark: a line key for lines, a swatch for bars. */
  mark: "line" | "rect";
}

/**
 * A chart card: what it shows, a legend when there is more than one series,
 * and a table view of the same numbers — the way to read every value without
 * hovering, and the accessible twin of the chart.
 */
export function ChartFrame({
  title,
  subtitle,
  legend,
  chart,
  table,
  className,
}: {
  title: string;
  subtitle?: string;
  legend?: LegendItem[];
  chart: React.ReactNode;
  table: React.ReactNode;
  className?: string;
}) {
  const [showTable, setShowTable] = useState(false);

  return (
    <figure className={cn("min-w-0 rounded-2xl border border-line bg-surface p-4 shadow-card", className)}>
      <div className="flex items-start justify-between gap-3">
        <figcaption className="min-w-0">
          <h3 className="text-sm font-semibold text-ink">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-ink-muted">{subtitle}</p>}
        </figcaption>
        <button
          type="button"
          onClick={() => setShowTable((shown) => !shown)}
          aria-pressed={showTable}
          className="shrink-0 rounded-control border border-line px-2.5 py-1 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
        >
          {showTable ? "Chart" : "Table"}
        </button>
      </div>

      {legend && legend.length > 1 && !showTable && <Legend items={legend} />}

      <div className="@container mt-3">{showTable ? table : chart}</div>
    </figure>
  );
}

export function Legend({ items }: { items: LegendItem[] }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted" aria-label="Legend">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className={item.mark === "line" ? "h-0.5 w-4 rounded-full" : "size-2.5 rounded-[2px]"}
            style={{ backgroundColor: item.color }}
          />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

export interface Column {
  label: string;
  numeric?: boolean;
}

export function DataTable({
  caption,
  columns,
  rows,
}: {
  caption: string;
  columns: Column[];
  rows: { key: string; cells: React.ReactNode[] }[];
}) {
  return (
    <div className="max-h-80 overflow-auto rounded-control border border-line">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-surface-muted text-xs text-ink-muted">
          <tr>
            {columns.map((column) => (
              <th
                key={column.label}
                scope="col"
                className={cn("px-3 py-2 font-medium", column.numeric ? "text-right" : "text-left")}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr key={row.key}>
              {row.cells.map((cell, index) => (
                <td
                  key={index}
                  className={cn(
                    "px-3 py-1.5 text-ink",
                    columns[index]?.numeric && "text-right tabular-nums",
                  )}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
