import Link from "next/link";
import { routes } from "@/lib/constants/routes";
import { cn } from "@/lib/utils/classnames";

/** "Profile 50% complete" bar: 25% per verification, four in all. */
export function ProfileCompletion({
  percent,
  done,
  total,
  showLink = false,
  className,
}: {
  percent: number;
  done: number;
  total: number;
  showLink?: boolean;
  className?: string;
}) {
  const complete = percent >= 100;

  return (
    <div className={cn("rounded-card border border-line bg-surface p-4", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium text-ink">
          Profile {percent}% complete
        </p>
        <p className="text-xs text-ink-muted">
          {done} of {total} verified
          {showLink && !complete && (
            <>
              {" · "}
              <Link href={routes.verification} className="text-brand-700 underline">
                Complete now
              </Link>
            </>
          )}
        </p>
      </div>
      <div
        className="mt-3 h-2 overflow-hidden rounded-full bg-surface-sunken"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label="Profile completion"
      >
        <div
          className={cn(
            "h-full rounded-full transition-all",
            complete ? "bg-success" : "bg-brand-600",
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
      {!complete && (
        <p className="mt-2 text-xs text-ink-subtle">
          Each verification adds 25%. A fully verified profile gets more enquiries.
        </p>
      )}
    </div>
  );
}
