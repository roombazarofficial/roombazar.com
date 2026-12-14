import Link from "next/link";
import { Icon } from "@/components/icons";
import { formatRupees } from "@/lib/format";
import { advanceAmount, commissionAmount, commissionRule } from "@/lib/plans";
import { cn } from "@/lib/utils/classnames";
import type { LeadPlan, PlanTier } from "@/types/lead";

/** Each tier's card fill: brushed silver, warm gold, deep platinum. */
const TIER_STYLE: Record<PlanTier, { card: string; text: string; muted: string; badge: string; rule: string }> = {
  silver: {
    card: "bg-[linear-gradient(140deg,#f4f6f9_0%,#dfe4eb_100%)] border-[#d5dbe3]",
    text: "text-ink",
    muted: "text-ink-muted",
    badge: "bg-white/80 text-ink",
    rule: "border-black/10",
  },
  gold: {
    card: "bg-[linear-gradient(140deg,#fff6db_0%,#f8cd5b_100%)] border-[#f1c34a]",
    text: "text-[#3d2c00]",
    muted: "text-[#5c4708]",
    badge: "bg-[#3d2c00] text-[#ffe9a8]",
    rule: "border-[#3d2c00]/15",
  },
  platinum: {
    card: "bg-[linear-gradient(140deg,#2b1f55_0%,#6a4ce2_100%)] border-[#4b37a8]",
    text: "text-white",
    muted: "text-white/75",
    badge: "bg-white/20 text-white",
    rule: "border-white/20",
  },
};

/**
 * The three plans at a glance, on the dashboard: price, advance and the
 * commission on each. The full contents are on the plans page.
 */
export function PlanStrip({ plans, admin }: { plans: LeadPlan[]; admin: boolean }) {
  return (
    <section aria-labelledby="plans-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="plans-heading" className="flex items-center gap-2 text-base font-semibold text-ink">
          <span className="grid size-7 place-items-center rounded-lg bg-brand-100 text-brand-700">
            <Icon name="plans" className="size-4" />
          </span>
          Website plans
        </h2>
        <Link href="/plans" className="text-sm font-medium text-brand-700 hover:underline">
          {admin ? "See and edit plans →" : "See what each includes →"}
        </Link>
      </div>

      {/* A swipeable row on a phone, three columns from tablet up. */}
      <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 sm:pb-0">
        {plans.map((plan) => {
          const style = TIER_STYLE[plan.tier];
          return (
            <li key={plan.tier} className="w-64 shrink-0 snap-start sm:w-auto">
              <Link
                href={`/plans#${plan.tier}`}
                className={cn(
                  "relative block h-full overflow-hidden rounded-2xl border p-5 shadow-card transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-raised",
                  style.card,
                )}
              >
                {/* A soft highlight circle in the corner, for depth. */}
                <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 size-32 rounded-full bg-white/20" />
                <span className="relative flex items-center justify-between gap-2">
                  <span className={cn("text-lg font-semibold", style.text)}>{plan.name}</span>
                  {plan.badge && (
                    <span className={cn("rounded-full px-2.5 py-1 text-2xs font-semibold", style.badge)}>{plan.badge}</span>
                  )}
                </span>
                <span className={cn("relative mt-2 block text-3xl font-bold tracking-tight tabular-nums", style.text)}>
                  {formatRupees(plan.price)}
                </span>
                {plan.monthlyPrice > 0 && (
                  <span className={cn("relative mt-0.5 block text-sm font-semibold", style.text)}>
                    + <span className="tabular-nums">{formatRupees(plan.monthlyPrice)}</span>
                    <span className={cn("font-normal", style.muted)}> / month SEO & marketing</span>
                  </span>
                )}
                <span className={cn("relative mt-1 block text-xs", style.muted)}>
                  {formatRupees(advanceAmount(plan))} advance ({plan.advancePercent}%) of the one-time price
                </span>
                <span className={cn("relative mt-3 block border-t pt-3 text-xs", style.rule, style.muted)}>
                  {admin ? "Agent earns" : "You earn"}{" "}
                  <span className={cn("text-sm font-semibold tabular-nums", style.text)}>
                    {formatRupees(commissionAmount(plan))}
                  </span>{" "}
                  · {commissionRule(plan)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
