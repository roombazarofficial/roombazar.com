import Link from "next/link";
import { formatCount } from "@/lib/format";

const SIZE = 104;
const STROKE = 10;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * One ratio against its whole, as a ring: the fill and its track are the same
 * hue, and the percent is printed in the middle with the count under it.
 */
export function ProgressRing({
  part,
  whole,
  label,
  detail,
  color,
  track,
  href,
}: {
  part: number;
  whole: number;
  label: string;
  /** Under the label, e.g. "3 of 12 leads". */
  detail?: string;
  color: string;
  track: string;
  href?: string;
}) {
  const ratio = whole > 0 ? Math.min(1, part / whole) : 0;
  const percent = Math.round(ratio * 100);
  const filled = ratio * CIRCUMFERENCE;

  const body = (
    <>
      <span className="relative block" style={{ width: SIZE, height: SIZE }}>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE} aria-hidden>
          <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" stroke={track} strokeWidth={STROKE} />
          {filled > 0 && (
            <circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              fill="none"
              stroke={color}
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeDasharray={`${filled} ${CIRCUMFERENCE}`}
              transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
            />
          )}
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-xl font-semibold tabular-nums text-ink">
          {percent}%
        </span>
      </span>
      <span className="mt-2 block text-sm font-medium text-ink">{label}</span>
      <span className="block text-xs text-ink-muted">
        {detail ?? `${formatCount(part)} of ${formatCount(whole)}`}
      </span>
    </>
  );

  const className = "flex flex-col items-center rounded-card p-2 text-center";
  return href ? (
    <Link href={href} className={`${className} transition-colors hover:bg-surface-muted`}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}
