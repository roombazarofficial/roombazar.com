import { formatRupees } from "@/lib/format";
import type { LeadStatus, PlanPricing, PlanSection, PlanTerms, PlanTier } from "@/types/lead";

/*
  Plan arithmetic, the same as the API's (backend/src/domain/leadplan.entity.ts):
  whole rupees, rounded to the nearest rupee.
*/

export const PLAN_SECTIONS: PlanSection[] = ["website", "seo", "marketing", "deployment", "management"];

export const PLAN_SECTION_LABEL: Record<PlanSection, string> = {
  website: "Website",
  seo: "SEO",
  marketing: "Digital marketing",
  deployment: "Deployment & hosting",
  management: "Management & support",
};

export const PLAN_TIER_LABEL: Record<PlanTier, string> = {
  silver: "Silver",
  gold: "Gold",
  platinum: "Platinum",
};

/** Rupees due before the work starts. */
export function advanceAmount(plan: Pick<PlanPricing, "price" | "advancePercent">): number {
  return Math.round((plan.price * plan.advancePercent) / 100);
}

/** Rupees the agent earns when the lead closes. */
export function commissionAmount(plan: Pick<PlanPricing, "price" | "commissionPercent" | "commissionBonus">): number {
  return Math.round((plan.price * plan.commissionPercent) / 100) + plan.commissionBonus;
}

/** How the commission is worked out: "10%", "10% + ₹5,000", "₹5,000". */
export function commissionRule(plan: Pick<PlanPricing, "commissionPercent" | "commissionBonus">): string {
  const parts = [
    plan.commissionPercent > 0 ? `${plan.commissionPercent}%` : null,
    plan.commissionBonus > 0 ? formatRupees(plan.commissionBonus) : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" + ") : "None";
}

/** Once the work has started the plan is the deal, so only a lead admin changes it. */
export function planLocked(lead: { status: LeadStatus; plan: PlanTerms | null }): boolean {
  return lead.plan !== null && (lead.status === "open" || lead.status === "closed");
}

/** Where the money stands on a lead with a plan. */
export function planMoney(plan: PlanPricing, received: number) {
  const advance = advanceAmount(plan);
  return {
    advance,
    /** Still owed towards the advance. */
    advanceDue: Math.max(0, advance - received),
    /** Still owed in all. */
    balance: Math.max(0, plan.price - received),
    commission: commissionAmount(plan),
  };
}
