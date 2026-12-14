import { Injectable } from "@nestjs/common";
import { Prisma, type LeadPlan as LeadPlanRow } from "@prisma/client";
import type { LeadPlan } from "src/domain/leadplan.entity";
import type {
  LeadPlanPatch,
  LeadPlansRepository,
  NewLeadPlan,
} from "src/persistence/ports/leadplans.repository";
import { PrismaService } from "./prisma.service";

@Injectable()
export class PrismaLeadPlansRepository implements LeadPlansRepository {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<LeadPlan[]> {
    const rows = await this.prisma.leadPlan.findMany({ orderBy: { createdAt: "asc" } });
    return rows.map(toPlan);
  }

  async createIfMissing(plan: NewLeadPlan): Promise<void> {
    try {
      await this.prisma.leadPlan.create({ data: plan });
    } catch (error) {
      // Two first visits at the same moment: the unique tier index lets one in.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return;
      throw error;
    }
  }

  async update(id: string, patch: LeadPlanPatch): Promise<LeadPlan> {
    const { features, ...rest } = patch;
    const row = await this.prisma.leadPlan.update({
      where: { id },
      data: { ...rest, ...(features && { features: { set: features } }) },
    });
    return toPlan(row);
  }
}

function toPlan(row: LeadPlanRow): LeadPlan {
  return {
    id: row.id,
    tier: row.tier,
    name: row.name,
    tagline: row.tagline,
    badge: row.badge,
    price: row.price,
    advancePercent: row.advancePercent,
    commissionPercent: row.commissionPercent,
    commissionBonus: row.commissionBonus,
    monthlyPrice: row.monthlyPrice ?? 0,
    // A section saved empty may be missing from the document altogether.
    features: {
      website: row.features.website ?? [],
      seo: row.features.seo ?? [],
      marketing: row.features.marketing ?? [],
      deployment: row.features.deployment ?? [],
      management: row.features.management ?? [],
    },
    updatedById: row.updatedById,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
