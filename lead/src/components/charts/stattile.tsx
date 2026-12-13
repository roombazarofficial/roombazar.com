import Link from "next/link";
import { formatCount, formatRupees } from "@/lib/format";
import { cn } from "@/lib/utils/classnames";

/**
 * A headline number: label, value, and how it moved against the previous
 * period. Up is good for every figure on this dashboard, so up reads green
 * and down reads red — always with an arrow and a sign, never color alone.
 */
export function StatTile({
  label,
  value,
  previous,
  periodLabel,
  hint,
  href,
  money = false,
}: {
  label: string;
  value: number;
  /** Whole rupees: shown as ₹1,25,000. */
  money?: boolean;
  previous?: number | null;
  periodLabel?: string;
  hint?: string;
  href?: string;
}) {
  const delta = previous === undefined || previous === null ? null : value - previous;
  const format = money ? formatRupees : formatCount;

  const body = (
    <>
      <p className="text-xs font-medium text-ink-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-ink">{format(value)}</p>
      {delta !== null && periodLabel && <Delta delta={delta} periodLabel={periodLabel} format={format} />}
      {hint && <p className="mt-0.5 text-xs text-ink-subtle">{hint}</p>}
    </>
  );

  const className = "block rounded-card border border-line bg-surface p-4 shadow-card";
  return href ? (
    <Link href={href} className={cn(className, "transition-colors hover:border-brand-200")}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

function Delta({
  delta,
  periodLabel,
  format,
}: {
  delta: number;
  periodLabel: string;
  format: (value: number) => string;
}) {
  if (delta === 0) {
    return <p className="mt-1 text-xs text-ink-muted">No change vs {periodLabel}</p>;
  }

  const up = delta > 0;
  return (
    <p className={cn("mt-1 text-xs font-medium", up ? "text-success" : "text-danger")}>
      <span aria-hidden>{up ? "▲" : "▼"} </span>
      {up ? "+" : "−"}
      {format(Math.abs(delta))}
      <span className="font-normal text-ink-muted"> vs {periodLabel}</span>
    </p>
  );
}
