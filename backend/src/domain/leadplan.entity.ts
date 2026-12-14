/*
  The website plans agents sell to restaurants.

  There are always exactly three, one per tier. Lead admins edit what each
  costs, what it includes and what the agent earns on it. A lead stores the
  terms of the plan it was sold on (LeadPlanTerms), so editing a plan later
  never changes a deal already made, or the commission owed on it.
*/

export const LEAD_PLAN_TIERS = ["silver", "gold", "platinum"] as const;
export type LeadPlanTier = (typeof LEAD_PLAN_TIERS)[number];

/** What a plan includes, grouped the way an owner asks about it. */
export const PLAN_FEATURE_SECTIONS = [
  "website",
  "seo",
  "marketing",
  "deployment",
  "management",
] as const;
export type PlanFeatureSection = (typeof PLAN_FEATURE_SECTIONS)[number];
export type LeadPlanFeatures = Record<PlanFeatureSection, string[]>;

/** The money side of a plan. All amounts are whole rupees. */
export interface LeadPlanPricing {
  price: number;
  /** Paid before the work starts; the rest on handover. */
  advancePercent: number;
  /** The agent's commission: this percent of the price… */
  commissionPercent: number;
  /** …plus this many rupees. */
  commissionBonus: number;
  /**
   * SEO and digital marketing, billed every month on top of the one-time
   * price; 0 when the plan has none. No advance and no commission on it.
   */
  monthlyPrice: number;
}

export interface LeadPlan extends LeadPlanPricing {
  id: string;
  tier: LeadPlanTier;
  name: string;
  tagline: string | null;
  /** A short label on the card, such as "Most popular". */
  badge: string | null;
  features: LeadPlanFeatures;
  updatedById: string | null;
  createdAt: string;
  updatedAt: string;
}

/** The plan a lead was sold on, as it stood when it was chosen. */
export interface LeadPlanTerms extends LeadPlanPricing {
  tier: LeadPlanTier;
  name: string;
  chosenAt: string;
}

/** Rupees due before the work starts. */
export function advanceAmount(plan: Pick<LeadPlanPricing, "price" | "advancePercent">): number {
  return Math.round((plan.price * plan.advancePercent) / 100);
}

/** Rupees the agent earns when the lead closes. */
export function commissionAmount(
  plan: Pick<LeadPlanPricing, "price" | "commissionPercent" | "commissionBonus">,
): number {
  return Math.round((plan.price * plan.commissionPercent) / 100) + plan.commissionBonus;
}

export function planTerms(plan: LeadPlan, chosenAt: string): LeadPlanTerms {
  return {
    tier: plan.tier,
    name: plan.name,
    price: plan.price,
    advancePercent: plan.advancePercent,
    commissionPercent: plan.commissionPercent,
    commissionBonus: plan.commissionBonus,
    monthlyPrice: plan.monthlyPrice,
    chosenAt,
  };
}
