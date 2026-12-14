import { Inject, Injectable } from "@nestjs/common";
import { NotFound } from "src/common/errors/domain.errors";
import type { User } from "src/domain/user.entity";
import { LEAD_PLAN_TIERS, PLAN_FEATURE_SECTIONS, type LeadPlan, type LeadPlanTier } from "src/domain/leadplan.entity";
import {
  LEAD_PLANS_REPOSITORY,
  type LeadPlansRepository,
} from "src/persistence/ports/leadplans.repository";
import {
  USERS_REPOSITORY,
  type UsersRepository,
} from "src/persistence/ports/users.repository";
import { DEFAULT_PLANS } from "./defaultplans";
import type { UpdatePlanDto } from "./dto/restaurantleads.dto";

/**
 * The three website plans: Silver, Gold and Platinum.
 *
 * Everyone on the lead team reads them (agents sell from them); lead admins
 * edit them. They are created with default content the first time anyone
 * reads them, so a fresh database needs no seeding.
 */
@Injectable()
export class LeadPlansService {
  constructor(
    @Inject(LEAD_PLANS_REPOSITORY) private readonly plans: LeadPlansRepository,
    @Inject(USERS_REPOSITORY) private readonly users: UsersRepository,
  ) {}

  /** All three plans, cheapest tier first. */
  async list(): Promise<LeadPlan[]> {
    let stored = await this.plans.list();

    const missing = LEAD_PLAN_TIERS.filter((tier) => !stored.some((plan) => plan.tier === tier));
    if (missing.length > 0) {
      for (const tier of missing) {
        await this.plans.createIfMissing({ ...DEFAULT_PLANS[tier], updatedById: null });
      }
      stored = await this.plans.list();
    }

    // A plan nobody has edited still shows the default content, so when the
    // defaults improve, it follows them. Once a lead admin saves a plan it is
    // theirs and is never touched again. Leads already sold keep their terms.
    const stale = stored.filter((plan) => plan.updatedById === null && !matchesDefault(plan));
    if (stale.length > 0) {
      for (const plan of stale) {
        const { tier: _tier, ...content } = DEFAULT_PLANS[plan.tier];
        await this.plans.update(plan.id, { ...content, updatedById: null });
      }
      stored = await this.plans.list();
    }

    // Oldest first: should a tier ever be stored twice, the same one always wins.
    return LEAD_PLAN_TIERS.map((tier) => {
      const plan = stored.find((row) => row.tier === tier);
      if (!plan) throw new Error(`The ${tier} plan could not be created`);
      return plan;
    });
  }

  async find(tier: LeadPlanTier): Promise<LeadPlan> {
    const plan = (await this.list()).find((row) => row.tier === tier);
    if (!plan) throw new NotFound("Plan");
    return plan;
  }

  /** The plans page: each plan with who last edited it. */
  async present() {
    const plans = await this.list();
    const editors = plans.flatMap((plan) => (plan.updatedById ? [plan.updatedById] : []));
    const people = editors.length > 0 ? await this.users.findManyByIds(editors) : new Map<string, User>();

    return plans.map((plan) => ({
      ...plan,
      updatedByName: plan.updatedById ? (people.get(plan.updatedById)?.name ?? "Removed account") : null,
    }));
  }

  /**
   * Replaces a plan's content and terms. Leads already sold on it keep the
   * terms they were sold on; only leads that choose it from now on get these.
   */
  async update(actor: User, tier: string, dto: UpdatePlanDto) {
    if (!isPlanTier(tier)) throw new NotFound("Plan");
    const plan = await this.find(tier);

    const updated = await this.plans.update(plan.id, {
      name: dto.name,
      tagline: dto.tagline ?? null,
      badge: dto.badge ?? null,
      price: dto.price,
      advancePercent: dto.advancePercent,
      commissionPercent: dto.commissionPercent,
      commissionBonus: dto.commissionBonus,
      monthlyPrice: dto.monthlyPrice,
      features: dto.features,
      updatedById: actor.id,
    });

    return { ...updated, updatedByName: actor.name };
  }
}

/** Whether a stored plan has exactly its tier's default content and terms. */
function matchesDefault(plan: LeadPlan): boolean {
  const fallback = DEFAULT_PLANS[plan.tier];
  const content = (source: Omit<LeadPlan, "id" | "tier" | "updatedById" | "createdAt" | "updatedAt">) =>
    JSON.stringify([
      source.name,
      source.tagline,
      source.badge,
      source.price,
      source.advancePercent,
      source.commissionPercent,
      source.commissionBonus,
      source.monthlyPrice,
      PLAN_FEATURE_SECTIONS.map((section) => source.features[section]),
    ]);
  return content(plan) === content(fallback);
}

export function isPlanTier(value: unknown): value is LeadPlanTier {
  return typeof value === "string" && (LEAD_PLAN_TIERS as readonly string[]).includes(value);
}
