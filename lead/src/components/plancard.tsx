import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { formatDate, formatRupees } from "@/lib/format";
import { PLAN_SECTIONS, PLAN_SECTION_LABEL, planSectionLabel, advanceAmount, commissionAmount, commissionRule, featureLine } from "@/lib/plans";
import { cn } from "@/lib/utils/classnames";
import type { LeadPlan } from "@/types/lead";

/**
 * One plan in full: price, the advance, everything it includes, and (for the
 * team, not the owner) what the agent earns on it.
 */
export function PlanCard({
  plan,
  showCommission,
  editHref,
  className,
}: {
  plan: LeadPlan;
  /** Off in the customer view, which an agent shows the owner. */
  showCommission: boolean;
  /** Lead admins: where to edit it. */
  editHref?: string;
  className?: string;
}) {
  const advance = advanceAmount(plan);

  return (
    <article
      id={plan.tier}
      aria-labelledby={`${plan.tier}-name`}
      className={cn("flex min-w-0 scroll-mt-20 flex-col rounded-card border border-line bg-surface p-5 shadow-card", className)}
    >
      <header>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id={`${plan.tier}-name`} className="text-lg font-semibold text-ink">
            {plan.name}
          </h2>
          {plan.badge && <Badge tone="brand">{plan.badge}</Badge>}
        </div>
        {plan.tagline && <p className="mt-1 text-sm text-ink-muted">{plan.tagline}</p>}

        <p className="mt-4 flex flex-wrap items-baseline gap-x-2">
          <span className="text-3xl font-semibold tracking-tight tabular-nums text-ink">{formatRupees(plan.price)}</span>
          {plan.monthlyPrice > 0 && <span className="text-sm text-ink-muted">one-time</span>}
        </p>
        {plan.monthlyPrice > 0 && (
          <p className="mt-1 text-base font-semibold text-ink">
            + <span className="tabular-nums">{formatRupees(plan.monthlyPrice)}</span>
            <span className="font-normal text-ink-muted"> a month for SEO & digital marketing</span>
          </p>
        )}
        <p className="mt-1 text-sm text-ink-muted">
          {plan.advancePercent > 0 ? (
            <>
              <span className="font-medium text-ink">{formatRupees(advance)}</span> advance ({plan.advancePercent}%) to
              start, {formatRupees(plan.price - advance)} on handover
            </>
          ) : (
            "Paid in full on handover"
          )}
        </p>

        {showCommission && (
          <p className="mt-3 rounded-control bg-surface-sunken px-3 py-2 text-sm text-ink">
            Agent earns <span className="font-semibold tabular-nums">{formatRupees(commissionAmount(plan))}</span>
            <span className="text-ink-muted">
              {" "}
              · {commissionRule(plan)} of the one-time price, when the lead closes
            </span>
          </p>
        )}
      </header>

      <div className="mt-5 flex-1 space-y-4 border-t border-line pt-4">
        {PLAN_SECTIONS.map((section) => {
          const lines = plan.features[section];
          return (
            <section key={section} aria-label={PLAN_SECTION_LABEL[section]}>
              <h3 className="text-xs font-semibold tracking-wide text-ink-muted uppercase">{planSectionLabel(section, plan)}</h3>
              {lines.length === 0 ? (
                <p className="mt-1.5 text-sm text-ink-subtle">Not included</p>
              ) : (
                <ul className="mt-1.5 space-y-1.5">
                  {lines.map((line, index) => {
                    const { included, text } = featureLine(line);
                    return (
                      <li
                        key={`${index}-${line}`}
                        className={included ? "flex gap-2 text-sm text-ink" : "flex gap-2 text-sm text-ink-subtle"}
                      >
                        <span
                          aria-hidden
                          className={
                            included ? "mt-px shrink-0 font-semibold text-success" : "mt-px shrink-0 font-semibold text-danger/70"
                          }
                        >
                          {included ? "✓" : "✗"}
                        </span>
                        <span className="min-w-0 break-words">
                          {!included && <span className="sr-only">Not included: </span>}
                          {text}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      {editHref && (
        <footer className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="text-xs text-ink-subtle">
            {plan.updatedByName ? `Edited by ${plan.updatedByName}, ${formatDate(plan.updatedAt)}` : "Default content"}
          </p>
          <Link href={editHref} className={buttonStyles({ size: "sm", variant: "secondary" })}>
            Edit {plan.name}
          </Link>
        </footer>
      )}
    </article>
  );
}
