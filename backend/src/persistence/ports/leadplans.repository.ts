import type { LeadPlan } from "src/domain/leadplan.entity";

export const LEAD_PLANS_REPOSITORY = Symbol("LEAD_PLANS_REPOSITORY");

export type NewLeadPlan = Omit<LeadPlan, "id" | "createdAt" | "updatedAt">;

/** Everything but the tier: a plan never changes which tier it is. */
export type LeadPlanPatch = Partial<Omit<LeadPlan, "id" | "tier" | "createdAt" | "updatedAt">>;

export interface LeadPlansRepository {
  /** Every stored plan, oldest first. */
  list(): Promise<LeadPlan[]>;
  /** Stores the plan unless its tier already has one. */
  createIfMissing(plan: NewLeadPlan): Promise<void>;
  update(id: string, patch: LeadPlanPatch): Promise<LeadPlan>;
}
