import { METER } from "@/components/charts/palette";
import { cn } from "@/lib/utils/classnames";

/** How much of the work is done: a thin meter with the percent printed above it. */
export function WorkMeter({
  value,
  label = "Work done",
  dense = false,
}: {
  value: number;
  label?: string;
  /** 4px bar for lists; 8px otherwise. */
  dense?: boolean;
}) {
  const percent = Math.max(0, Math.min(100, Math.round(value)));

  return (
    <div>
      <div className={cn("flex items-baseline justify-between gap-2", dense ? "text-xs" : "text-sm")}>
        <span className="text-ink-muted">{label}</span>
        <span className="font-semibold tabular-nums text-ink">{percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className={cn("mt-1 overflow-hidden rounded-full", dense ? "h-1" : "h-2")}
        style={{ backgroundColor: METER.track }}
      >
        <div className="h-full rounded-full" style={{ width: `${percent}%`, backgroundColor: METER.fill }} />
      </div>
    </div>
  );
}
