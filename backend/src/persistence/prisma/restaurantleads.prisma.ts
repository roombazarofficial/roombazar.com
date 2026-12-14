import { Injectable } from "@nestjs/common";
import type {
  Prisma,
  RestaurantLead as LeadRow,
  RestaurantLeadActivity as ActivityRow,
} from "@prisma/client";
import type {
  ActivityFact,
  LeadDocument,
  LeadFact,
  RestaurantLead,
  RestaurantLeadActivity,
  RestaurantLeadActivityKind,
  RestaurantLeadStatus,
  WonLeadFact,
} from "src/domain/restaurantlead.entity";
import type { LeadPlanTerms } from "src/domain/leadplan.entity";
import {
  emptyStatusCounts,
  type AddRestaurantLeadActivityInput,
  type CreateRestaurantLeadInput,
  type LeadStatsScope,
  type RecordProgressInput,
  type RestaurantLeadCriteria,
  type RestaurantLeadPage,
  type RestaurantLeadPatch,
  type RestaurantLeadsRepository,
  type StatusCounts,
} from "src/persistence/ports/restaurantleads.repository";
import { PrismaService } from "./prisma.service";
import { isValidObjectId } from "./mappers";

type DocumentRow = LeadRow["documents"][number];
type PlanRow = NonNullable<LeadRow["plan"]>;

/** Statuses a follow-up date still matters for. */
const FOLLOW_UP_STATUSES: RestaurantLeadStatus[] = ["pending", "interested", "open"];

@Injectable()
export class PrismaRestaurantLeadsRepository implements RestaurantLeadsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateRestaurantLeadInput): Promise<RestaurantLead> {
    const { photoUrls, documents, plan, nextFollowUpAt, openedAt, closedAt, ...rest } = input;
    const row = await this.prisma.restaurantLead.create({
      data: {
        ...rest,
        photoUrls: { set: photoUrls },
        documents: documents.map(toDocumentRow),
        plan: plan ? toPlanRow(plan) : null,
        nextFollowUpAt: toDate(nextFollowUpAt),
        openedAt: toDate(openedAt),
        closedAt: toDate(closedAt),
      },
    });
    return toLead(row);
  }

  async findById(id: string): Promise<RestaurantLead | null> {
    if (!isValidObjectId(id)) return null;
    const row = await this.prisma.restaurantLead.findUnique({ where: { id } });
    return row ? toLead(row) : null;
  }

  async findByContactPhone(phone: string): Promise<RestaurantLead | null> {
    const row = await this.prisma.restaurantLead.findFirst({
      where: { contactPhone: phone },
    });
    return row ? toLead(row) : null;
  }

  async list(criteria: RestaurantLeadCriteria): Promise<RestaurantLeadPage> {
    const where = whereFor(criteria);

    const [rows, totalItems] = await Promise.all([
      this.prisma.restaurantLead.findMany({
        where,
        // A follow-up list reads soonest-first; everything else newest-first.
        orderBy: criteria.followUpBefore
          ? { nextFollowUpAt: "asc" }
          : { lastActivityAt: "desc" },
        skip: (criteria.page - 1) * criteria.pageSize,
        take: criteria.pageSize,
      }),
      this.prisma.restaurantLead.count({ where }),
    ]);

    return {
      items: rows.map(toLead),
      page: criteria.page,
      pageSize: criteria.pageSize,
      totalItems,
      totalPages: Math.max(1, Math.ceil(totalItems / criteria.pageSize)),
    };
  }

  async update(id: string, patch: RestaurantLeadPatch): Promise<RestaurantLead> {
    const row = await this.prisma.restaurantLead.update({
      where: { id },
      data: patchData(patch),
    });
    return toLead(row);
  }

  async delete(id: string): Promise<void> {
    // Mongo has no FK cascade at the database level; Prisma emulates it, but
    // being explicit keeps orphaned activities impossible either way.
    await this.prisma.$transaction([
      this.prisma.restaurantLeadActivity.deleteMany({ where: { leadId: id } }),
      this.prisma.restaurantLead.delete({ where: { id } }),
    ]);
  }

  async countByStatus(agentId?: string): Promise<StatusCounts> {
    const groups = await this.prisma.restaurantLead.groupBy({
      by: ["status"],
      where: agentId ? { agentId } : {},
      _count: { _all: true },
    });
    const counts = emptyStatusCounts();
    for (const group of groups) counts[group.status] = group._count._all;
    return counts;
  }

  async countFollowUpsDue(before: Date, agentId?: string): Promise<number> {
    return this.prisma.restaurantLead.count({
      where: {
        ...(agentId ? { agentId } : {}),
        status: { in: FOLLOW_UP_STATUSES },
        nextFollowUpAt: { lte: before },
      },
    });
  }

  async countByAgent(): Promise<Map<string, StatusCounts>> {
    const groups = await this.prisma.restaurantLead.groupBy({
      by: ["agentId", "status"],
      _count: { _all: true },
    });
    const byAgent = new Map<string, StatusCounts>();
    for (const group of groups) {
      const counts = byAgent.get(group.agentId) ?? emptyStatusCounts();
      counts[group.status] = group._count._all;
      byAgent.set(group.agentId, counts);
    }
    return byAgent;
  }

  async addActivity(
    input: AddRestaurantLeadActivityInput,
  ): Promise<RestaurantLeadActivity> {
    const [row] = await this.prisma.$transaction([
      this.prisma.restaurantLeadActivity.create({ data: activityData(input) }),
      this.prisma.restaurantLead.update({
        where: { id: input.leadId },
        data: { lastActivityAt: new Date() },
      }),
    ]);
    return toActivity(row);
  }

  async recordProgress(
    input: RecordProgressInput,
  ): Promise<{ lead: RestaurantLead; activity: RestaurantLeadActivity }> {
    const [activityRow, leadRow] = await this.prisma.$transaction([
      this.prisma.restaurantLeadActivity.create({ data: activityData(input.activity) }),
      this.prisma.restaurantLead.update({
        where: { id: input.activity.leadId },
        data: {
          ...patchData(input.patch),
          // $inc, not read-then-write: two updates saved together both count.
          depositTotal: { increment: input.depositIncrement },
          lastActivityAt: new Date(),
        },
      }),
    ]);
    return { lead: toLead(leadRow), activity: toActivity(activityRow) };
  }

  async listActivities(leadId: string): Promise<RestaurantLeadActivity[]> {
    if (!isValidObjectId(leadId)) return [];
    const rows = await this.prisma.restaurantLeadActivity.findMany({
      where: { leadId },
      orderBy: { createdAt: "desc" },
    });
    return rows.map(toActivity);
  }

  async leadFacts(scope: LeadStatsScope): Promise<LeadFact[]> {
    return this.prisma.restaurantLead.findMany({
      where: leadScope(scope),
      // Only what is counted: a year of leads stays a small payload.
      select: { agentId: true, status: true, createdAt: true },
    });
  }

  async activityFacts(
    scope: LeadStatsScope,
    kinds: RestaurantLeadActivityKind[],
  ): Promise<ActivityFact[]> {
    return this.prisma.restaurantLeadActivity.findMany({
      where: { ...leadScope(scope), kind: { in: kinds } },
      select: { agentId: true, kind: true, outcome: true, depositAmount: true, createdAt: true },
    });
  }

  async countLeads(
    scope: LeadStatsScope,
    statuses?: RestaurantLeadStatus[],
  ): Promise<number> {
    return this.prisma.restaurantLead.count({
      where: { ...leadScope(scope), ...(statuses && { status: { in: statuses } }) },
    });
  }

  async countActivities(
    scope: LeadStatsScope,
    kinds: RestaurantLeadActivityKind[],
  ): Promise<number> {
    return this.prisma.restaurantLeadActivity.count({
      where: { ...leadScope(scope), kind: { in: kinds } },
    });
  }

  async sumDeposits(scope: LeadStatsScope): Promise<number> {
    const result = await this.prisma.restaurantLeadActivity.aggregate({
      where: { ...leadScope(scope), kind: "progress" },
      _sum: { depositAmount: true },
    });
    return result._sum.depositAmount ?? 0;
  }

  async firstLeadAt(agentId?: string): Promise<Date | null> {
    const row = await this.prisma.restaurantLead.findFirst({
      where: agentId ? { agentId } : {},
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    });
    return row?.createdAt ?? null;
  }

  async wonLeadFacts(agentId?: string): Promise<WonLeadFact[]> {
    const rows = await this.prisma.restaurantLead.findMany({
      where: { ...(agentId ? { agentId } : {}), status: { in: ["open", "closed"] } },
      select: { agentId: true, status: true, plan: true, openedAt: true, closedAt: true },
    });
    return rows.map((row) => ({ ...row, plan: row.plan ? toPlanTerms(row.plan) : null }));
  }
}

/** Shared by leads and activities: both carry agentId and createdAt. */
function leadScope(scope: LeadStatsScope) {
  return {
    ...(scope.agentId ? { agentId: scope.agentId } : {}),
    createdAt: { gte: scope.from, lt: scope.to },
  };
}

function whereFor(criteria: RestaurantLeadCriteria): Prisma.RestaurantLeadWhereInput {
  const where: Prisma.RestaurantLeadWhereInput = {};

  if (criteria.agentId) where.agentId = criteria.agentId;
  if (criteria.status) where.status = criteria.status;

  if (criteria.followUpBefore) {
    where.nextFollowUpAt = { lte: criteria.followUpBefore };
    // A closed lead with a stale follow-up date is not something to chase.
    if (!criteria.status) where.status = { in: FOLLOW_UP_STATUSES };
  }

  const query = criteria.query?.trim();
  if (query) {
    const contains = { contains: query, mode: "insensitive" as const };
    where.OR = [
      { restaurantName: contains },
      { ownerName: contains },
      { contactPhone: { contains: query } },
      { area: contains },
      { city: contains },
    ];
  }

  return where;
}

/** A domain patch as a Prisma update: dates parsed, lists replaced whole. */
function patchData(patch: RestaurantLeadPatch): Prisma.RestaurantLeadUpdateInput {
  const { nextFollowUpAt, openedAt, closedAt, lastActivityAt, photoUrls, documents, plan, ...rest } =
    patch;
  return {
    ...rest,
    ...(photoUrls !== undefined && { photoUrls: { set: photoUrls } }),
    ...(documents !== undefined && { documents: { set: documents.map(toDocumentRow) } }),
    ...(plan !== undefined && { plan: { set: plan ? toPlanRow(plan) : null } }),
    ...(nextFollowUpAt !== undefined && { nextFollowUpAt: toDate(nextFollowUpAt) }),
    ...(openedAt !== undefined && { openedAt: toDate(openedAt) }),
    ...(closedAt !== undefined && { closedAt: toDate(closedAt) }),
    ...(lastActivityAt !== undefined && { lastActivityAt: new Date(lastActivityAt) }),
  };
}

function activityData(
  input: AddRestaurantLeadActivityInput,
): Prisma.RestaurantLeadActivityUncheckedCreateInput {
  return {
    leadId: input.leadId,
    agentId: input.agentId,
    kind: input.kind,
    outcome: input.outcome,
    note: input.note,
    latitude: input.latitude,
    longitude: input.longitude,
    progress: input.progress ?? null,
    depositAmount: input.depositAmount ?? null,
    paymentMethod: input.paymentMethod ?? null,
    receiptUrl: input.receiptUrl ?? null,
  };
}

function toDate(value: string | null | undefined): Date | null {
  return value ? new Date(value) : null;
}

function iso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

function toDocumentRow(document: LeadDocument): DocumentRow {
  return { ...document, uploadedAt: new Date(document.uploadedAt) };
}

function toPlanRow(plan: LeadPlanTerms): PlanRow {
  return { ...plan, chosenAt: new Date(plan.chosenAt) };
}

function toPlanTerms(row: PlanRow): LeadPlanTerms {
  // Deals sold before plans had a monthly part have none.
  return { ...row, monthlyPrice: row.monthlyPrice ?? 0, chosenAt: row.chosenAt.toISOString() };
}

function toLead(row: LeadRow): RestaurantLead {
  return {
    id: row.id,
    agentId: row.agentId,
    createdById: row.createdById,
    restaurantName: row.restaurantName,
    ownerName: row.ownerName,
    contactPhone: row.contactPhone,
    altPhone: row.altPhone,
    email: row.email,
    restaurantType: row.restaurantType,
    cuisine: row.cuisine,
    seatingCapacity: row.seatingCapacity,
    // Leads saved before photos, documents or work updates existed have no
    // such fields at all.
    photoUrls: row.photoUrls ?? [],
    documents: (row.documents ?? []).map((document) => ({
      ...document,
      uploadedAt: document.uploadedAt.toISOString(),
    })),
    address: row.address,
    area: row.area,
    city: row.city,
    pincode: row.pincode,
    latitude: row.latitude,
    longitude: row.longitude,
    status: row.status,
    notInterestedReason: row.notInterestedReason,
    nextFollowUpAt: iso(row.nextFollowUpAt),
    notes: row.notes,
    workProgress: row.workProgress ?? 0,
    depositTotal: row.depositTotal ?? 0,
    plan: row.plan ? toPlanTerms(row.plan) : null,
    lastActivityAt: row.lastActivityAt.toISOString(),
    openedAt: iso(row.openedAt),
    closedAt: iso(row.closedAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toActivity(row: ActivityRow): RestaurantLeadActivity {
  return {
    id: row.id,
    leadId: row.leadId,
    agentId: row.agentId,
    kind: row.kind,
    outcome: row.outcome,
    note: row.note,
    latitude: row.latitude,
    longitude: row.longitude,
    progress: row.progress,
    depositAmount: row.depositAmount,
    paymentMethod: row.paymentMethod,
    receiptUrl: row.receiptUrl,
    createdAt: row.createdAt.toISOString(),
  };
}
