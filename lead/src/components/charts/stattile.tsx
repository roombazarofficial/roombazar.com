import Link from "next/link";
import { Icon, type IconName } from "@/components/icons";
import { formatCount, formatRupees } from "@/lib/format";
import { cn } from "@/lib/utils/classnames";

/**
 * Each tile's color: a soft wash behind it and a solid chip for its icon.
 * The color follows what is counted (blue leads, orange visits & calls, aqua
 * commission, the status colors for interested and work started), so a tile
 * and its chart agree. Figures stay in the text colors.
 */
const TONES = {
  blue: { wash: "bg-[linear-gradient(135deg,#e6f1fd_0%,#ffffff_70%)]", chip: "bg-[#257de0]", hex: "#257de0" },
  orange: { wash: "bg-[linear-gradient(135deg,#fdebe1_0%,#ffffff_70%)]", chip: "bg-[#f47230]", hex: "#f47230" },
  violet: { wash: "bg-[linear-gradient(135deg,#ece7fc_0%,#ffffff_70%)]", chip: "bg-[#6a4ce2]", hex: "#6a4ce2" },
  pink: { wash: "bg-[linear-gradient(135deg,#fce6ef_0%,#ffffff_70%)]", chip: "bg-[#e24d8b]", hex: "#ee7fac" },
  red: { wash: "bg-[linear-gradient(135deg,#fce9e6_0%,#ffffff_70%)]", chip: "bg-brand-600", hex: "#d13421" },
  aqua: { wash: "bg-[linear-gradient(135deg,#dcf5ef_0%,#ffffff_70%)]", chip: "bg-[#00a888]", hex: "#00b894" },
} as const;

export type TileTone = keyof typeof TONES;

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
  icon,
  tone = "blue",
  spark,
}: {
  label: string;
  value: number;
  /** Whole rupees: shown as ₹1,25,000. */
  money?: boolean;
  previous?: number | null;
  periodLabel?: string;
  hint?: string;
  href?: string;
  icon?: IconName;
  tone?: TileTone;
  /** The figure over the range, drawn faintly along the tile's foot. */
  spark?: number[];
}) {
  const delta = previous === undefined || previous === null ? null : value - previous;
  const format = money ? formatRupees : formatCount;
  const colors = TONES[tone];

  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-ink-muted">{label}</p>
        {icon && (
          <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl text-white shadow-sm", colors.chip)}>
            <Icon name={icon} className="size-[18px]" />
          </span>
        )}
      </div>
      <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums text-ink">{format(value)}</p>
      {delta !== null && periodLabel && <Delta delta={delta} periodLabel={periodLabel} format={format} />}
      {hint && <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>}
      {spark && spark.length > 1 && <Sparkline values={spark} color={colors.hex} id={label} />}
    </>
  );

  const className = cn(
    "relative block h-full overflow-hidden rounded-2xl border border-line p-4 shadow-card",
    colors.wash,
    spark && spark.length > 1 && "pb-12",
  );
  return href ? (
    <Link href={href} className={cn(className, "transition-shadow hover:shadow-raised")}>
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
    <p className="mt-1 text-xs">
      <span
        className={cn(
          "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold",
          up ? "bg-success-soft text-success" : "bg-danger-soft text-danger",
        )}
      >
        <span aria-hidden>{up ? "▲" : "▼"}</span>
        {up ? "+" : "−"}
        {format(Math.abs(delta))}
      </span>
      <span className="text-ink-muted"> vs {periodLabel}</span>
    </p>
  );
}

/** A faint line and wash along the tile's foot: the shape of the range, no axis. */
function Sparkline({ values, color, id }: { values: number[]; color: string; id: string }) {
  const width = 200;
  const height = 36;
  const max = Math.max(1, ...values);
  const step = width / (values.length - 1);
  const points = values.map((value, index) => `${(index * step).toFixed(1)},${(height - 2 - (value / max) * (height - 6)).toFixed(1)}`);
  const gradient = `spark-${id.replace(/\W+/g, "-")}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="absolute inset-x-0 bottom-0 h-9 w-full"
      aria-hidden
    >
      <defs>
        <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.28} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={`M0,${height}L${points.join("L")}L${width},${height}Z`} fill={`url(#${gradient})`} />
      <path
        d={`M${points.join("L")}`}
        fill="none"
        stroke={color}
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
      />
    </svg>
  );
}
