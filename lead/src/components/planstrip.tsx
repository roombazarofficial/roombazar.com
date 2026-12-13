import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { formatRupees } from "@/lib/format";
import { advanceAmount, commissionAmount, commissionRule } from "@/lib/plans";
import type { LeadPlan } from "@/types/lead";

/**
 * The three plans at a glance, on the dashboard: price, advance and the
 * commission on each. The full contents are on the plans page.
 */
export function PlanStrip({ plans, admin }: { plans: LeadPlan[]; admin: boolean }) {
  return (
    <section aria-labelledby="plans-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="plans-heading" className="text-sm font-semibold text-ink">
          Website plans
        </h2>
        <Link href="/plans" className="text-sm font-medium text-brand-700">
          {admin ? "See and edit plans" : "See what each includes"}
        </Link>
      </div>

      {/* A swipeable row on a phone, three columns from tablet up. */}
      <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 sm:pb-0">
        {plans.map((plan) => (
          <li key={plan.tier} className="w-64 shrink-0 snap-start sm:w-auto">
            <Link
              href={`/plans#${plan.tier}`}
              className="block h-full rounded-card border border-line bg-surface p-4 shadow-card transition-colors hover:border-brand-200"
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-semibold text-ink">{plan.name}</span>
                {plan.badge && <Badge tone="brand">{plan.badge}</Badge>}
              </span>
              <span className="mt-1 block text-2xl font-semibold tracking-tight tabular-nums text-ink">
                {formatRupees(plan.price)}
              </span>
              <span className="mt-1 block text-xs text-ink-muted">
                {formatRupees(advanceAmount(plan))} advance ({plan.advancePercent}%)
              </span>
              <span className="mt-2 block border-t border-line pt-2 text-xs text-ink-muted">
                {admin ? "Agent earns" : "You earn"}{" "}
                <span className="font-semibold tabular-nums text-ink">{formatRupees(commissionAmount(plan))}</span> ·{" "}
                {commissionRule(plan)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
